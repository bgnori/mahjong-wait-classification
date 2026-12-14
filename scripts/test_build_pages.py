import json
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
                ],
            )
            self.assertTrue((output / "index.html").is_file())
            self.assertTrue((output / "classifier/index.html").is_file())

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
