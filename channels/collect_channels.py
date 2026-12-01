#!/usr/bin/env python3
"""KiraIPTV channel collector.

``seed_sources.json`` is the curated source of truth and decides which channels
exist. One run of this script:

1. loads the seed and folds repeated entries into the mirrors of one card;
2. tops every channel up with the mirrors published by the upstream iptv-org
   feeds — a feed can add a mirror to a known channel, never a new channel;
3. captures artwork for channels that have no local logo yet;
4. writes ``master.m3u``, the per-country and per-category playlists and the
   ``channels_index.json`` the app reads.

Every output is written atomically, so a running server never reads a partially
written catalogue.

Compatible with Python 3.11 - 3.15+.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import logging
import os
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

LOGGER = logging.getLogger("kiraiptv.collect")

ROOT_DIR = Path(__file__).resolve().parent
SEED_PATH = ROOT_DIR / "seed_sources.json"
INDEX_PATH = ROOT_DIR / "channels_index.json"
MASTER_M3U_PATH = ROOT_DIR / "master.m3u"
COUNTRIES_DIR = ROOT_DIR / "countries"
CATEGORIES_DIR = ROOT_DIR / "categories"
LOGOS_DIR = ROOT_DIR.parent / "public" / "logos"

USER_AGENT = "KiraIPTV-Collector/2.0 (+https://github.com/kirasync2748/kiraiptv)"
DEFAULT_TIMEOUT = 8.0
MAX_STREAMS_PER_CHANNEL = 4

LOGOS_API_URL = "https://iptv-org.github.io/api/logos.json"
CHANNELS_API_URL = "https://iptv-org.github.io/api/channels.json"
LOGO_TIMEOUT = 25.0
LOGO_MAX_BYTES = 2_000_000
LOGO_EXTENSIONS: tuple[str, ...] = (".png", ".jpg", ".jpeg", ".svg", ".webp", ".gif")
LOGO_FORMAT_EXTENSIONS: dict[str, str] = {
    "PNG": ".png",
    "JPEG": ".jpg",
    "JPG": ".jpg",
    "SVG": ".svg",
    "WEBP": ".webp",
    "GIF": ".gif",
}

# Public feeds from the iptv-org project. They are only ever used to add
# mirrors to channels the seed already carries.
UPSTREAM_SOURCES: tuple[dict[str, str], ...] = (
    {"url": "https://iptv-org.github.io/iptv/countries/bd.m3u", "country": "Bangladesh"},
    {"url": "https://iptv-org.github.io/iptv/countries/in.m3u", "country": "India"},
    {"url": "https://iptv-org.github.io/iptv/countries/pk.m3u", "country": "Pakistan"},
    {"url": "https://iptv-org.github.io/iptv/countries/tr.m3u", "country": "Turkey"},
    {"url": "https://iptv-org.github.io/iptv/categories/kids.m3u", "country": "Kids"},
    {"url": "https://iptv-org.github.io/iptv/categories/animation.m3u", "country": "Kids"},
    {"url": "https://iptv-org.github.io/iptv/categories/news.m3u", "country": "International"},
    {"url": "https://iptv-org.github.io/iptv/categories/movies.m3u", "country": "International"},
    {"url": "https://iptv-org.github.io/iptv/categories/music.m3u", "country": "International"},
    {"url": "https://iptv-org.github.io/iptv/categories/sports.m3u", "country": "International"},
)

EXCLUDED_KEYWORDS: tuple[str, ...] = (
    "islam",
    "islamic",
    "quran",
    "quraan",
    "madani",
    "makkah",
    "mecca",
    "madina",
    "medina",
    "peace tv",
    "peacetv",
    "iqra",
    "qtv",
    "huda",
    "paigham",
    "ahlebait",
    "azhari",
    "deen",
    "islami",
    "religious",
    "sunnah",
    "hadith",
    "tablig",
    "haq tv",
    "diyanet",
    "semerkand",
    "sat 7",
    "vav tv",
    "calvary",
    "hope channel",
    "gospel",
    "jesus",
    "isaac tv",
    "joshua tv",
    "jeremiah tv",
    "grace network",
    "praise tv",
    "abn urdu",
    "azan tv",
    "3abn",
    "dios te ve",
    "ewtn",
    "christian",
    "church",
    "bible",
    "god tv",
    "tbn",
    "cbn",
    "daystar",
    "sonlife",
)

QUALITY_RANK: dict[str, int] = {"1080p": 3, "720p": 2, "480p": 1, "360p": 0, "SD": 0}
STATUS_RANK: dict[str, int] = {"online": 0, "unknown": 1, "degraded": 2, "offline": 3}
UNKNOWN_PRIORITY = 99

COUNTRY_PRIORITY: dict[str, int] = {
    "Bangladesh": 1,
    "India": 2,
    "Pakistan": 3,
    "Turkey": 4,
    "Kids": 5,
    "International": 6,
    "Sports": 7,
}


# --------------------------------------------------------------------------- #
# Naming, policy and quality helpers
# --------------------------------------------------------------------------- #
def is_excluded_channel(name: str, group_title: str = "") -> bool:
    """Return ``True`` when a channel name/group matches an excluded keyword."""
    haystack = f"{name} {group_title}".lower()
    return any(keyword in haystack for keyword in EXCLUDED_KEYWORDS)


def canonical_slug(name: str, country: str = "") -> str:
    """Normalise a channel name into a stable grouping key.

    A regional duplicate of one broadcast has to fold into a single card, so the
    key ignores the country qualifier, word spacing and the usual quality words. A qualifier
    naming a different country is kept, so separate feeds stay separate.
    """
    text = name.lower()
    if country:
        qualifier = re.escape(country.lower())
        text = re.sub(rf"\s*\(\s*{qualifier}\s*\)", " ", text)
        text = re.sub(rf"\s*[-–—]\s*{qualifier}\s*$", " ", text)
    slug = re.sub(r"\b(hd|fhd|sd|1080p|720p|480p|live|tv)\b", " ", text)
    slug = re.sub(r"[^a-z0-9]+", "", slug)
    return slug or re.sub(r"[^a-z0-9]+", "", name.lower()) or name.strip().lower()


def infer_quality(name: str, url: str) -> str:
    """Best-effort quality detection from the channel name and stream URL."""
    combined = f"{name} {url}".lower()
    if "1080" in combined or "fhd" in combined:
        return "1080p"
    if "720" in combined or "hd" in combined:
        return "720p"
    if "480" in combined:
        return "480p"
    return "720p"


def normalize_category(group_title: str, name: str, country: str) -> str:
    """Map a free-form group title into one of the app's curated categories."""
    text = f"{group_title} {name}".lower()

    if any(key in text for key in ("kids", "cartoon", "animation", "anime", "child")):
        if any(
            key in text
            for key in (
                "anime",
                "animax",
                "crunchyroll",
                "retrocrush",
                "naruto",
                "one piece",
                "yu-gi-oh",
                "yugioh",
                "pokemon",
                "dragon ball",
                "hidive",
            )
        ):
            return "Anime"
        return "Cartoon"

    if country in ("Pakistan", "Turkey"):
        return "Drama"

    if country == "Bangladesh":
        if "sport" in text:
            return "Sports"
        if any(
            key in text
            for key in (
                "news",
                "somoy",
                "jamuna",
                "ekattor",
                "independent",
                "dbc",
                "ekhon",
                "news24",
                "atn news",
                "nan tv",
                "probashi",
                "news 21",
            )
        ):
            return "News"
        if any(key in text for key in ("music", "gaan", "sangeet")):
            return "Music"
        return "Drama"

    if country == "India":
        if any(
            key in text
            for key in (
                "jalsha",
                "zee bangla",
                "sony aath",
                "sun bangla",
                "enterr 10 bangla",
                "aakaash",
                "dd bangla",
                "khushboo",
                "rupasi",
            )
        ):
            return "Drama West Bengal"
        if any(key in text for key in ("sport", "cricket", "football", "ten ")):
            return "Sports"
        if any(
            key in text
            for key in ("movie", "cinema", "gold", "max", "cineplex", "pictures", "goldmines")
        ):
            return "Movies Hindi"
        if any(
            key in text for key in ("music", "9x", "mastiii", "b4u music", "mtv", "zoom", "bolly")
        ):
            return "Songs Hindi"
        if any(
            key in text
            for key in (
                "news",
                "aaj tak",
                "abp",
                "ndtv",
                "india tv",
                "india today",
                "republic",
                "tv9",
                "kolkata tv",
                "zee news",
                "zee bharat",
                "zee business",
            )
        ):
            return "News"
        if "star" in text:
            return "Star Channels"
        if "zee" in text or "&tv" in text:
            return "Zee Channels"
        if "sony" in text:
            return "Sony Channels"
        return "Movies Hindi"

    if country == "Kids":
        if any(
            key in text
            for key in (
                "anime",
                "animax",
                "crunchyroll",
                "retrocrush",
                "naruto",
                "one piece",
                "yu-gi-oh",
                "yugioh",
                "pokemon",
                "dragon ball",
                "hidive",
            )
        ):
            return "Anime"
        return "Cartoon"

    if country == "Sports":
        if any(key in text for key in ("f1", "formula", "moto", "mtrspt", "racing", "speed")):
            return "F1 & Moto"
        if any(key in text for key in ("cricket", "willow")) or re.search(r"\ba sports\b", text):
            return "Cricket"
        if any(
            key in text for key in ("football", "soccer", "fifa", "golazo", "real madrid", "goal tv")
        ):
            return "Football"
        return "More Sports"

    if any(key in text for key in ("sport", "cricket", "football", "f1", "moto")):
        return "Sports"
    if any(key in text for key in ("movie", "cinema", "pix", "moviesphere", "amc", "hollywood")):
        return "Movies"
    if any(key in text for key in ("music", "mtv", "deluxe", "now 80", "trace", "song")):
        return "Songs"
    if any(
        key in text
        for key in (
            "news",
            "jazeera",
            "bbc",
            "cnn",
            "dw ",
            "france 24",
            "nhk",
            "reuters",
            "cbs",
            "wion",
            "trt world",
            "bloomberg",
            "cnbc",
            "sky news",
            "abc news",
            "msnbc",
        )
    ):
        return "News"
    return "Movies"


