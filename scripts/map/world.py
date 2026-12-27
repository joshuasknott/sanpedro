"""Offline map compiler for San Pedro. Coordinates are metres east and south.

The result contains geometry only. Never ship the OSM API response with its
editing history, user names or unrelated features.
"""
import csv
import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely import from_wkb, get_parts, make_valid, prepare, transform
from shapely.geometry import Polygon, LineString, box, Point

from geometry import ROOT, paths, polygons, road_area

ROOT.mkdir(exist_ok=True, parents=True)
RNG = random.Random(294)
AREA = box(-3090, -1480, 1230, 2660)
ORIGIN = (-4.988, 36.48)
SCALE = (89610, 111100)
UTM = Transformer.from_crs(4326, 25830, always_xy=True)
ELEMENTS = list({(e["type"], e["id"]): e for name in ["map", "west", "south"]
                 for e in json.loads(Path(".cache/" + name + ".json").read_text(encoding="utf-8"))["elements"]}.values())


def local(lon, lat):
    return (lon - ORIGIN[0]) * SCALE[0], (ORIGIN[1] - lat) * SCALE[1]


def projection(data):
    return np.column_stack(local(data[:, 0], data[:, 1]))


NODES = {a["id"]: local(a["lon"], a["lat"]) for a in ELEMENTS if a["type"] == "node"}
WAYS = {a["id"]: a for a in ELEMENTS if a["type"] == "way" and a.get("tags")}


def coords(a):
    return [NODES[t] for t in a["nodes"]]


def flat(points):
    return [round(v, 2) for p in points for v in p]


def sample(name, west, north, spacing, x, z, smooth):
    dem = np.asarray(Image.open(".cache/" + name + ".tif"), dtype=float)
    dem[dem < 0] = 0
    e, n = UTM.transform(x / SCALE[0] + ORIGIN[0], ORIGIN[1] - z / SCALE[1])
    row, column = (north - n) / spacing - 0.5, (e - west) / spacing - 0.5
    return map_coordinates(gaussian_filter(dem, smooth), (row, column), mode="nearest")


def terrain(coast):
    z, x = np.mgrid[-1760:3201:8, -3520:1601:8]
    # Smoothing removes 1 m contour quantisation and vertical steps at underpasses.
    y = sample("dem-all", 318000, 4041200, 5, x, z, 3.6)
    depth = np.interp(x, *zip(*coast)) - z
    beach = np.clip(depth * 0.047, -5, 2.8)
    blend = np.clip((depth - 35) / 55, 0, 1)
    y = np.maximum(y, np.minimum(1.65, depth * 0.06)) * blend + beach * (1 - blend)
    np.round(y * 100).astype("<i2").tofile(ROOT / "altitude.bin")
    # Polar samples preserve the mountain profile with fewer far-field triangles.
    angle = np.arange(900) * (2 * np.pi / 900)
    r = np.geomspace(900, 19000, 92)[:, None]
    y = sample("sierra", 304000, 4060000, 25, np.sin(angle) * r, -np.cos(angle) * r, 0.6)
    np.round(y).astype("<u2").tofile(ROOT / "sierra.bin")


def roads():
    result = []
    for way, a in WAYS.items():
        t = a["tags"]
        kind = t.get("highway")
        if t.get("access") in ("no", "private") or t.get("area") == "yes" or t.get("tunnel") == "yes":
            continue
        rank = 0
        if kind in ["motorway", "primary", "trunk", "secondary", "motorway_link", "trunk_link", "primary_link"]:
            rank = 3
        elif kind in ["tertiary", "tertiary_link"]:
            rank = 2
        elif kind in ["residential", "living_street", "unclassified"]:
            rank = 1
        elif kind != "service" or t.get("service") in ("driveway", "parking_aisle", "alley"):
            continue
        circle = t.get("junction") in ("roundabout", "circular")
        one = t.get("oneway") in ("yes", "-1", "1") or circle
        width = [4.8, 6 if one else 7.1, 8.4 if one else 9.3, 9.5 if one else 10.5][rank]
        if circle:
            width = 9.4 if rank > 1 else 6.7
        if kind.endswith("_link"):
            width = 6.2
        if rank == 1 and t.get("lanes") == "2" and one:
            width = 7.8
        if t.get("lanes") == "3":
            width = 10.8
        if t.get("lanes") == "1" and not circle and rank < 2:
            width = 5.5
        line = LineString(coords(a)).intersection(AREA)
        for part in get_parts(line):
            if part.length < 0.05:
                continue
            points = list(part.coords)
            if t.get("oneway") == "-1":
                points.reverse()
            result.append(dict(id=way, name=t.get("name", ""), curve=bool(circle), one=bool(one),
                               rank=rank, width=width, p=flat(points)))
    return result


