#!/usr/bin/env python3
"""Unit tests for the KiraIPTV catalogue tooling.

The suite runs offline: every network call is injected, so a failing run means
the code is wrong, not that a feed was down.
"""

from __future__ import annotations

import json
import re
import tempfile
import unittest
import urllib.error
from pathlib import Path

from check_links import (
    MANIFEST_SNIFF_BYTES,
    apply_results,
    check_catalogue,
    probe_channels,
    probe_stream,
)
from collect_channels import (
    MAX_STREAMS_PER_CHANNEL,
    LogoCatalog,
    LogoSource,
    apply_logos,
    canonical_slug,
    capture_missing_logos,
    download_logo,
    infer_quality,
    is_excluded_channel,
    load_seed_channels,
    logo_on_disk,
    merge_duplicate_channels,
    merge_mirrors,
    normalize_category,
    order_channels,
    parse_m3u_text,
    persist_seed,
    rank_streams,
    read_seed_file,
    render_m3u,
    sniff_image_extension,
    write_outputs,
)

CHANNELS_DIR = Path(__file__).resolve().parent
SEED_PATH = CHANNELS_DIR / "seed_sources.json"
INDEX_PATH = CHANNELS_DIR / "channels_index.json"
MASTER_PATH = CHANNELS_DIR / "master.m3u"
LOGOS_DIR = CHANNELS_DIR.parent / "public" / "logos"


def slugify(value: str) -> str:
    """Mirror the collector's filename slug so the test checks the real names."""
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def make_channel(channel_id: str, name: str, **overrides) -> dict:
    channel = {
        "id": channel_id,
        "name": name,
        "callsign": name[:3].upper(),
        "country": "Bangladesh",
        "category": "News",
        "language": "Bengali",
        "quality": "1080p",
        "brandColors": ["#0F4C81", "#071E33"],
        "streams": [{"url": f"https://example.test/{channel_id}.m3u8", "label": "Primary", "quality": "1080p", "priority": 1}],
        "tags": ["News"],
    }
    channel.update(overrides)
    return channel


class PolicyTests(unittest.TestCase):
    def test_excludes_devotional_feeds(self) -> None:
        self.assertTrue(is_excluded_channel("Peace TV Bangla", "Religious"))
        self.assertTrue(is_excluded_channel("Madani Channel", "Islamic"))
        self.assertTrue(is_excluded_channel("Isaac TV", "Urdu"))
        self.assertFalse(is_excluded_channel("Jamuna TV", "News"))
        self.assertFalse(is_excluded_channel("Crunchyroll", "Anime"))

    def test_canonical_slug_drops_quality_and_tv_noise(self) -> None:
        self.assertEqual(canonical_slug("Jamuna TV"), "jamuna")
        self.assertEqual(canonical_slug("Sony Max HD"), "sonymax")
        self.assertEqual(canonical_slug("GTV (Gazi TV)"), "gtvgazi")
        self.assertEqual(canonical_slug("  "), "")

    def test_canonical_slug_folds_regional_name_variants(self) -> None:
        # One broadcast must not render as two cards.
        self.assertEqual(canonical_slug("RTV", "Bangladesh"), canonical_slug("RTV (Bangladesh)", "Bangladesh"))
        self.assertEqual(canonical_slug("Bangla Vision", "Bangladesh"), canonical_slug("Banglavision", "Bangladesh"))
        self.assertEqual(canonical_slug("My TV", "Bangladesh"), canonical_slug("My TV (Bangladesh)", "Bangladesh"))
        # A qualifier for another country is a different feed.
        self.assertNotEqual(
            canonical_slug("Channel S", "Bangladesh"),
            canonical_slug("Channel S (United Kingdom)", "Bangladesh"),
        )

    def test_infers_quality_from_name_and_url(self) -> None:
        self.assertEqual(infer_quality("Channel FHD", "https://x/a.m3u8"), "1080p")
        self.assertEqual(infer_quality("Channel", "https://x/720/index.m3u8"), "720p")
        self.assertEqual(infer_quality("Channel", "https://x/480/index.m3u8"), "480p")
        self.assertEqual(infer_quality("Channel", "https://x/a.m3u8"), "720p")

    def test_normalizes_categories_per_country(self) -> None:
        self.assertEqual(normalize_category("News", "Somoy TV", "Bangladesh"), "News")
        self.assertEqual(normalize_category("Sports", "T Sports", "Bangladesh"), "Sports")
        self.assertEqual(normalize_category("Kids", "Cartoon Network", "Kids"), "Cartoon")
        self.assertEqual(normalize_category("Kids", "Naruto", "Kids"), "Anime")
        self.assertEqual(normalize_category("Entertainment", "Star Jalsha", "India"), "Drama West Bengal")
        self.assertEqual(normalize_category("Sports", "Cricket Extra", "Sports"), "Cricket")
        self.assertEqual(normalize_category("Sports", "MotoGP", "Sports"), "F1 & Moto")


