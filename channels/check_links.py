#!/usr/bin/env python3
"""KiraIPTV mirror health checker.

Probes every mirror of the curated catalogue, records its status and latency,
moves working links to the front of each channel, and rewrites the seed, the
playlists and the JSON index atomically.

Compatible with Python 3.11 - 3.15+.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import logging
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

try:  # Package import (``python -m channels.check_links``)
    from .collect_channels import (
        ROOT_DIR,
        SEED_PATH,
        load_seed_channels,
        order_channels,
        persist_seed,
        rank_streams,
        read_seed_file,
        write_outputs,
    )
except ImportError:  # Script import (``python channels/check_links.py``)
    from collect_channels import (  # type: ignore[no-redef]
        ROOT_DIR,
        SEED_PATH,
        load_seed_channels,
        order_channels,
        persist_seed,
        rank_streams,
        read_seed_file,
        write_outputs,
    )

LOGGER = logging.getLogger("kiraiptv.health")

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
ACCEPT_HEADER = "application/vnd.apple.mpegurl, application/x-mpegURL, */*"
DEFAULT_WORKERS = 8
DEFAULT_TIMEOUT = 6.0
DEFAULT_ATTEMPTS = 1
MANIFEST_SNIFF_BYTES = 16384
SEGMENT_SNIFF_BYTES = 2048
SEGMENT_MIN_BYTES = 128
PROGRESS_EVERY = 50

ProbeResult = tuple[str, int | None]
Prober = Callable[[str, float, int], ProbeResult]

NETWORK_ERRORS = (urllib.error.URLError, TimeoutError, OSError, ValueError)


def _elapsed_ms(started: float) -> int:
    return int((time.perf_counter() - started) * 1000)


def _fetch_bytes(url: str, timeout: float, limit: int = MANIFEST_SNIFF_BYTES) -> tuple[int, str, bytes]:
    """Fetch at most ``limit`` bytes, following redirects."""
    request = urllib.request.Request(
        url,
        headers={"User-Agent": BROWSER_UA, "Accept": ACCEPT_HEADER},
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        status_code = getattr(response, "status", 200) or 200
        final_url = response.geturl() or url
        return status_code, final_url, response.read(limit)


def _manifest_entries(payload: bytes) -> list[str]:
    return [
        line.strip()
        for line in payload.decode("utf-8", errors="ignore").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]


def _probe_once(url: str, timeout: float, fetch: Callable[..., tuple[int, str, bytes]]) -> tuple[str, int | None, bool]:
    """Probe one URL once and return ``(status, latency_ms, retryable)``.

    The HLS chain (master playlist → variant playlist → first segment) is
    followed, so a mirror only counts as online when media is reachable.
    """
    started = time.perf_counter()
    try:
        status_code, final_url, raw = fetch(url, timeout)
    except urllib.error.HTTPError as exc:
        return "offline", None, exc.code >= 500
    except NETWORK_ERRORS:
        return "offline", None, True

    if status_code >= 400:
        return "offline", None, status_code >= 500
    if "#EXTM3U" not in raw.decode("utf-8", errors="ignore"):
        return "degraded", _elapsed_ms(started), False

    entries = _manifest_entries(raw)
    if not entries:
        return "degraded", _elapsed_ms(started), False

    child_url = urllib.parse.urljoin(final_url, entries[0])
    try:
        child_status, child_final, child_bytes = fetch(child_url, timeout)
    except urllib.error.HTTPError as exc:
        return "offline", None, exc.code >= 500
    except NETWORK_ERRORS:
        return "offline", None, True

    if child_status >= 400:
        return "offline", None, child_status >= 500

    if b"#EXTM3U" in child_bytes[:SEGMENT_MIN_BYTES]:
        sub_entries = _manifest_entries(child_bytes)
        if not sub_entries:
            return "degraded", _elapsed_ms(started), False
        segment_url = urllib.parse.urljoin(child_final, sub_entries[0])
        try:
            segment_status, _, segment_bytes = fetch(segment_url, timeout, SEGMENT_SNIFF_BYTES)
        except urllib.error.HTTPError as exc:
            return "offline", None, exc.code >= 500
        except NETWORK_ERRORS:
            return "offline", None, True

        latency = _elapsed_ms(started)
        if segment_status < 400 and len(segment_bytes) >= SEGMENT_MIN_BYTES:
            return "online", latency, False
        return "offline", None, False

    latency = _elapsed_ms(started)
    if len(child_bytes) >= SEGMENT_MIN_BYTES:
        return "online", latency, False
    return "degraded", latency, False


def probe_stream(
    url: str,
    timeout: float = DEFAULT_TIMEOUT,
    attempts: int = DEFAULT_ATTEMPTS,
    fetch: Callable[..., tuple[int, str, bytes]] = _fetch_bytes,
) -> ProbeResult:
    """Probe one stream URL and return ``(status, latency_ms)``."""
    attempts = max(1, attempts)
    result: ProbeResult = ("offline", None)

    for attempt in range(attempts):
        status, latency, retryable = _probe_once(url, timeout, fetch)
        result = (status, latency)
        if status in ("online", "degraded") or not retryable:
            break
        if attempt + 1 < attempts:
            time.sleep(0.3 * (attempt + 1))

    return result


def probe_channels(
    channels: Sequence[dict[str, Any]],
    workers: int = DEFAULT_WORKERS,
    timeout: float = DEFAULT_TIMEOUT,
    attempts: int = DEFAULT_ATTEMPTS,
    prober: Prober = probe_stream,
) -> dict[tuple[str, int], ProbeResult]:
    """Probe every mirror concurrently, keyed by ``(channel id, stream index)``.

    An interrupted run keeps whatever was already probed instead of discarding
    the work; mirrors without a result are left untouched by the caller.
    """
    tasks = [
        (str(channel["id"]), stream_index, str(stream["url"]))
        for channel in channels
        for stream_index, stream in enumerate(channel.get("streams", []))
    ]
    results: dict[tuple[str, int], ProbeResult] = {}
    if not tasks:
        return results

    executor = concurrent.futures.ThreadPoolExecutor(max_workers=max(1, workers))
    try:
        futures = {
            executor.submit(prober, url, timeout, attempts): (channel_id, stream_index)
            for channel_id, stream_index, url in tasks
        }
        for done, future in enumerate(concurrent.futures.as_completed(futures), start=1):
            key = futures[future]
            try:
                results[key] = future.result()
            except Exception:  # noqa: BLE001 - a probe must never abort the run
                LOGGER.debug("Probe crashed for %s", key, exc_info=True)
                results[key] = ("offline", None)
            if done % PROGRESS_EVERY == 0 or done == len(futures):
                LOGGER.info("Probed %d/%d mirror(s)", done, len(futures))
    except KeyboardInterrupt:
        LOGGER.warning("Interrupted — keeping the %d mirror(s) probed so far.", len(results))
        executor.shutdown(wait=False, cancel_futures=True)
        return results

    executor.shutdown(wait=True)
    return results


def apply_results(
    channels: Sequence[dict[str, Any]],
    results: dict[tuple[str, int], ProbeResult],
) -> int:
    """Write probe results onto the channels and rank their mirrors.

    Returns the number of mirrors that answered as online.
    """
    online = 0
    for channel in channels:
        channel_id = str(channel["id"])
        for stream_index, stream in enumerate(channel.get("streams", [])):
            probe = results.get((channel_id, stream_index))
            if probe is None:
                continue
            status, latency = probe
            stream["status"] = status
            stream["latencyMs"] = latency
            if str(stream.get("url", "")).startswith("http://"):
                stream["proxyRecommended"] = True
            else:
                stream.pop("proxyRecommended", None)
            if status == "online":
                online += 1

        if channel.get("streams"):
            channel["streams"] = rank_streams(channel["streams"])
            channel["quality"] = channel["streams"][0].get("quality", channel.get("quality", "720p"))

    return online


def check_catalogue(
    seed_path: Path = SEED_PATH,
    workers: int = DEFAULT_WORKERS,
    timeout: float = DEFAULT_TIMEOUT,
    attempts: int = DEFAULT_ATTEMPTS,
    prober: Prober = probe_stream,
    write: bool = True,
    root: Path = ROOT_DIR,
) -> dict[str, Any]:
    """Probe the whole catalogue and rewrite the seed, playlists and index."""
    raw_seed = read_seed_file(seed_path)
    channels = load_seed_channels(seed_path)

    results = probe_channels(channels, workers=workers, timeout=timeout, attempts=attempts, prober=prober)
    online = apply_results(channels, results)

    checked_at = dt.datetime.now(dt.timezone.utc).isoformat()
    extra = {"lastHealthCheckAt": checked_at, "verifiedOnlineStreams": online}

    if write:
        persist_seed(seed_path, raw_seed, {str(channel["id"]): channel for channel in channels})
        return write_outputs(order_channels(channels, channels), extra=extra, root=root)

    return {
        "totalChannels": len(channels),
        "totalStreams": sum(len(channel.get("streams", [])) for channel in channels),
        **extra,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Probe every KiraIPTV mirror and refresh the catalogue.")
    parser.add_argument("--workers", type=int, default=DEFAULT_WORKERS, help="Concurrent probes.")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT, help="Probe timeout in seconds.")
    parser.add_argument(
        "--attempts",
        type=int,
        default=DEFAULT_ATTEMPTS,
        help=f"Attempts per mirror before it is reported offline (default: {DEFAULT_ATTEMPTS}).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Probe and report, but leave the catalogue files untouched.",
    )
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging.")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(message)s",
        datefmt="%H:%M:%S",
    )

    if not SEED_PATH.exists():
        LOGGER.error("Missing %s; the catalogue seed is required.", SEED_PATH)
        return 1

    try:
        payload = check_catalogue(
            workers=max(1, args.workers),
            timeout=args.timeout,
            attempts=max(1, args.attempts),
            write=not args.dry_run,
        )
    except (OSError, ValueError) as exc:
        LOGGER.error("Health check failed: %s", exc)
        return 1

    online = int(payload.get("verifiedOnlineStreams", 0))
    LOGGER.info(
        "Checked %d channels / %d mirrors: %d online%s.",
        payload["totalChannels"],
        payload["totalStreams"],
        online,
        " — dry run, nothing written" if args.dry_run else "",
    )
    if online == 0:
        LOGGER.warning("No mirror answered as online.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
