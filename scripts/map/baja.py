"""Adapt surveyed villa footprints and floor plates for street-level rendering.

Inputs are an unmodified Town export and an ignored DGC INSPIRE clip. Coordinates
are metres east and south, as in world.py. The output keeps no parcel references,
street addresses, owner information, dates or subsurface plans. See CREDITS.md.
"""
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
import argparse
import json
import math

import numpy as np
from PIL import Image, ImageDraw
import shapely as geo
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient

from geometry import ROOT, paths, polygons

SURVEY = Path(".cache/cadastre/guadalmina.json")
ORTHO = Path(".cache/corridor")
BASE = Path(".cache/cadre-baseline")
DISTRICT = Polygon([
    (-1735, 1020), (-1450, 849), (-1300, 762), (-1180, 689), (-923, 678),
    (-623, 1050), (-403, 1202), (-401, 1300), (-1000, 1740), (-1510, 2150),
    (-1687, 2200), (-1780, 1900), (-1770, 1630), (-1640, 1400),
])
# Preserve hand-built sites at the historic centre, chapel, hotel, the
# joined Pueblo row houses, and the bath complex, including their gardens.
RESERVED = geo.union_all([
    box(-1448, 829, -1392, 895), box(-1445, 1767, -1297, 1957),
    box(-1415, 1560, -1254, 1738), box(-536, 1294, -434, 1388),
    box(-1381, 763, -1360, 786),
])


def read(p):
    return json.loads(Path(p).read_text(encoding="utf8"))


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def polygon(row):
    return Polygon(paths(row["p"]), [paths(ring) for ring in row.get("holes", [])])


def ring(p):
    # Clockwise in x/z. Keep the same outward face normal as Buildings.
    return list(orient(p, sign=-1).exterior.coords)[:-1]


def shape(p, tolerance=0.35):
    """Discard tiny cadastral steps and narrow connecting slivers."""
    q = geo.set_precision(Polygon(p.exterior).simplify(tolerance), 0.05)
    if q.geom_type != "Polygon" or q.is_empty:
        return None
    q = q.simplify(tolerance * 0.75)
    if q.area < 12 or len(q.exterior.coords) < 4:
        return None
    return q


def count_storeys(p, units):
    visible = Counter()
    for floors, q in units:
        if q.intersects(p):
            visible[floors] += p.intersection(q).area
    minimum = max(9, 0.022 * p.area)
    return max([n for n, area in visible.items() if area >= minimum], default=1)


@lru_cache(maxsize=3)
def aerial(x, z):
    path = ORTHO / f"{x}_{z}_500_2500.jpg"
    with Image.open(path) as im:
        return im.convert("RGB")


def ortho_patch(p):
    x, z, x2, z2 = p.bounds
    x, z = math.floor(x), math.floor(z)
    w, h = math.ceil(x2) - x, math.ceil(z2) - z
    patch = Image.new("RGB", (5 * w, 5 * h))
    for a in range(-2160, -160, 500):
        for b in range(390, 2390, 500):
            if a < x2 and a + 500 > x and b < z2 and b + 500 > z:
                patch.paste(aerial(a, b), (5 * (a - x), 5 * (b - z)))
    return patch, x, z


def roof_palette(p):
    # Sample the interior away from eaves, foliage, water and shadow. The
    # model stores a palette choice, never a copy of the orthophoto.
    inset = p.buffer(-1, join_style="mitre")
    if inset.is_empty:
        return 0
    photo, x, z = ortho_patch(p)
    mask = Image.new("1", photo.size)
    dr = ImageDraw.Draw(mask)
    for piece in polygons(inset):
        dr.polygon([(round((u-x)*5), round((v-z)*5)) for u, v in ring(piece)], fill=1)
    pixels = np.array(photo)[np.array(mask)].astype(float)
    if len(pixels) < 60:
        return 0
    r, g, b = pixels.T
    clay = (r > 96) & (r > g + 7) & (g > b + 3) & (r > b + 18)
    pale = (r > 163) & (g > 158) & (b > 147) & (np.abs(r - b) < 28)
    if pale.mean() > 0.15 and pale.sum() > 1.4 * clay.sum():
        return 4
    if clay.mean() < 0.18:
        return 0
    warm = np.median(r[clay] - b[clay])
    value = np.median(r[clay])
    return 1 if value < 152 else 2 if warm > 36 else 3