class StreamRankingTests(unittest.TestCase):
    def test_orders_by_health_then_quality_and_renumbers_priorities(self) -> None:
        streams = [
            {"url": "https://x/offline", "quality": "1080p", "priority": 1, "status": "offline"},
            {"url": "https://x/online-720", "quality": "720p", "priority": 2, "status": "online"},
            {"url": "https://x/online-1080", "quality": "1080p", "priority": 3, "status": "online"},
            {"url": "https://x/unknown", "quality": "1080p", "priority": 4},
        ]

        ranked = rank_streams(streams)

        self.assertEqual(
            [stream["url"] for stream in ranked],
            ["https://x/online-1080", "https://x/online-720", "https://x/unknown", "https://x/offline"],
        )
        self.assertEqual([stream["priority"] for stream in ranked], [1, 2, 3, 4])

    def test_ranking_is_idempotent(self) -> None:
        streams = [
            {"url": "https://x/a", "quality": "720p", "priority": 1},
            {"url": "https://x/b", "quality": "1080p", "priority": 2},
        ]
        once = [stream["url"] for stream in rank_streams(streams)]
        twice = [stream["url"] for stream in rank_streams(streams)]
        self.assertEqual(once, twice)

    def test_order_channels_puts_featured_local_channels_first(self) -> None:
        channels = [
            make_channel("intl", "BBC News", country="International", featured=False),
            make_channel("bd-plain", "ATN Bangla", country="Bangladesh", featured=False),
            make_channel("bd-featured", "Jamuna TV", country="Bangladesh", featured=True),
        ]

        ordered = order_channels(channels, channels)

        self.assertEqual([channel["id"] for channel in ordered], ["bd-featured", "bd-plain", "intl"])