def buildings(asphalt):
    # Keep a margin along the asphalt even when footprints disagree at the kerb.
    omit = Polygon(coords(WAYS[322431394])).buffer(1.5)
    clear = asphalt.buffer(0.95, quad_segs=2).union(omit)
    prepare(clear)
    result = []
    seen = set()
    with open(".cache/all.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["class"] in ("roof", "greenhouse", "static_caravan", "parking"):
                continue
            obj = transform(from_wkb(row["wkb"]), projection)
            if not AREA.intersects(obj) or obj.area < 16 or obj.intersects(omit):
                continue
            for shape in polygons(make_valid(obj)):
                poly = Polygon(shape.exterior).simplify(0.48)
                if clear.intersects(poly):
                    poly = poly.difference(clear)
                for p in polygons(poly):
                    if p.area < 22 or p.area < shape.area * 0.12:
                        continue
                    p = p.simplify(0.35)
                    x, z = p.centroid.coords[0]
                    floors = int(row["num_floors"] or 0) or round(float(row["height"] or 0) / 3.25)
                    town = x > -850 and z < x * -0.6 - 265
                    if not floors:
                        floors = RNG.choice([3, 4, 5, 5, 6]) if p.area > 440 else RNG.choice([2, 2, 3, 4] if town else [1, 2, 2, 3])
                    if p.area < 58:
                        floors = min(floors, 2)
                    commercial = row["class"] in ("commercial", "retail", "industrial", "warehouse", "school")
                    style = 3 if commercial else 2 if town and z < -220 else 1 if floors >= 3 else 0
                    # Two misclassified footprints cover public sculpture and a fountain.
                    if p.contains(Point(31, 285.7)) or p.contains(Point(-322, -7)):
                        continue
                    ring = flat(list(p.exterior.coords)[:-1])
                    key = tuple(sorted(paths(ring)))
                    if key in seen:
                        continue
                    seen.add(key)
                    result.append([min(10, max(1, floors)), style, *ring])
    return result


def features():
    green, paths, pools, fountains, parks, fields = [], [], [], [], [], []
    for a in WAYS.values():
        t = a["tags"]
        line = coords(a)
        if not AREA.intersects(Point(line[0])):
            continue
        closed = line[0] == line[-1] and len(line) > 3
        if t.get("leisure") == "swimming_pool" and closed:
            p = Polygon(line)
            if 15 < p.area < 2400:
                pools.append(flat(list(p.simplify(0.35).exterior.coords)[:-1]))
        if closed and t.get("amenity") == "fountain":
            p = Polygon(line)
            fountains.append([*flat([p.centroid.coords[0]]), round(min(9, math.sqrt(p.area / math.pi)), 2)])
        if closed and (t.get("leisure") in ("garden", "park", "playground") or t.get("landuse") in ("grass", "forest") or t.get("natural") == "wood"):
            green.append(flat(line[:-1]))
        if closed and t.get("leisure") == "pitch":
            fields.append(flat(line[:-1]))
        if closed and t.get("amenity") == "parking" and t.get("parking") not in ("underground", "multi-storey"):
            parks.append(flat(line[:-1]))
        if t.get("highway") in ("pedestrian", "footway", "path", "cycleway", "steps") and t.get("bridge") != "yes" and t.get("tunnel") != "yes":
            kind = 3 if closed and (t.get("area") == "yes" or t.get("highway") == "pedestrian") else 2 if t.get("highway") == "pedestrian" else int(t.get("highway") == "cycleway")
            if len(line) >= 2:
                paths.append([kind, *flat(line)])
    for node in ELEMENTS:
        if node["type"] == "node" and node.get("tags", {}).get("amenity") == "fountain":
            x, z = NODES[node["id"]]
            if AREA.contains(Point(x, z)) and all(math.hypot(x - xx, z - zz) > r + 2 for xx, zz, r in fountains):
                fountains.append([round(x, 2), round(z, 2), 5 if z > 700 else 1.7])
    # Connect the end of the west footbridge, which is split over multiple OSM ways.
    # Guadalmina foot access from the southern tip of Calle 9A to the sand.
    paths.append([0, *flat(coords(WAYS[614282765]))])
    paths.append([2, -194.11, -140.04, -206.4, -130.4, -218.2, -123.0])
    return dict(green=green, paths=paths, pools=pools, fountains=fountains, parking=parks, pitches=fields)


def measured_widths(links):
    # Road construction setbacks include the shoulders. Narrow the blacktop
    # only after clipping the building footprints, keeping that envelope.
    for road in links:
        if road["id"] == 63225150:  # Calle 16, one way from Calle 4 to Calle 8
            road["width"] = float(WAYS[road["id"]]["tags"]["width"])


def run():
    coast = []
    for way in [85763858, 85763861]:
        for x, z in coords(WAYS[way]):
            if -3670 < x < 1710 and (not coast or x > coast[-1][0] + 0.1):
                coast.append((x, z))
    terrain(coast)
    links = roads()
    data = dict(coast=flat(coast), roads=links, buildings=buildings(road_area(links)), **features())
    measured_widths(links)
    print({k: len(v) for k, v in data.items()})
    print(round(sum(LineString(paths(r["p"])).length for r in links) / 1000, 2), "km of road centrelines")
    (ROOT / "town.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    run()
