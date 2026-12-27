"""Offline, synthetic WFS and WMS tests. Run with scripts/map on PYTHONPATH."""
from collections import Counter
from contextlib import redirect_stdout
from datetime import date
from io import BytesIO, StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

import cadastre
import ortho

CUTOFF = date(2026, 12, 26)
EMPTY = f"<ExceptionReport><ExceptionText>{cadastre.EMPTY}</ExceptionText></ExceptionReport>".encode()


def fixture(kind, lot="A", suffix="", floors=2, nature="openAirPool", start="2026-12-01"):
    member = "member" if kind == "CadastralParcel" else "gml:featureMember"
    key = lot * 14 + suffix
    return f"""<FeatureCollection xmlns:gml="http://www.opengis.net/gml/3.2" numberReturned="1">
      <{member}><{kind} gml:id="DGC.{key}">
        <localId>{key}</localId><beginLifespanVersion>{start}</beginLifespanVersion>
        <currentUse>1_residential</currentUse><beginning>1998-10-21</beginning>
        <numberOfFloorsAboveGround>{floors}</numberOfFloorsAboveGround>
        <numberOfFloorsBelowGround>1</numberOfFloorsBelowGround><address>PRIVATE</address>
        <constructionNature>{nature}</constructionNature>
        <gml:PolygonPatch srsName="urn:ogc:def:crs:EPSG::25830">
          <gml:exterior><gml:LinearRing><gml:posList count="5">
            320300 4037600 320320 4037600 320320 4037620 320300 4037620 320300 4037600
          </gml:posList></gml:LinearRing></gml:exterior>
          <gml:interior><gml:LinearRing><gml:posList>
            320305 4037605 320310 4037605 320310 4037610 320305 4037610 320305 4037605
          </gml:posList></gml:LinearRing></gml:interior>
        </gml:PolygonPatch>
      </{kind}></{member}>
    </FeatureCollection>""".encode()


class CadastreTests(unittest.TestCase):
    def test_private_clip_and_offline_replay(self):
        def response(url):
            for kind in cadastre.LAYERS:
                if kind.upper() + "&" in url:
                    return fixture(kind)
            self.fail(url)

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.object(cadastre, "download", side_effect=response) as fetch:
                clip = cadastre.survey(root, CUTOFF, fetch=True)
                self.assertEqual(fetch.call_count, 37)
                self.assertEqual(clip, cadastre.survey(root, CUTOFF))
                self.assertEqual(fetch.call_count, 37)
            for layer in cadastre.LAYERS.values():
                row, = clip[layer]
                self.assertEqual(row["lot"], 1)
                self.assertFalse(row["clipped"])
                self.assertEqual(len(row["holes"][0]), 8)
                self.assertTrue(all(-2190 <= x <= -180 for x in row["p"][::2]))
                self.assertTrue(all(260 <= z <= 2350 for z in row["p"][1::2]))
            self.assertEqual(clip["buildings"][0]["year"], 1998)
            self.assertEqual(clip["parts"][0]["floors"], 2)
            for private in ("PRIVATE", "A" * 14, "DGC.", "BelowGround", "localId"):
                self.assertNotIn(private, json.dumps(clip))

            path = root / "BU.BUILDING-0-0.gml"
            path.write_bytes(path.read_bytes().replace(b"1998", b"1999"))
            with self.assertRaisesRegex(ValueError, "Checksum"):
                cadastre.survey(root, CUTOFF)

    def test_coverage(self):
        def response(url):
            if "320700,4038110" in url:
                raise ConnectionResetError()
            if "CP." in url:
                return fixture("CadastralParcel").replace(b'numberReturned="1"', b'numberReturned="2"')
            for kind in list(cadastre.LAYERS)[1:]:
                if kind.upper() + "&" in url:
                    return fixture(kind)

        with tempfile.TemporaryDirectory() as directory, redirect_stdout(StringIO()):
            root = Path(directory)
            with patch.object(cadastre, "download", side_effect=response):
                with self.assertRaisesRegex(ValueError, "Incomplete"):
                    cadastre.survey(root, CUTOFF, fetch=True)
            meta = cadastre.survey(root, CUTOFF, allow_partial_parcels=True)["meta"]
            self.assertEqual(meta["missingWindows"][0]["EPSG25830"], [320700, 4038110, 321060, 4038830])
            self.assertEqual(meta["requests"][0]["reported"], 2)
            self.assertEqual(meta["requests"][0]["features"], 1)

    def test_deduplication_and_filters(self):
        def collect(kind, *options):
            features = [cadastre.collection(fixture(kind, **opts), kind)[0][0] for opts in options]
            return list(cadastre.rows(cadastre.LAYERS[kind], features, CUTOFF, Counter()))

        self.assertFalse(collect("BuildingPart", {"floors": 0}, {"lot": "B", "floors": ""}))
        self.assertFalse(collect("BuildingPart", {}, {"suffix": "_part2", "floors": 1}))
        self.assertFalse(collect("OtherConstruction", {"nature": "other"}))
        self.assertFalse(collect("Building", {"start": "2026-12-27"}))
        layers = dict(parcels=collect("CadastralParcel", {"lot": "B"}, {}),
                      buildings=collect("Building", {"lot": "C"}), pools=[],
                      parts=collect("BuildingPart", {}, {"suffix": "_part9"}))
        self.assertEqual(cadastre.normalise(layers), {"buildings": 1, "pools": 0})
        self.assertEqual([r["lot"] for r in layers["parcels"]], [2, 1])
        self.assertEqual([r["lot"] for r in layers["parts"]], [1])

    def test_reject_wrong_layer_crs_and_unrecognised_exceptions(self):
        self.assertEqual(cadastre.collection(EMPTY, "Building"), ([], 0))
        for data in (b"<ExceptionReport/>", fixture("BuildingPart")):
            with self.assertRaises(ValueError):
                cadastre.collection(data, "Building")
        features, _ = cadastre.collection(fixture("Building").replace(b"25830", b"4326"), "Building")
        with self.assertRaisesRegex(ValueError, "25830"):
            list(cadastre.clip(features[0]))


class OrthoTests(unittest.TestCase):
    def test_grid(self):
        tiles = dict(ortho.tiles())
        self.assertEqual(len(tiles), 16)
        self.assertIn("BBOX=36.4719891989,-5.0121044526,36.4764896490,-5.0065247182&",
                      tiles["-2160_390_500_2500"])
        self.assertIn("-660_1890_500_2500", tiles)

    def test_invalid_jpeg(self):
        image = BytesIO()
        Image.new("RGB", (32, 32)).save(image, format="JPEG")
        with self.assertRaises(ValueError):
            ortho.verify(image.getvalue())
        with self.assertRaises(OSError):
            ortho.verify(b"<ServiceException/>")


if __name__ == "__main__":
    unittest.main()
