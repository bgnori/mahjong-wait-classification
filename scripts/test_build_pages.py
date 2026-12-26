import json
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

import build_pages


class BuildPagesTest(unittest.TestCase):
    def test_build_does_not_claim_reserved_ci_path(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            self.assertFalse((output / "ci").exists())

    def test_build_includes_shared_decomposition_scripts(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            viewer = (output / "index.html").read_text(encoding="utf-8")
            classifier = (output / "classifier/index.html").read_text(encoding="utf-8")
            for name in ("classification-table.js", "classifier.js", "decomposition-view.js"):
                self.assertIn(f'src="classifier/{name}"', viewer)
                self.assertIn(f'src="{name}"', classifier)
                self.assertTrue((output / "classifier" / name).is_file())
            self.assertIn('src="shanten.js"', classifier)
            self.assertTrue((output / "classifier/shanten.js").is_file())

    def test_build_includes_google_site_verification_file(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            verification_file = output / "classifier/googlef0d3e3448c6a51cd.html"
            self.assertEqual(
                verification_file.read_text(encoding="utf-8"),
                "google-site-verification: googlef0d3e3448c6a51cd.html\n",
            )

    def test_classifier_canonical_omits_hand_parameter(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            classifier = (output / "classifier/index.html").read_text(encoding="utf-8")
            self.assertEqual(classifier.count('rel="canonical"'), 1)
            self.assertIn(
                '<link rel="canonical" href="https://bgnori.github.io/'
                'mahjong-wait-classification/classifier/">',
                classifier,
            )

    def test_build_includes_public_page_sitemap(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            sitemap = ET.parse(output / "sitemap.xml")
            namespace = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
            self.assertEqual(
                [element.text for element in sitemap.findall("s:url/s:loc", namespace)],
                [
                    "https://bgnori.github.io/mahjong-wait-classification/",
                    "https://bgnori.github.io/mahjong-wait-classification/classifier/",
                    "https://bgnori.github.io/mahjong-wait-classification/frequency/",
                    "https://bgnori.github.io/mahjong-wait-classification/quiz/",
                ],
            )
            self.assertTrue((output / "index.html").is_file())
            self.assertTrue((output / "classifier/index.html").is_file())
            self.assertTrue((output / "frequency/index.html").is_file())

    def test_build_wires_quiz_to_shared_data_and_generates_reserve(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            page = output / "quiz/index.html"
            html = page.read_text(encoding="utf-8")
            self.assertIn('src="../frequency/data-expanded.js"', html)
            for source in re.findall(r'<script src="([^"]+)"', html):
                self.assertTrue((page.parent / source).is_file(), source)
            frequency = (output / "frequency/index.html").read_text(encoding="utf-8")
            self.assertIn('href="../quiz/"', frequency)
            reserve = (page.parent / "reserve.js").read_text(encoding="utf-8")
            pools = json.loads(reserve.removeprefix("globalThis.WaitQuizReserve = ").rstrip(";\n"))
            data = (output / "frequency/data-expanded.js").read_text(encoding="utf-8")
            rows = json.loads(re.search(r"const data = (\[.*\]);", data, re.S).group(1))
            keys = [f"{row['id']}:{row['profile']}" for row in rows]
            self.assertEqual(set(pools), set(keys))
            self.assertTrue(all(1 <= len(pool) <= 14 for pool in pools.values()))
            for start, end in ((0, 10), (10, 39), (39, 131), (131, 247)):
                self.assertGreaterEqual(len({hand for key in keys[start:end] for hand, _ in pools[key]}), 14)
            self.assertIn("tiles.js", html)

    def test_frequency_page_publishes_only_aggregate_and_public_examples(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output = Path(temporary_directory)
            with patch.object(build_pages, "result_revision", return_value={}):
                build_pages.build(output, "example/project")
            page = (output / "frequency/index.html").read_text(encoding="utf-8")
            self.assertIn('src="data.js"', page)
            self.assertIn('src="data-expanded.js"', page)
            self.assertIn('href="?sample=expanded"', page)
            self.assertIn('src="app.js"', page)
            self.assertIn('rel="canonical"', page)
            self.assertIn('data-goatcounter="https://bgnori.goatcounter.com/count"', page)
            self.assertIn('async src="//gc.zgo.at/count.js"', page)
            self.assertIn("../#classification-", (output / "frequency/app.js").read_text(encoding="utf-8"))
            self.assertIn('href="frequency/"', (output / "index.html").read_text(encoding="utf-8"))
            self.assertIn('href="../frequency/"', (output / "classifier/index.html").read_text(encoding="utf-8"))
            allowed = {"rank", "rankLow", "rankHigh", "id", "profile", "codes", "count", "hand", "waits"}
            for name, classes, total in (("data.js", 125, 58801), ("data-expanded.js", 247, 551259)):
                with self.subTest(asset=name):
                    data = (output / "frequency" / name).read_text(encoding="utf-8")
                    rows = json.loads(re.search(r"const data = (\[.*\]);", data, re.S).group(1))
                    self.assertEqual(len(rows), classes)
                    self.assertEqual(sum(row["count"] for row in rows), total)
                    self.assertTrue(all(set(row) == allowed for row in rows))
                    self.assertTrue(all(row["hand"] and row["waits"] for row in rows))
                    for private in ("202501", "202502", "202512", "bootstrap", "source", "match_id", "player", "tenhou"):
                        self.assertNotIn(private, data.lower())

    def test_write_report_adds_result_revision(self) -> None:
        revision = {
            "commit": "a" * 40,
            "committedAt": "2026-10-27T12:00:00+00:00",
            "sourcePath": "reports/example.json",
            "commitUrl": "https://github.com/example/project/commit/" + "a" * 40,
        }
        with tempfile.TemporaryDirectory() as temporary_directory:
            directory = Path(temporary_directory)
            source = directory / "source.json"
            destination = directory / "destination.json"
            source.write_text(
                json.dumps(
                    {
                        "reportType": "mahjong-wait-report",
                        "schemaVersion": 2,
                        "tileCount": 4,
                    }
                ),
                encoding="utf-8",
            )

            build_pages.write_report(source, destination, revision)

            result = json.loads(destination.read_text(encoding="utf-8"))
            self.assertEqual(result["tileCount"], 4)
            self.assertEqual(result["resultRevision"], revision)


if __name__ == "__main__":
    unittest.main()