class SeedTests(unittest.TestCase):
    def write_seed(self, directory: Path, payload) -> Path:
        path = directory / "seed_sources.json"
        path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        return path

    def test_rejects_a_non_array_seed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "seed.json"
            path.write_text('{"channels": []}', encoding="utf-8")
            with self.assertRaises(ValueError):
                read_seed_file(path)

    def test_rejects_entries_without_id_or_name(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = self.write_seed(Path(tmp), [{"id": "broken"}])
            with self.assertRaises(ValueError):
                load_seed_channels(path)

    def test_skips_channels_without_streams(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = self.write_seed(
                Path(tmp),
                [make_channel("good", "Good TV"), make_channel("empty", "Empty TV", streams=[])],
            )
            with self.assertLogs("kiraiptv.collect", level="WARNING"):
                loaded = load_seed_channels(path)
            self.assertEqual([channel["id"] for channel in loaded], ["good"])

    def test_folds_repeated_entries_into_mirrors(self) -> None:
        duplicates = [
            make_channel("dup", "Dup TV"),
            make_channel(
                "dup-2",
                "Dup TV",
                streams=[{"url": "https://example.test/second.m3u8", "label": "Second", "quality": "720p", "priority": 1}],
            ),
        ]

        merged = merge_duplicate_channels(duplicates)

        self.assertEqual(len(merged), 1)
        self.assertEqual(
            [stream["url"] for stream in merged[0]["streams"]],
            ["https://example.test/dup.m3u8", "https://example.test/second.m3u8"],
        )
        self.assertEqual([stream["priority"] for stream in merged[0]["streams"]], [1, 2])

    def test_persist_seed_keeps_file_order_and_never_drops_entries(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = self.write_seed(Path(tmp), [make_channel("a", "A TV"), make_channel("b", "B TV")])
            original = read_seed_file(path)

            updated = {**original[1], "quality": "720p"}
            written = persist_seed(path, original, {"b": updated})

            self.assertTrue(written)
            saved = read_seed_file(path)
            self.assertEqual([channel["id"] for channel in saved], ["a", "b"])
            self.assertEqual(saved[1]["quality"], "720p")
            self.assertFalse(persist_seed(path, saved, {"b": updated}))


class MirrorMergeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.seed = [make_channel("jamuna", "Jamuna TV")]

    def test_attaches_a_new_mirror_to_a_known_channel(self) -> None:
        entries = [
            {"name": "Jamuna TV", "url": "https://upstream.test/jamuna.m3u8", "quality": "720p", "category": "News"},
        ]

        merged, added = merge_mirrors(self.seed, entries)

        self.assertEqual(added, 1)
        streams = merged["jamuna"]["streams"]
        self.assertEqual([stream["url"] for stream in streams], [
            "https://example.test/jamuna.m3u8",
            "https://upstream.test/jamuna.m3u8",
        ])
        self.assertEqual(streams[1]["label"], "IPTV-Org 720p")
        self.assertEqual([stream["priority"] for stream in streams], [1, 2])

    def test_never_adds_a_channel_outside_the_seed(self) -> None:
        entries = [
            {"name": "Brand New Channel", "url": "https://upstream.test/new.m3u8", "quality": "1080p", "category": "News"},
        ]

        merged, added = merge_mirrors(self.seed, entries)

        self.assertEqual(added, 0)
        self.assertEqual(list(merged), ["jamuna"])
        self.assertEqual(len(merged["jamuna"]["streams"]), 1)

    def test_ignores_repeated_urls_and_excluded_channels(self) -> None:
        entries = [
            {"name": "Jamuna TV", "url": "https://example.test/jamuna.m3u8", "quality": "1080p", "category": "News"},
            {"name": "Peace TV", "url": "https://upstream.test/peace.m3u8", "quality": "1080p", "category": "Religious"},
        ]

        merged, added = merge_mirrors(self.seed, entries)

        self.assertEqual(added, 0)
        self.assertEqual(len(merged["jamuna"]["streams"]), 1)

    def test_caps_the_mirrors_per_channel(self) -> None:
        entries = [
            {"name": "Jamuna TV", "url": f"https://upstream.test/{index}.m3u8", "quality": "720p", "category": "News"}
            for index in range(10)
        ]

        merged, added = merge_mirrors(self.seed, entries)

        self.assertEqual(added, MAX_STREAMS_PER_CHANNEL - 1)
        self.assertEqual(len(merged["jamuna"]["streams"]), MAX_STREAMS_PER_CHANNEL)

    def test_ambiguous_names_are_left_alone(self) -> None:
        seed = [make_channel("first", "Star TV"), make_channel("second", "STAR-TV")]
        entries = [
            {"name": "Star TV", "url": "https://upstream.test/star.m3u8", "quality": "720p", "category": "Drama"},
        ]

        merged, added = merge_mirrors(seed, entries)

        self.assertEqual(added, 0)
        self.assertEqual(len(merged["first"]["streams"]), 1)
        self.assertEqual(len(merged["second"]["streams"]), 1)

    def test_existing_stream_records_keep_their_shape(self) -> None:
        merged, _ = merge_mirrors(self.seed, [])
        self.assertEqual(sorted(merged["jamuna"]["streams"][0]), ["label", "priority", "quality", "url"])


class PlaylistTests(unittest.TestCase):
    def test_parses_upstream_playlist_metadata(self) -> None:
        content = "\n".join(
            [
                "#EXTM3U",
                '#EXTINF:-1 tvg-id="JamunaTV.bd" group-title="News",Jamuna TV',
                "https://upstream.test/jamuna.m3u8",
                '#EXTINF:-1 group-title="Religious",Peace TV',
                "https://upstream.test/peace.m3u8",
                '#EXTINF:-1 group-title="News",Broken Entry',
                "rtsp://upstream.test/broken",
            ]
        )

        entries = parse_m3u_text(content, "Bangladesh")

        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["name"], "Jamuna TV")
        self.assertEqual(entries[0]["country"], "Bangladesh")
        self.assertEqual(entries[0]["category"], "News")
        self.assertEqual(entries[0]["quality"], "720p")

    def test_renders_one_entry_per_channel_with_escaped_attributes(self) -> None:
        channels = [
            make_channel("quote", 'News "24"', logo="/logos/quote.png", streams=[
                {"url": "https://example.test/quote.m3u8", "label": "Primary", "quality": "1080p", "priority": 1},
            ]),
            make_channel("silent", "Silent TV", streams=[]),
        ]

        rendered = render_m3u(channels)

        self.assertTrue(rendered.startswith("#EXTM3U"))
        self.assertEqual(rendered.count("#EXTINF"), 1)
        self.assertIn("tvg-name=\"News '24'\"", rendered)
        self.assertIn('tvg-logo="/logos/quote.png"', rendered)
        self.assertIn("group-title=\"Bangladesh - News\"", rendered)
        self.assertIn("https://example.test/quote.m3u8", rendered)

    def test_write_outputs_builds_every_playlist_and_the_index(self) -> None:
        channels = [
            make_channel("bd-news", "BD News"),
            make_channel(
                "in-sports",
                "India Sports",
                country="India",
                category="Sports",
                tags=["Sports", "Cricket"],
                streams=[{"url": "https://example.test/in.m3u8", "label": "Primary", "quality": "720p", "priority": 1}],
            ),
        ]

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "countries").mkdir()
            (root / "countries" / "stale.m3u").write_text("#EXTM3U\n", encoding="utf-8")

            payload = write_outputs(channels, root=root)

            self.assertEqual(payload["totalChannels"], 2)
            self.assertEqual(payload["totalStreams"], 2)
            self.assertEqual(payload["countries"], ["Bangladesh", "India"])
            self.assertIn("Cricket", payload["categories"])
            self.assertEqual((root / "master.m3u").read_text(encoding="utf-8").count("#EXTINF"), 2)
            self.assertTrue((root / "countries" / "bangladesh.m3u").exists())
            self.assertTrue((root / "countries" / "india.m3u").exists())
            self.assertTrue((root / "categories" / "cricket.m3u").exists())
            self.assertFalse((root / "countries" / "stale.m3u").exists())
            self.assertEqual(list(root.rglob("*.tmp")), [])

            index = json.loads((root / "channels_index.json").read_text(encoding="utf-8"))
            self.assertEqual([channel["id"] for channel in index["channels"]], ["bd-news", "in-sports"])


class LogoArtworkTests(unittest.TestCase):
    def catalog(self) -> LogoCatalog:
        logos = [
            {"channel": "JamunaTV.bd", "url": "https://logos.test/jamuna-small.png", "format": "PNG", "width": 100, "height": 100, "in_use": False, "feed": None},
            {"channel": "JamunaTV.bd", "url": "https://logos.test/jamuna.png", "format": "PNG", "width": 512, "height": 512, "in_use": True, "feed": None},
            {"channel": "Shared.bd", "url": "https://logos.test/shared.png", "format": "PNG", "width": 512, "height": 512, "in_use": True, "feed": None},
            {"channel": "Shared2.bd", "url": "https://logos.test/shared2.png", "format": "PNG", "width": 512, "height": 512, "in_use": True, "feed": None},
        ]
        channels = [
            {"id": "JamunaTV.bd", "name": "Jamuna TV", "alt_names": []},
            {"id": "Shared.bd", "name": "Shared TV", "alt_names": []},
            {"id": "Shared2.bd", "name": "Shared TV", "alt_names": []},
        ]
        return LogoCatalog.from_payloads(logos, channels)

    def test_prefers_live_artwork_of_the_main_feed(self) -> None:
        source = self.catalog().lookup(name="Jamuna TV")
        self.assertIsNotNone(source)
        self.assertEqual(source.url, "https://logos.test/jamuna.png")

    def test_ambiguous_names_are_not_matched(self) -> None:
        self.assertIsNone(self.catalog().lookup(name="Shared TV"))

    def test_download_reuses_an_existing_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            logos_dir = Path(tmp)
            (logos_dir / "jamuna.png").write_bytes(b"cached")

            def exploding_fetch(*args, **kwargs):
                raise AssertionError("existing artwork must not be downloaded again")

            source = LogoSource("JamunaTV.bd", "https://logos.test/jamuna.png", "PNG", 512, 512, True, None)
            path = download_logo(source, "jamuna", logos_dir, fetch_bytes=exploding_fetch)

            self.assertEqual(path, "/logos/jamuna.png")

    def test_download_stores_new_artwork(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            logos_dir = Path(tmp)
            source = LogoSource("JamunaTV.bd", "https://logos.test/jamuna.png", "PNG", 512, 512, True, None)
            png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64

            path = download_logo(
                source,
                "jamuna",
                logos_dir,
                fetch_bytes=lambda url, timeout: (png, "image/png"),
            )

            self.assertEqual(path, "/logos/jamuna.png")
            self.assertEqual((logos_dir / "jamuna.png").read_bytes(), png)

    def test_download_names_the_file_after_the_real_image_bytes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            logos_dir = Path(tmp)
            source = LogoSource("JamunaTV.bd", "https://logos.test/logo", "", 512, 512, True, None)
            png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64

            path = download_logo(
                source,
                "jamuna",
                logos_dir,
                fetch_bytes=lambda url, timeout: (png, "application/octet-stream"),
            )

            self.assertEqual(path, "/logos/jamuna.png")

    def test_sniffing_identifies_images_and_rejects_pages(self) -> None:
        self.assertEqual(sniff_image_extension(b"\x89PNG\r\n\x1a\n" + b"\x00"), ".png")
        self.assertEqual(sniff_image_extension(b"\xff\xd8\xff\xe0" + b"\x00"), ".jpg")
        self.assertEqual(sniff_image_extension(b"GIF89a" + b"\x00"), ".gif")
        self.assertEqual(sniff_image_extension(b"RIFF\x00\x00\x00\x00WEBPVP8 "), ".webp")
        self.assertEqual(sniff_image_extension(b'<svg xmlns="http://www.w3.org/2000/svg"/>'), ".svg")
        self.assertIsNone(sniff_image_extension(b"<!DOCTYPE html><html></html>"))

    def test_apply_logos_skips_channels_that_already_have_artwork(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            logos_dir = Path(tmp)
            (logos_dir / "jamuna.png").write_bytes(b"cached")
            covered = make_channel("jamuna", "Jamuna TV", logo="/logos/jamuna.png")
            missing = make_channel("other", "Other TV")
            catalog = LogoCatalog.from_payloads(
                [
                    {
                        "channel": "OtherTV.bd",
                        "url": "https://logos.test/other.png",
                        "format": "PNG",
                        "width": 512,
                        "height": 512,
                        "in_use": True,
                        "feed": None,
                    }
                ],
                [{"id": "OtherTV.bd", "name": "Other TV"}],
            )

            assigned = apply_logos(
                [(covered, ""), (missing, "")],
                catalog,
                logos_dir,
                downloader=lambda logo, channel_id, directory: f"/logos/{channel_id}.png",
            )

            self.assertEqual(assigned, ["other"])
            self.assertEqual(missing["logo"], "/logos/other.png")
            self.assertEqual(covered["logo"], "/logos/jamuna.png")

    def test_logo_on_disk_requires_a_matching_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            logos_dir = Path(tmp)
            channel = make_channel("jamuna", "Jamuna TV", logo="/logos/jamuna.png")
            self.assertFalse(logo_on_disk(channel, logos_dir))
            (logos_dir / "jamuna.png").write_bytes(b"cached")
            self.assertTrue(logo_on_disk(channel, logos_dir))

    def test_capture_missing_logos_is_a_no_op_when_artwork_is_complete(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            logos_dir = Path(tmp)
            (logos_dir / "jamuna.png").write_bytes(b"cached")
            channel = make_channel("jamuna", "Jamuna TV", logo="/logos/jamuna.png")

            self.assertEqual(capture_missing_logos([channel], logos_dir=logos_dir), [])


class HealthTests(unittest.TestCase):
    ONLINE_CHAIN = {
        "https://stream.test/master.m3u8": (200, "https://stream.test/master.m3u8", b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nvariant.m3u8\n"),
        "https://stream.test/variant.m3u8": (200, "https://stream.test/variant.m3u8", b"#EXTM3U\n#EXTINF:6,\nsegment.ts\n"),
        "https://stream.test/segment.ts": (200, "https://stream.test/segment.ts", b"\x00" * 2048),
    }

    def fetch(self, responses):
        def fetch(url, timeout, limit=MANIFEST_SNIFF_BYTES):
            if url not in responses:
                raise urllib.error.URLError("no route")
            return responses[url]

        return fetch

    def test_probe_reports_a_full_hls_chain_online(self) -> None:
        status, latency = probe_stream("https://stream.test/master.m3u8", fetch=self.fetch(self.ONLINE_CHAIN))
        self.assertEqual(status, "online")
        self.assertIsInstance(latency, int)

    def test_probe_reports_a_non_hls_response_as_degraded(self) -> None:
        responses = {"https://stream.test/master.m3u8": (200, "https://stream.test/master.m3u8", b"<html>nope</html>")}
        status, _ = probe_stream("https://stream.test/master.m3u8", fetch=self.fetch(responses))
        self.assertEqual(status, "degraded")

    def test_probe_reports_a_missing_manifest_offline_without_retrying(self) -> None:
        calls = []

        def fetch(url, timeout, limit=MANIFEST_SNIFF_BYTES):
            calls.append(url)
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)

        status, latency = probe_stream("https://stream.test/gone.m3u8", attempts=3, fetch=fetch)

        self.assertEqual((status, latency), ("offline", None))
        self.assertEqual(len(calls), 1)

    def test_probe_retries_a_server_error_then_succeeds(self) -> None:
        calls = []

        def fetch(url, timeout, limit=MANIFEST_SNIFF_BYTES):
            calls.append(url)
            if len(calls) == 1:
                raise urllib.error.HTTPError(url, 503, "Unavailable", {}, None)
            return self.ONLINE_CHAIN[url]

        status, _ = probe_stream("https://stream.test/master.m3u8", attempts=2, fetch=fetch)

        self.assertEqual(status, "online")
        self.assertGreater(len(calls), 1)

    def test_probe_channels_keys_results_by_channel_and_mirror(self) -> None:
        channels = [{"id": "one", "streams": [{"url": "https://a.test/x"}, {"url": "https://b.test/x"}]}]

        def prober(url, timeout, attempts):
            return ("online", 10) if "a.test" in url else ("offline", None)

        results = probe_channels(channels, prober=prober)

        self.assertEqual(results[("one", 0)], ("online", 10))
        self.assertEqual(results[("one", 1)], ("offline", None))

    def test_apply_results_marks_mirrors_and_moves_working_ones_first(self) -> None:
        channels = [
            make_channel(
                "jamuna",
                "Jamuna TV",
                streams=[
                    {"url": "https://dead.test/a.m3u8", "label": "Primary", "quality": "1080p", "priority": 1},
                    {"url": "https://live.test/a.m3u8", "label": "Backup", "quality": "720p", "priority": 2},
                    {"url": "http://plain.test/a.m3u8", "label": "Plain", "quality": "720p", "priority": 3},
                ],
            )
        ]
        results = {("jamuna", 0): ("offline", None), ("jamuna", 1): ("online", 42), ("jamuna", 2): ("degraded", 90)}

        online = apply_results(channels, results)

        streams = channels[0]["streams"]
        self.assertEqual(online, 1)
        self.assertEqual([stream["url"] for stream in streams], [
            "https://live.test/a.m3u8",
            "http://plain.test/a.m3u8",
            "https://dead.test/a.m3u8",
        ])
        self.assertEqual([stream["priority"] for stream in streams], [1, 2, 3])
        self.assertEqual(streams[0]["status"], "online")
        self.assertEqual(streams[0]["latencyMs"], 42)
        self.assertTrue(streams[1]["proxyRecommended"])
        self.assertNotIn("proxyRecommended", streams[0])
        self.assertEqual(channels[0]["quality"], "720p")

    def test_check_catalogue_refreshes_seed_and_outputs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            seed_path = root / "seed_sources.json"
            seed_path.write_text(
                json.dumps([make_channel("jamuna", "Jamuna TV")], indent=2) + "\n",
                encoding="utf-8",
            )

            payload = check_catalogue(
                seed_path=seed_path,
                prober=lambda url, timeout, attempts: ("online", 120),
                root=root,
            )

            self.assertEqual(payload["totalChannels"], 1)
            self.assertEqual(payload["verifiedOnlineStreams"], 1)
            self.assertIn("lastHealthCheckAt", payload)
            self.assertTrue((root / "channels_index.json").exists())
            self.assertTrue((root / "master.m3u").exists())

            saved = json.loads(seed_path.read_text(encoding="utf-8"))
            self.assertEqual(saved[0]["streams"][0]["status"], "online")
            self.assertEqual(saved[0]["streams"][0]["latencyMs"], 120)

    def test_check_catalogue_dry_run_writes_nothing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            seed_path = root / "seed_sources.json"
            original = json.dumps([make_channel("jamuna", "Jamuna TV")], indent=2) + "\n"
            seed_path.write_text(original, encoding="utf-8")

            payload = check_catalogue(
                seed_path=seed_path,
                prober=lambda url, timeout, attempts: ("offline", None),
                write=False,
                root=root,
            )

            self.assertEqual(payload["verifiedOnlineStreams"], 0)
            self.assertEqual(seed_path.read_text(encoding="utf-8"), original)
            self.assertFalse((root / "channels_index.json").exists())
            self.assertFalse((root / "master.m3u").exists())


class CatalogueIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.seed = read_seed_file(SEED_PATH)
        cls.channels = load_seed_channels(SEED_PATH)
        cls.index = json.loads(INDEX_PATH.read_text(encoding="utf-8"))

    def test_every_seed_entry_is_unique(self) -> None:
        ids = [channel["id"] for channel in self.channels]
        slugs = [canonical_slug(channel["name"]) for channel in self.channels]

        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(slugs), len(set(slugs)))

    def test_no_channel_is_empty_or_repeats_a_mirror(self) -> None:
        for channel in self.channels:
            urls = [stream["url"] for stream in channel["streams"]]
            self.assertTrue(urls, f"{channel['id']} has no mirrors")
            self.assertEqual(len(urls), len(set(urls)), f"{channel['id']} repeats a mirror")
            self.assertLessEqual(len(urls), MAX_STREAMS_PER_CHANNEL)

    def test_content_policy_is_respected(self) -> None:
        offenders = [
            channel["id"]
            for channel in self.channels
            if is_excluded_channel(channel["name"], channel.get("category", ""))
        ]
        self.assertEqual(offenders, [])

    def test_retired_channels_stay_out_of_the_catalogue(self) -> None:
        retired = {"gazitv-bd-sd", "m3uworld4k-bd-hd"}
        self.assertEqual(retired & {channel["id"] for channel in self.channels}, set())

    def test_every_logo_reference_has_a_file_and_no_orphans_remain(self) -> None:
        referenced = {
            Path(channel["logo"]).name
            for channel in self.channels
            if str(channel.get("logo", "")).startswith("/logos/")
        }
        on_disk = {path.name for path in LOGOS_DIR.glob("*") if path.is_file()}

        self.assertEqual(sorted(referenced - on_disk), [])
        self.assertEqual(sorted(on_disk - referenced), [])

    def test_index_matches_the_seed(self) -> None:
        self.assertEqual(self.index["totalChannels"], len(self.channels))
        self.assertEqual(self.index["totalStreams"], sum(len(channel["streams"]) for channel in self.channels))
        self.assertEqual(
            {channel["id"] for channel in self.index["channels"]},
            {channel["id"] for channel in self.channels},
        )

    def test_playlists_cover_every_channel(self) -> None:
        master = MASTER_PATH.read_text(encoding="utf-8")
        self.assertEqual(master.count("#EXTINF"), len(self.channels))

        expected_countries = {f"{slugify(country)}.m3u" for country in self.index["countries"]}
        expected_categories = {f"{slugify(category)}.m3u" for category in self.index["categories"]}

        country_files = {path.name for path in (CHANNELS_DIR / "countries").glob("*.m3u")}
        category_files = {path.name for path in (CHANNELS_DIR / "categories").glob("*.m3u")}

        self.assertEqual(country_files, expected_countries)
        self.assertEqual(category_files, expected_categories)

        for path in sorted((CHANNELS_DIR / "countries").glob("*.m3u")):
            self.assertGreater(path.read_text(encoding="utf-8").count("#EXTINF"), 0, path.name)
        for path in sorted((CHANNELS_DIR / "categories").glob("*.m3u")):
            self.assertGreater(path.read_text(encoding="utf-8").count("#EXTINF"), 0, path.name)


if __name__ == "__main__":
    unittest.main()