def rank_streams(streams: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """Order mirrors by health, then quality, then their previous priority.

    Priorities are rewritten to ``1..n`` so the stored order and the priority
    numbers always agree.
    """
    ordered = sorted(
        streams,
        key=lambda stream: (
            STATUS_RANK.get(str(stream.get("status") or "unknown"), 1),
            -QUALITY_RANK.get(str(stream.get("quality") or "720p"), 0),
            stream.get("priority") or UNKNOWN_PRIORITY,
        ),
    )
    for position, stream in enumerate(ordered, start=1):
        stream["priority"] = position
    return ordered


def order_channels(
    channels: Sequence[dict[str, Any]],
    seed_channels: Sequence[Mapping[str, Any]] = (),
) -> list[dict[str, Any]]:
    """Return the catalogue in the app's display order."""
    seed_order = {str(channel["id"]): index for index, channel in enumerate(seed_channels)}
    return sorted(
        channels,
        key=lambda channel: (
            COUNTRY_PRIORITY.get(str(channel.get("country", "")), 99),
            0 if channel.get("featured") else 1,
            -QUALITY_RANK.get(str(channel.get("quality", "720p")), 0),
            seed_order.get(str(channel["id"]), 9999) if channel.get("featured") else 9999,
            str(channel.get("name", "")),
        ),
    )


# --------------------------------------------------------------------------- #
# Atomic file writes
# --------------------------------------------------------------------------- #
def atomic_write_text(path: Path, content: str) -> None:
    """Write ``content`` to ``path`` atomically (temp file + ``os.replace``)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(handle, "w", encoding="utf-8", newline="\n") as temp_file:
            temp_file.write(content)
        os.chmod(temp_name, 0o644)
        os.replace(temp_name, path)
    except BaseException:
        Path(temp_name).unlink(missing_ok=True)
        raise


def atomic_write_bytes(path: Path, payload: bytes) -> None:
    """Write binary ``payload`` to ``path`` atomically (temp file + ``os.replace``)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(handle, "wb") as temp_file:
            temp_file.write(payload)
        os.chmod(temp_name, 0o644)
        os.replace(temp_name, path)
    except BaseException:
        Path(temp_name).unlink(missing_ok=True)
        raise


def atomic_write_json(path: Path, payload: Mapping[str, Any]) -> None:
    """Serialise ``payload`` as pretty JSON and write it atomically."""
    atomic_write_text(path, json.dumps(payload, indent=2, ensure_ascii=False) + "\n")


def _slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


# --------------------------------------------------------------------------- #
# Seed catalogue
# --------------------------------------------------------------------------- #
def read_seed_file(path: Path = SEED_PATH) -> list[dict[str, Any]]:
    """Read the seed file as a JSON array, without filtering anything."""
    if not path.exists():
        raise FileNotFoundError(f"Missing seed file: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError(f"{path} must contain a JSON array of channels")
    return data


def merge_duplicate_channels(channels: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """Fold entries sharing an id or a name slug into one channel.

    Extra entries contribute their links as additional mirrors, so one channel
    never renders as two cards.
    """
    merged: dict[str, dict[str, Any]] = {}
    slug_to_key: dict[str, str] = {}
    order: list[str] = []

    for channel in channels:
        key = str(channel["id"])
        slug = canonical_slug(str(channel.get("name", "")), str(channel.get("country", "")))
        target_key = key if key in merged else slug_to_key.get(slug)
        if target_key is None:
            merged[key] = dict(channel)
            slug_to_key.setdefault(slug, key)
            order.append(key)
            continue

        target = merged[target_key]
        before = len(target.get("streams", []))
        target["streams"] = _merge_stream_lists(target.get("streams", []), channel.get("streams", []))
        LOGGER.info(
            "Folded duplicate %s into %s (%d extra mirror(s))",
            channel.get("name", key),
            target_key,
            len(target["streams"]) - before,
        )

    return [merged[key] for key in order]


def load_seed_channels(path: Path = SEED_PATH) -> list[dict[str, Any]]:
    """Load, validate and de-duplicate the curated channel list."""
    channels: list[dict[str, Any]] = []
    for index, entry in enumerate(read_seed_file(path)):
        if not isinstance(entry, dict) or not entry.get("id") or not entry.get("name"):
            raise ValueError(f"{path}: entry #{index} is missing a channel id or name")
        if not entry.get("streams"):
            LOGGER.warning("Skipping %s: no stream sources defined", entry["name"])
            continue
        channels.append(dict(entry))

    return merge_duplicate_channels(channels)


def persist_seed(
    seed_path: Path,
    original_seed: Sequence[Mapping[str, Any]],
    updated_by_id: Mapping[str, dict[str, Any]],
) -> bool:
    """Write refreshed channels back to the seed, keeping its file order.

    Entries are only ever updated, never added or dropped here: a collector run
    can refresh mirrors, health data and artwork, but the seed decides which
    channels exist.
    """
    merged = [updated_by_id.get(str(channel.get("id")), channel) for channel in original_seed]
    text = json.dumps(merged, indent=2, ensure_ascii=False) + "\n"
    if seed_path.exists() and seed_path.read_text(encoding="utf-8") == text:
        return False
    atomic_write_text(seed_path, text)
    return True


# --------------------------------------------------------------------------- #
# Upstream mirrors
# --------------------------------------------------------------------------- #
def parse_m3u_text(content: str, default_country: str) -> list[dict[str, Any]]:
    """Parse an M3U playlist into normalised stream entries."""
    entries: list[dict[str, Any]] = []
    current_meta: dict[str, str] | None = None

    for raw_line in content.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        if line.startswith("#EXTINF"):
            tvg_id = re.search(r'tvg-id="([^"]*)"', line)
            tvg_logo = re.search(r'tvg-logo="([^"]*)"', line)
            group = re.search(r'group-title="([^"]*)"', line)
            current_meta = {
                "tvg_id": tvg_id.group(1) if tvg_id else "",
                "logo": tvg_logo.group(1) if tvg_logo else "",
                "group": group.group(1) if group else "",
                "name": line.split(",")[-1].strip(),
            }
            continue

        if line.startswith("#") or current_meta is None:
            continue
        if not line.startswith(("http://", "https://")):
            current_meta = None
            continue

        name = current_meta["name"]
        group = current_meta["group"]
        if name and not is_excluded_channel(name, group):
            entries.append(
                {
                    "name": name,
                    "country": default_country,
                    "category": normalize_category(group, name, default_country),
                    "url": line,
                    "quality": infer_quality(name, line),
                }
            )
        current_meta = None

    return entries


def fetch_upstream_m3u(url: str, timeout: float = DEFAULT_TIMEOUT) -> str:
    """Download an upstream M3U playlist."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read().decode("utf-8", errors="replace")


def collect_upstream_entries(timeout: float = DEFAULT_TIMEOUT) -> list[dict[str, Any]]:
    """Read every upstream feed, skipping the ones that cannot be reached."""
    entries: list[dict[str, Any]] = []
    for source in UPSTREAM_SOURCES:
        try:
            raw = fetch_upstream_m3u(source["url"], timeout=timeout)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            LOGGER.warning("Skipped %s (%s)", source["url"], exc)
            continue
        parsed = parse_m3u_text(raw, source["country"])
        LOGGER.info("Read %d streams from %s", len(parsed), source["url"])
        entries.extend(parsed)
    return entries


def _merge_stream_lists(*stream_lists: Iterable[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Concatenate stream lists, dropping repeated URLs and re-ranking priority."""
    merged: list[dict[str, Any]] = []
    seen: set[str] = set()
    for streams in stream_lists:
        for stream in streams:
            url = stream.get("url")
            if not url or url in seen:
                continue
            seen.add(url)
            merged.append(dict(stream))
    for index, stream in enumerate(merged):
        stream["priority"] = index + 1
    return merged


def merge_mirrors(
    seed_channels: Sequence[Mapping[str, Any]],
    upstream_entries: Iterable[Mapping[str, Any]],
) -> tuple[dict[str, dict[str, Any]], int]:
    """Attach upstream mirrors to the channels the seed already carries.

    Returns the refreshed channels keyed by id plus the number of mirrors that
    were added. Channels that are not in the seed are ignored on purpose: the
    catalogue only grows when the seed grows.
    """
    by_id: dict[str, dict[str, Any]] = {}
    slug_to_id: dict[str, str] = {}
    ambiguous: set[str] = set()

    for channel in seed_channels:
        channel_id = str(channel["id"])
        by_id[channel_id] = {
            **channel,
            "streams": [dict(stream) for stream in channel.get("streams", [])],
        }
        slug = canonical_slug(str(channel.get("name", "")), str(channel.get("country", "")))
        if slug in slug_to_id:
            ambiguous.add(slug)
        else:
            slug_to_id[slug] = channel_id

    added = 0
    for entry in upstream_entries:
        name = str(entry.get("name", ""))
        if not name or is_excluded_channel(name, str(entry.get("category", ""))):
            continue
        slug = canonical_slug(name, str(entry.get("country", "")))
        if slug in ambiguous:
            continue
        channel_id = slug_to_id.get(slug)
        if channel_id is None:
            continue

        streams = by_id[channel_id]["streams"]
        url = str(entry.get("url", ""))
        if not url or any(stream.get("url") == url for stream in streams):
            continue
        if len(streams) >= MAX_STREAMS_PER_CHANNEL:
            continue

        quality = str(entry.get("quality") or "720p")
        streams.append(
            {
                "url": url,
                "label": f"IPTV-Org {quality}",
                "quality": quality,
                "priority": len(streams) + 1,
            }
        )
        added += 1

    for channel in by_id.values():
        if channel["streams"]:
            channel["streams"] = rank_streams(channel["streams"])
            channel["quality"] = channel["streams"][0].get("quality", channel.get("quality", "720p"))

    if added:
        LOGGER.info("Added %d mirror(s) from the upstream feeds", added)
    return by_id, added


# --------------------------------------------------------------------------- #
# Playlists and JSON index
# --------------------------------------------------------------------------- #
def _attribute_text(value: Any) -> str:
    """Flatten a value so it is safe inside an M3U attribute."""
    return re.sub(r"\s+", " ", str(value or "").replace('"', "'")).strip()


def render_m3u(channels: Iterable[Mapping[str, Any]]) -> str:
    """Render channels as an extended M3U playlist, best mirror first."""
    lines = [
        '#EXTM3U x-tvg-url="https://iptv-org.github.io/epg/guides/bd.xml"',
        "# KiraIPTV Master Channel Index — https://github.com/kirasync2748/kiraiptv",
    ]
    for channel in channels:
        streams = channel.get("streams") or []
        if not streams:
            continue

        name = _attribute_text(channel.get("name"))
        group = _attribute_text(f"{channel.get('country', '')} - {channel.get('category', '')}")
        logo = f' tvg-logo="{_attribute_text(channel["logo"])}"' if channel.get("logo") else ""
        lines.append(
            f'#EXTINF:-1 tvg-id="{_attribute_text(channel.get("id"))}" tvg-name="{name}"{logo} '
            f'tvg-country="{_attribute_text(channel.get("country"))}" '
            f'tvg-language="{_attribute_text(channel.get("language"))}" '
            f'group-title="{group}",{name} [{_attribute_text(channel.get("quality"))}]'
        )
        lines.append(str(streams[0]["url"]))

    return "\n".join(lines) + "\n"


def _prune_playlists(directory: Path, keep: set[str]) -> list[str]:
    """Delete generated playlists that no longer belong to the catalogue."""
    removed: list[str] = []
    if not directory.exists():
        return removed
    for path in sorted(directory.glob("*.m3u")):
        if path.name in keep:
            continue
        path.unlink()
        removed.append(path.name)
        LOGGER.info("Removed stale playlist %s", path.relative_to(directory.parent))
    return removed


def write_outputs(
    channels: Sequence[dict[str, Any]],
    extra: Mapping[str, Any] | None = None,
    root: Path = ROOT_DIR,
) -> dict[str, Any]:
    """Write every playlist and the JSON index, returning the index payload."""
    root = Path(root)
    master_path = root / MASTER_M3U_PATH.name
    index_path = root / INDEX_PATH.name
    countries_dir = root / COUNTRIES_DIR.name
    categories_dir = root / CATEGORIES_DIR.name

    for channel in channels:
        channel["streams"] = rank_streams(channel.get("streams", []))

    countries = sorted({str(channel["country"]) for channel in channels if channel.get("country")})
    categories = sorted(
        {str(channel["category"]) for channel in channels if channel.get("category")}
        | {str(tag) for channel in channels for tag in channel.get("tags", [])}
    )

    atomic_write_text(master_path, render_m3u(channels))

    for country in countries:
        subset = [
            channel
            for channel in channels
            if channel["country"] == country or country in channel.get("regions", [])
        ]
        atomic_write_text(countries_dir / f"{_slugify(country)}.m3u", render_m3u(subset))
    _prune_playlists(countries_dir, {f"{_slugify(country)}.m3u" for country in countries})

    for category in categories:
        subset = [
            channel
            for channel in channels
            if channel["category"] == category or category in channel.get("tags", [])
        ]
        atomic_write_text(categories_dir / f"{_slugify(category)}.m3u", render_m3u(subset))
    _prune_playlists(categories_dir, {f"{_slugify(category)}.m3u" for category in categories})

    payload: dict[str, Any] = {
        "name": "KiraIPTV",
        "repository": "https://github.com/kirasync2748/kiraiptv",
        "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "totalChannels": len(channels),
        "totalStreams": sum(len(channel.get("streams", [])) for channel in channels),
        "countries": countries,
        "categories": categories,
        "channels": list(channels),
    }
    if extra:
        payload.update(extra)

    atomic_write_json(index_path, payload)
    return payload


# --------------------------------------------------------------------------- #
# Channel artwork (upstream logo index -> public/logos)
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class LogoSource:
    """One artwork candidate published by the upstream logo index."""

    channel_id: str
    url: str
    format: str
    width: int
    height: int
    in_use: bool
    feed: str | None

    @property
    def score(self) -> tuple[int, int, int]:
        """Rank candidates: live artwork first, then the channel's main feed."""
        return (
            1 if self.in_use else 0,
            1 if not self.feed else 0,
            self.width * self.height,
        )


def _logo_name_key(value: str) -> str:
    """Normalise a channel name for artwork lookups (letters and digits only)."""
    return re.sub(r"[^a-z0-9]+", "", value.lower())


class LogoCatalog:
    """Artwork index keyed by upstream channel id and by unique channel name."""

    def __init__(self, by_channel: Mapping[str, LogoSource], by_name: Mapping[str, str]) -> None:
        self._by_channel = dict(by_channel)
        self._by_name = dict(by_name)

    @classmethod
    def from_payloads(
        cls,
        logos: Iterable[Mapping[str, Any]],
        channels: Iterable[Mapping[str, Any]],
    ) -> "LogoCatalog":
        best: dict[str, LogoSource] = {}
        for record in logos:
            channel_id = str(record.get("channel") or "")
            url = str(record.get("url") or "")
            if not channel_id or not url.startswith(("http://", "https://")):
                continue
            candidate = LogoSource(
                channel_id=channel_id,
                url=url,
                format=str(record.get("format") or "").upper(),
                width=int(record.get("width") or 0),
                height=int(record.get("height") or 0),
                in_use=bool(record.get("in_use")),
                feed=record.get("feed") or None,
            )
            current = best.get(channel_id)
            if current is None or candidate.score > current.score:
                best[channel_id] = candidate

        # Only names that resolve to exactly one upstream channel are safe to
        # use; a shared name must never hand a channel someone else's artwork.
        name_index: dict[str, set[str]] = {}
        for record in channels:
            channel_id = str(record.get("id") or "")
            if not channel_id:
                continue
            for value in [record.get("name"), *(record.get("alt_names") or [])]:
                key = _logo_name_key(str(value or ""))
                if key:
                    name_index.setdefault(key, set()).add(channel_id)
        by_name = {key: next(iter(ids)) for key, ids in name_index.items() if len(ids) == 1}
        return cls(best, by_name)

    def lookup(self, *, channel_id: str = "", name: str = "") -> LogoSource | None:
        """Return the best artwork for a channel, by upstream id or unique name."""
        stream_id = channel_id.split("@", 1)[0].strip()
        if stream_id:
            source = self._by_channel.get(stream_id)
            if source is not None:
                return source
        name_key = _logo_name_key(name)
        if name_key:
            matched = self._by_name.get(name_key)
            if matched:
                return self._by_channel.get(matched)
        return None


def fetch_json(url: str, timeout: float = LOGO_TIMEOUT) -> Any:
    """Download and decode a JSON document."""
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def load_logo_catalog(timeout: float = LOGO_TIMEOUT) -> LogoCatalog | None:
    """Load the upstream artwork index, or ``None`` when it is unreachable."""
    try:
        logos = fetch_json(LOGOS_API_URL, timeout)
        channels = fetch_json(CHANNELS_API_URL, timeout)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        LOGGER.warning("Skipped the upstream logo index (%s)", exc)
        return None
    if not isinstance(logos, list) or not isinstance(channels, list):
        LOGGER.warning("Skipped the upstream logo index (unexpected payload)")
        return None
    return LogoCatalog.from_payloads(logos, channels)


IMAGE_SIGNATURES: tuple[tuple[bytes, str], ...] = (
    (b"\x89PNG\r\n\x1a\n", ".png"),
    (b"\xff\xd8\xff", ".jpg"),
    (b"GIF87a", ".gif"),
    (b"GIF89a", ".gif"),
)


def sniff_image_extension(payload: bytes) -> str | None:
    """Return the file extension the image bytes really are, or ``None``."""
    for signature, extension in IMAGE_SIGNATURES:
        if payload.startswith(signature):
            return extension
    if payload[:4] == b"RIFF" and payload[8:12] == b"WEBP":
        return ".webp"
    head = payload[:512].lstrip().lower()
    if head.startswith(b"<svg") or (head.startswith(b"<?xml") and b"<svg" in head):
        return ".svg"
    return None


def fetch_logo_bytes(url: str, timeout: float = LOGO_TIMEOUT) -> tuple[bytes, str]:
    """Download one image, rejecting anything that is not a small image.

    Image hosts are inconsistent about the content type they announce, so the
    bytes themselves decide whether the payload is usable artwork.
    """
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "image/*"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        content_type = response.headers.get("Content-Type", "") or ""
        payload = response.read(LOGO_MAX_BYTES + 1)
    if len(payload) > LOGO_MAX_BYTES:
        raise ValueError("logo exceeds the size limit")
    if sniff_image_extension(payload) is None:
        raise ValueError(f"not an image (content type {content_type!r})")
    return payload, content_type


def _existing_logo_path(stem: str, logos_dir: Path) -> Path | None:
    for extension in LOGO_EXTENSIONS:
        candidate = logos_dir / f"{stem}{extension}"
        if candidate.exists():
            return candidate
    return None


def logo_on_disk(channel: Mapping[str, Any], logos_dir: Path = LOGOS_DIR) -> bool:
    """Return ``True`` when the channel already has local artwork."""
    logo = str(channel.get("logo") or "")
    if not logo.startswith("/logos/"):
        return False
    return (logos_dir / Path(logo).name).exists()


def _logo_extension(logo: LogoSource, content_type: str = "", payload: bytes = b"") -> str:
    sniffed = sniff_image_extension(payload)
    if sniffed:
        return sniffed
    by_format = LOGO_FORMAT_EXTENSIONS.get(logo.format.upper())
    if by_format:
        return by_format
    suffix = Path(urllib.parse.urlsplit(logo.url).path).suffix.lower()
    if suffix in LOGO_EXTENSIONS:
        return ".jpg" if suffix == ".jpeg" else suffix
    lowered = content_type.lower()
    if "svg" in lowered:
        return ".svg"
    if "png" in lowered:
        return ".png"
    if "webp" in lowered:
        return ".webp"
    if "gif" in lowered:
        return ".gif"
    return ".jpg"


def download_logo(
    logo: LogoSource,
    channel_id: str,
    logos_dir: Path = LOGOS_DIR,
    timeout: float = LOGO_TIMEOUT,
    fetch_bytes=fetch_logo_bytes,
) -> str | None:
    """Store one logo in ``logos_dir`` and return its public path.

    A channel that already owns a file in ``logos_dir`` keeps it: artwork is
    never downloaded twice, so a re-run leaves the repository untouched.
    """
    stem = _slugify(channel_id)
    if not stem:
        return None

    existing = _existing_logo_path(stem, logos_dir)
    if existing is not None:
        return f"/logos/{existing.name}"

    try:
        payload, content_type = fetch_bytes(logo.url, timeout)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        LOGGER.warning("Logo download failed for %s (%s)", channel_id, exc)
        return None
    if not payload:
        return None

    destination = logos_dir / f"{stem}{_logo_extension(logo, content_type, payload)}"
    atomic_write_bytes(destination, payload)
    LOGGER.info("Saved logo %s (%d bytes)", destination.name, len(payload))
    return f"/logos/{destination.name}"


def apply_logos(
    candidates: Iterable[tuple[dict[str, Any], str]],
    catalog: LogoCatalog,
    logos_dir: Path = LOGOS_DIR,
    downloader=download_logo,
    workers: int = 6,
) -> list[str]:
    """Attach upstream artwork to channels that do not have a local logo yet."""
    pending: list[tuple[dict[str, Any], LogoSource]] = []
    for channel, stream_id in candidates:
        if logo_on_disk(channel, logos_dir):
            continue
        logo = catalog.lookup(channel_id=stream_id, name=str(channel.get("name", "")))
        if logo is not None:
            pending.append((channel, logo))
    if not pending:
        return []

    assigned: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        futures = [
            pool.submit(downloader, logo, str(channel["id"]), logos_dir)
            for channel, logo in pending
        ]
        for (channel, _), future in zip(pending, futures):
            try:
                path = future.result()
            except Exception:  # noqa: BLE001 - one broken logo must not stop the run
                LOGGER.debug("Logo task crashed for %s", channel.get("id"), exc_info=True)
                continue
            if path:
                channel["logo"] = path
                assigned.append(str(channel["id"]))
    return assigned


def capture_missing_logos(
    channels: Sequence[dict[str, Any]],
    timeout: float = LOGO_TIMEOUT,
    workers: int = 6,
    logos_dir: Path = LOGOS_DIR,
) -> list[str]:
    """Fetch artwork for every channel that has no local logo file."""
    missing = [channel for channel in channels if not logo_on_disk(channel, logos_dir)]
    if not missing:
        LOGGER.info("Every channel already has artwork on disk.")
        return []

    catalog = load_logo_catalog(timeout)
    if catalog is None:
        return []

    assigned = apply_logos([(channel, "") for channel in missing], catalog, logos_dir, workers=workers)
    if assigned:
        LOGGER.info("Captured artwork for %d channel(s)", len(assigned))
    return assigned


# --------------------------------------------------------------------------- #
# CLI
# --------------------------------------------------------------------------- #
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Refresh the KiraIPTV catalogue, playlists and JSON index.",
    )
    parser.add_argument(
        "--local-only",
        action="store_true",
        help="Skip the upstream feeds and rebuild from the seed alone.",
    )
    parser.add_argument(
        "--no-logos",
        action="store_true",
        help="Skip capturing artwork for channels that have none yet.",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=DEFAULT_TIMEOUT,
        help=f"Upstream request timeout in seconds (default: {DEFAULT_TIMEOUT}).",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(message)s",
        datefmt="%H:%M:%S",
    )

    try:
        raw_seed = read_seed_file(SEED_PATH)
        seed_channels = load_seed_channels(SEED_PATH)
    except (OSError, ValueError) as exc:
        LOGGER.error("Cannot load seed channels: %s", exc)
        return 1

    upstream_entries: list[dict[str, Any]] = []
    if args.local_only:
        LOGGER.info("Local run — the upstream feeds were skipped.")
    else:
        upstream_entries = collect_upstream_entries(timeout=args.timeout)

    refreshed, added_mirrors = merge_mirrors(seed_channels, upstream_entries)
    updated_seed = [refreshed[str(channel["id"])] for channel in seed_channels]

    captured: list[str] = []
    if args.no_logos:
        LOGGER.info("Artwork capture was skipped.")
    else:
        captured = capture_missing_logos(updated_seed)

    seed_written = persist_seed(SEED_PATH, raw_seed, {str(c["id"]): c for c in updated_seed})
    payload = write_outputs(order_channels(updated_seed, seed_channels))

    LOGGER.info(
        "Catalogue: %d channels, %d mirrors (%d new), %d logo(s) captured, seed %s.",
        payload["totalChannels"],
        payload["totalStreams"],
        added_mirrors,
        len(captured),
        "updated" if seed_written else "unchanged",
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