def steps(p, floors, parts):
    """Derive stepped volumes. A setback can leave several disconnected wings."""
    level = [(p, 0, 1)]
    for floor in range(1, floors):
        cover = geo.union_all([q for n, q in parts if n > floor])
        new = []
        for base, start, height in level:
            if start + height != floor:
                new.append((base, start, height))
                continue
            clipped = cover.intersection(base)
            # Ignore steps too shallow to form a usable ledge. Preserve the
            # silhouette of bays, loggias and terraces wider than a metre.
            if clipped.area > base.area * 0.94:
                new.append((base, start, height + 1))
                continue
            new.append((base, start, height))
            joined = clipped.buffer(0.19, join_style="mitre").buffer(-0.19, join_style="mitre")
            for poly in polygons(joined.intersection(base)):
                if poly.area < 11:
                    continue
                wing = shape(poly, 0.41)
                if wing is not None and wing.difference(base).area < max(1.5, wing.area * 0.035):
                    new.append((wing, floor, 1))
        level = new
    return level


def profile(p, floors, parts, palette):
    # Coordinates of upper storeys and exposed terrace rims are relative
    # decimetres from the first corner of the simplified ground footprint.
    x, z = ring(p)[0]

    def offsets(coords):
        return [d for u, v in coords for d in (round((u-x)*10), round((v-z)*10))]

    rows = []
    blocks = steps(p, floors, parts)
    for q, start, count in blocks:
        children = [r for r, lo, _ in blocks if lo == start + count and r.intersects(q)]
        exposed = None
        if children:
            exposed = []
            guard = geo.union_all(children).buffer(0.55, quad_segs=2)
            for a, b in zip(q.exterior.coords, list(q.exterior.coords)[1:]):
                for edge in geo.get_parts(LineString([a, b]).difference(guard)):
                    if edge.length > 0.65:
                        exposed.extend(offsets(edge.coords))
        upstairs = offsets(ring(q)) if start else []
        rows.append([start, count, upstairs, exposed])
    key = f"{round(-x*100)},{round(z*100)}"
    return key, [palette, rows if len(rows) > 1 else []]


