"""Prepare the private Guadalmina clip for baja.py from DGC INSPIRE CP and BU.

Offline unless --fetch is given. See docs/guadalmina-inputs.md for coverage.
"""
import argparse
from collections import Counter
from datetime import date, datetime, timezone
import hashlib
from http.client import HTTPException
import json
from pathlib import Path
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

import numpy as np
from pyproj import Transformer
import shapely as geo
from shapely.geometry import Polygon, box

CACHE = Path(".cache/cadastre")
LAYERS = {
    "CadastralParcel": "parcels", "Building": "buildings",
    "BuildingPart": "parts", "OtherConstruction": "pools",
}
WINDOW = box(-2190, 260, -180, 2350)
WGS84 = Transformer.from_crs(25830, 4326, always_xy=True)
GML = "{http://www.opengis.net/gml/3.2}"
EMPTY = "No records founded for BBOX and SRS provided"


def tiles(kind):
    service = "CP" if kind == "CadastralParcel" else "BU"
    layer = f"{service}.{kind.upper()}"
    for i in range(3):
        for j in range(3):
            # The full north-centre CP request repeatedly reset the connection.
            split = service == "CP" and (i, j) == (1, 2)
            width = 360 if split else 720
            for half in range(720 // width):
                x, y = 319620 + 720*i + width*half, 4036670 + 720*j
                bounds = [x, y, x + width, y + 720]
                suffix = f"-sub{half}" if split else ""
                url = (f"https://ovc.catastro.meh.es/INSPIRE/wfs{service}.aspx?"
                       f"service=wfs&version=2.0.0&request=getfeature&typenames={layer}"
                       f"&bbox={','.join(map(str, bounds))}&srsname=EPSG::25830")
                yield f"{layer}-{i}-{j}{suffix}.gml", bounds, url


def collection(data, kind):
    doc = ET.fromstring(data)
    tag = doc.tag.split("}")[-1]
    if tag == "ExceptionReport" and doc.findtext(".//{*}ExceptionText", "").strip() == EMPTY:
        return [], 0
    if tag != "FeatureCollection":
        raise ValueError("Expected a DGC FeatureCollection or explicit empty window")
    features = doc.findall("./{*}member/{*}" + kind) + doc.findall("./{*}featureMember/{*}" + kind)
    members = len(doc.findall("{*}member")) + len(doc.findall("{*}featureMember"))
    returned = int(doc.get("numberReturned", len(features)))
    matched = int(doc.get("numberMatched", returned))
    if members != len(features) or not members or matched != returned or max(returned, members) >= 5000:
        raise ValueError("Wrong layer, unexpected empty collection or truncated WFS response")
    return features, returned


def download(url):
    request = Request(url, headers={"User-Agent": "SanPedroGame/1.1 (https://github.com/joshuasknott/sanpedro)"})
    for attempt in range(3):
        time.sleep(0.5 + 2 * attempt)
        try:
            with urlopen(request, timeout=90) as response:
                return response.read()
        except HTTPError as error:
            # DGC can return its explicit empty-window XML with an HTTP error.
            body = error.read()
            if EMPTY.encode() in body:
                return body
            if error.code < 500 or attempt == 2:
                raise
        except (OSError, HTTPException):
            if attempt == 2:
                raise


def read_tile(root, manifest, kind, name, url, fetch):
    path = root / name
    if name in manifest:
        receipt = manifest[name]
        data = path.read_bytes()
        if receipt["url"] != url or receipt["bytes"] != len(data):
            raise ValueError(f"Wrong request or file size for {name}")
    else:
        if path.exists():
            raise ValueError(f"Missing receipt for {name}")
        if not fetch:
            return None
        try:
            data = download(url)
        except (OSError, HTTPException) as error:
            print(f"{name} failed: {error}")
            return None
        receipt = dict(file=name, url=url, bytes=len(data), utc=datetime.now(timezone.utc).isoformat())

    digest = hashlib.sha256(data).hexdigest()
    if receipt.get("sha256", digest) != digest:
        raise ValueError(f"Checksum mismatch for {name}")
    features, reported = collection(data, kind)
    if name not in manifest:
        with path.open("xb") as file:
            file.write(data)
        with (root / "requests.ndjson").open("a", encoding="utf8") as log:
            log.write(json.dumps(dict(receipt, sha256=digest)) + "\n")
    report = dict(file=name, accessed=receipt["utc"][:10], sha256=digest,
                  features=len(features), reported=reported)
    return features, report


def ring(node):
    pos = node.find(".//" + GML + "posList")
    if pos is None or pos.get("srsDimension", "2") != "2":
        raise ValueError("Expected a 2D GML ring")
    points = np.array(pos.text.split(), dtype=float).reshape(-1, 2)
    count = int(pos.get("count", len(points)))
    if len(points) < 4 or len(points) != count or not np.array_equal(points[0], points[-1]):
        raise ValueError("Malformed or unclosed GML ring")
    lon, lat = WGS84.transform(points[:, 0], points[:, 1], errcheck=True)
    return np.column_stack(((lon + 4.988) * 89610, (36.48 - lat) * 111100))


def polygons(shape):
    if shape.is_empty:
        return
    if shape.geom_type == "Polygon":
        yield shape
    for child in getattr(shape, "geoms", ()):
        yield from polygons(child)


def flatten(boundary):
    return np.round(np.asarray(boundary.coords)[:-1].ravel(), 3).tolist()


def clip(feature):
    crs = {node.get("srsName") for node in feature.iter() if node.get("srsName")}
    if not crs or not all(name.endswith((":25830", "/25830")) for name in crs):
        raise ValueError("Expected EPSG:25830")
    patches = feature.findall(".//" + GML + "PolygonPatch") + feature.findall(".//" + GML + "Polygon")
    if not patches or len(patches) != len(feature.findall(".//" + GML + "exterior")):
        raise ValueError("Unsupported GML surface")
    for patch in patches:
        shape = Polygon(ring(patch.find(GML + "exterior")), [ring(h) for h in patch.findall(GML + "interior")])
        if not shape.is_valid:
            shape = geo.make_valid(shape)
        clipped = not WINDOW.covers(shape)
        if clipped:
            shape = shape.intersection(WINDOW)
        for p in polygons(geo.set_precision(shape, 0.001)):
            if not p.is_valid or not WINDOW.covers(p):
                raise ValueError("Invalid polygon in local coordinates")
            yield dict(p=flatten(p.exterior), holes=[flatten(h) for h in p.interiors], clipped=clipped)


def rows(layer, features, cutoff, stats):
    # Tile overlaps can renumber _partN. Join parts and pools by lot and
    # geometry instead, retaining the original tile and patch traversal order.
    seen = {}
    for feature in features:
        def field(name):
            return feature.findtext(".//{*}" + name) or None

        start = field("beginLifespanVersion")
        if not start:
            stats["undated"] += 1
        elif date.fromisoformat(start[:10]) > cutoff:
            stats["newerThanCutoff"] += 1
            continue
        if layer == "pools" and field("constructionNature") != "openAirPool":
            continue
        lot = (field("localId") or "")[:14]
        uid = feature.get(GML + "id")
        if len(lot) != 14 or not uid:
            raise ValueError("Missing DGC join key")
        coords = tuple(" ".join(pos.text.split()) for pos in feature.iter(GML + "posList"))
        if layer in ("parts", "pools"):
            uid = lot, coords
        attrs = {"lot": lot}
        if layer == "parts":
            attrs["floors"] = int(field("numberOfFloorsAboveGround") or 0)
        if layer == "buildings":
            year = field("beginning")
            attrs.update(use=field("currentUse"), year=int(year[:4]) if year else None)
        if uid in seen:
            previous, geometry, _ = seen[uid]
            if geometry != coords or previous["lot"] != lot:
                raise ValueError("Inconsistent DGC feature across tiles")
            if layer == "parts" and previous["floors"] != attrs["floors"]:
                previous["floors"] = 0
                stats["floorConflicts"] += 1
            stats["duplicates"] += 1
            continue
        seen[uid] = attrs, coords, feature

    for attrs, _, feature in seen.values():
        if layer == "parts" and attrs["floors"] <= 0:
            continue
        for polygon in clip(feature):
            yield dict(attrs, **polygon)


def normalise(layers):
    # Sort the union once, preserving shared numbering even for unmatched lots.
    keys = sorted({row["lot"] for layer in layers.values() for row in layer})
    numbers = {key: i for i, key in enumerate(keys, 1)}
    for layer in layers.values():
        for row in layer:
            row["lot"] = numbers[row["lot"]]
    parcels = {row["lot"] for row in layers["parcels"]}
    return {layer: len({r["lot"] for r in layers[layer]} - parcels) for layer in ("buildings", "pools")}


def survey(root, cutoff, fetch=False, allow_partial_parcels=False):
    log = root / "requests.ndjson"
    manifest = {}
    if log.exists():
        for line in log.read_text(encoding="utf8").splitlines():
            receipt = json.loads(line)
            manifest[receipt["file"]] = receipt
    requests, missing, mismatches = [], [], []
    layers, stats = {}, {}
    for kind, layer in LAYERS.items():
        features, counts = [], Counter()
        for name, bounds, url in tiles(kind):
            tile = read_tile(root, manifest, kind, name, url, fetch)
            if tile is None:
                missing.append(dict(layer=layer, file=name, EPSG25830=bounds))
                continue
            items, report = tile
            requests.append(report)
            if report["features"] != report["reported"]:
                mismatches.append(report)
                counts["countDiscrepancies"] += 1
            features.extend(items)
        layers[layer] = list(rows(layer, features, cutoff, counts))
        stats[layer] = dict(counts, polygons=len(layers[layer]))
    for gap in missing + mismatches:
        print("Coverage warning:", gap)
    if any(not allow_partial_parcels or not gap["file"].startswith("CP.") for gap in missing + mismatches):
        raise ValueError("Incomplete DGC coverage. Review missing windows and record counts.")
    if not all(layers.values()):
        raise ValueError("No usable geometry for one or more layers")
    unmatched = normalise(layers)
    meta = dict(source="Dirección General del Catastro INSPIRE CP/BU", bounds=WINDOW.bounds,
                cutoff=cutoff.isoformat(), missingWindows=missing, unmatchedLots=unmatched,
                stats=stats, requests=requests)
    return dict(meta=meta, **layers)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--cutoff", type=date.fromisoformat, default=date(2026, 12, 26))
    parser.add_argument("--fetch", action="store_true", help="request missing GML tiles")
    parser.add_argument("--allow-partial-parcels", action="store_true", help="accept CP gaps after review")
    parser.add_argument("--check", action="store_true", help="skip writing the normalised clip")
    args = parser.parse_args()
    output = args.cache / "guadalmina.json"
    if output.exists() and not args.check:
        parser.error(f"{output} already exists. Use --check or a fresh --cache directory.")
    if args.fetch:
        args.cache.mkdir(parents=True, exist_ok=True)
    result = survey(args.cache, args.cutoff, args.fetch, args.allow_partial_parcels)
    print(result["meta"]["stats"], "Unmatched lots:", result["meta"]["unmatchedLots"])
    if not args.check:
        with output.open("x", encoding="utf8") as file:
            json.dump(result, file, separators=(",", ":"), allow_nan=False)