def compile_villas(town, cadastre):
    # The driveable road is retained along the mapped centreline. Leave the
    # entire pavement, the pedestrian network and small corner radii clear.
    ways = []
    for r in town["roads"]:
        line = LineString(paths(r["p"]))
        if line.distance(DISTRICT) < 18:
            reach = r["width"]/2 + (2.53 if r["id"] == 63225150 else 1.88)
            ways.append(line.buffer(reach, quad_segs=3))
    for path in town["paths"]:
        if path[0] in (0, 1, 2):
            line = LineString(paths(path[1:]))
            if line.distance(DISTRICT) < 5:
                ways.append(line.buffer(1.05, quad_segs=2))
    for line in read(BASE / "paths.json"):
        ways.append(LineString(paths(line)).buffer(0.91, quad_segs=2))
    clear = geo.union_all(ways)
    geo.prepare(clear)
    parts = defaultdict(list)
    for row in cadastre["parts"]:
        if row["floors"]:
            parts[row["lot"]].append((row["floors"], polygon(row)))
    # Each original shell keeps its slot if replaced so seeded variation
    # outside this district is unaffected by the survey.
    original = town["buildings"]
    footprints = [geo.make_valid(Polygon(paths(r[2:]))) for r in original]
    index = geo.STRtree(footprints)
    replacements, extra, claimed = {}, [], set()
    selected = []
    for row in cadastre["buildings"]:
        if row.get("clipped") or row["use"] != "1_residential":
            continue
        b = polygon(row)
        if not DISTRICT.contains(b.centroid) or b.area < 22 or b.area > 2700 or RESERVED.intersects(b):
            continue
        units = parts[row["lot"]]
        if not units:
            continue
        # A pre-existing large apartment courtyard or complex may span
        # several connected cadastral parts. Keep it as a single model.
        if sum(Polygon(h).area for h in b.interiors) > 54:
            continue
        for piece in polygons(b.difference(clear) if clear.intersects(b) else b):
            if piece.area < max(22, b.area * 0.34):
                continue
            shell = shape(piece, 0.32)
            if shell is None or clear.intersection(shell).area > 1.5:
                continue
            floors = count_storeys(shell, units)
            if floors > 5 or (shell.area < 65 and floors > 2):
                continue
            candidates = []
            for i in index.query(shell, predicate="intersects"):
                area = footprints[i].intersection(shell).area
                if area > 6:
                    candidates.append((area, int(i)))
            selected.append((shell, units, floors, sorted(candidates, reverse=True)))
    # Avoid replacing a large Overture block with a single small wing.
    covered = Counter()
    for _, _, _, matches in selected:
        for area, i in matches:
            covered[i] += area
    styles, counts = {}, Counter()
    # PNOA resolves the garden on the corner of Calle 16 and the two
    # detached outbuildings. The old polygon enclosed all three roofs
    # and much of the intervening lawn.
    corner = Point(-1462.65, 947.8)
    reviewed = {i for i in index.query(corner, predicate="within")
                if original[i][2:4] == [-1477.57, 949.45]}
    for shell, units, floors, matches in sorted(selected, key=lambda e: -e[0].area):
        if any(covered[i] < 0.55 * footprints[i].area and area > 8 and i not in reviewed
               for area, i in matches):
            counts["preserved"] += 1
            continue
        x, z = shell.centroid.coords[0]
        if not matches and not (-1770 < x < -423 and z > 746):
            continue
        key, value = profile(shell, floors, units, roof_palette(shell))
        if key in styles:
            raise ValueError(f"Duplicate shell anchor {key}")
        styles[key] = value
        height = max((lo + count for lo, count, *_ in value[1]), default=floors)
        shape_row = [height, 1 if height >= 3 else 0, *[round(t, 2) for uv in ring(shell) for t in uv]]
        slots = [i for _, i in matches if i not in claimed]
        if slots:
            i = slots[0]
            replacements[i] = shape_row
            counts["changed storeys"] += original[i][0] != height
            counts["replaced"] += 1
        else:
            extra.append(shape_row)
            counts["added"] += 1
        claimed.update(slots)
        counts["stepped"] += bool(value[1])
        counts["roof colour"] += bool(value[0])
    # The fenced padel court immediately south of the Calle 5 courtyards
    # was classified as a bungalow. Its mesh and fence now live in patio/.
    court = [i for i, row in enumerate(original) if row[2:6] == [-1350.06, 939.51, -1334.09, 952.67]]
    if len(court) != 1 or court[0] in replacements:
        raise ValueError("Review the Calle 5 padel court against the new source")
    claimed.add(court[0])
    # A surveyed home can unite several adjacent map polygons. Reuse
    # the vacated indices before appending new footprints so numbering
    # and seeded appearance stay stable in the rest of San Pedro.
    freed = sorted(claimed.difference(replacements))
    if len(freed) > len(extra):
        raise ValueError("Reconcile merged shells before renumbering existing buildings")
    replacements.update(zip(freed, extra))
    town["buildings"] = [replacements.get(i, row) for i, row in enumerate(original)] + extra[len(freed):]
    output = Path("src/villas/levels.json")
    output.write_text(compact(styles) + "\n", encoding="utf8")
    print("Villas", len(styles), counts, "total", len(town["buildings"]))


def chapel_garden(town):
    """Retain the streets and feed both public paths through the new opening."""
    # Ayuntamiento photograph via Europa Press, 27 December 2026. The two
    # aisle ends are projected to the surveyed road axes, not OSM features.
    town["roads"].append(dict(id=-17, name="", rank=0, width=6, one=False, curve=False,
                              p=[-1434.04, 839.33, -1390.06, 865.06]))
    for path in town["paths"]:
        if path[:3] == [0, -1418.74, 863.98]:
            path[1:5] = [-1408.0, 843.0, -1406.89, 841.1, -1408.96, 840.28]
        elif path[:3] == [0, -1410.76, 868.65]:
            path[1:7] = [-1408.0, 843.0, -1406.89, 841.1, -1404.44, 841.65]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shells-only", action="store_true")
    args = parser.parse_args()
    town = read(BASE / "town.json")
    survey = read(SURVEY)
    compile_villas(town, survey)
    if not args.shells_only:
        from frontages import write
        from pools import merge
        write(town, survey)
        town["pools"] = merge(town, town["pools"], survey)
    chapel_garden(town)
    (ROOT / "town.json").write_text(compact(town), encoding="utf8")
