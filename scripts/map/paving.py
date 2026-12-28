"""Compile contiguous, batched terrain with raised kerbs at street edges.

Every tile is cut by the same grid so the elevation function and the kerb
walls agree on vertices. The binary record is documented in ground.ts.
"""
from array import array
import gzip
import json
import math
from pathlib import Path
import sys

import numpy as np
import shapely as geo
from shapely.geometry import LineString, Polygon, box

from geometry import ROOT, paths, polygons, road_area

TILE = 160
DIST = 10
SCALE = 20
LIMITS = (-20, 8, -10, 18)
data = json.loads((ROOT / "town.json").read_text(encoding="utf-8"))
profile = json.loads(Path("src/roads/tables.json").read_text(encoding="utf-8"))
roads = road_area(data["roads"])
# The new grass-grid bays are flush with the aisle at the chapel. Both
# walkways retain the normal kerb. Keep this frame aligned with parkingSite.ts.
if any(road["id"] == -17 for road in data["roads"]):
    angle = math.atan2(20.46, 34.98)
    dx, dz = math.cos(angle), math.sin(angle)
    apron = Polygon([(-1418.74 + u * dx + v * dz, 863.98 + u * dz - v * dx)
                     for u, v in [(-18, 5.55), (18, 5.55), (18, 21.55), (-18, 21.55)]])
    roads = geo.union(roads, apron)
shapes = []


def add(kind, obj):
    if not obj.is_empty:
        for poly in polygons(geo.make_valid(obj)):
            if poly.area > 0.15:
                shapes.append((kind, geo.set_precision(poly, 0.05)))


# Smaller ID wins. Roads have a dedicated kerb riser.
add(1, roads)
add(2, roads.buffer(0.28, quad_segs=2))
for road in data["roads"]:
    w = [0.7, 1.7, 2.8, 2.2][road["rank"]]
    if road["id"] == 63225150:
        # The edge of the footway on Calle 16 stays 4.7 m from the centre.
        w = 4.7 - road["width"] / 2
    add(5, LineString(paths(road["p"])).buffer(road["width"] / 2 + w, quad_segs=3).simplify(0.15))
# Calle 4 / Calle 8. Follow the broad, rounded return around the small
# tiled transformer in PNOA MA (July 2025). The two straight road buffers
# leave a pointed tip nearly three metres into the swept turn.
if any(road["id"] == 63223304 for road in data["roads"]):
    radius = Polygon([(-1613.6, 1046.9), (-1612.5, 1048.35), (-1611.5, 1047.95),
                      (-1610.45, 1047.8), (-1609.45, 1047.9), (-1608.5, 1048.2),
                      (-1607.65, 1048.7), (-1607, 1049.4), (-1606.6, 1050.25),
                      (-1606.35, 1051.25), (-1605.4, 1051.25), (-1605.4, 1042)])
    # Union at tile scale. Re-unioning the whole road network perturbs
    # the precision grid at distant kerbs.
    add(1, radius)
    add(2, radius.buffer(0.28, quad_segs=2))
    add(5, Polygon([(-1640.3, 1070.05), (-1640.3, 1072.15), (-1617.35, 1055.25),
                    (-1608.85, 1057.2), (-1607.45, 1057.2), (-1607.65, 1048.45),
                    (-1611, 1047.65)]))
for p in data["paths"]:
    xy = paths(p[1:])
    if p[0] == 3:
        add(4, Polygon(xy))
    else:
        add(3 if p[0] == 1 else 4 if p[0] == 2 else 5,
            LineString(xy).buffer([1.1, 1.22, 3.2][p[0]], quad_segs=2).simplify(0.18))
for key, kind in [("parking", 6), ("pitches", 7), ("green", 8)]:
    for p in data[key]:
        if len(p) >= 6:
            add(kind, Polygon(paths(p)).simplify(0.25))
coast = paths(data["coast"])
widths = json.loads(Path("src/world/beach-widths.json").read_text(encoding="utf-8"))
beach_x, beach_z = zip(*widths)


def beach_width(x):
    return float(np.interp(x, beach_x, beach_z))


add(9, Polygon([(x, z - beach_width(x)) for x, z in coast] + [(1700, 3400), (-3700, 3400)]))
# The centre is largely paved between house fronts, the south more residential.
add(10, Polygon([(-750, -1470), (306, -1470), (510, -646), (-840, 170)]))

# Split the very large road polygons before doing local clipping.
def pieces():
    for kind, obj in shapes:
        if obj.area < 8000:
            yield kind, obj
            continue
        x0, z0, x1, z1 = obj.bounds
        for i in range(int(x0 // TILE), int(x1 // TILE) + 1):
            for j in range(int(z0 // TILE), int(z1 // TILE) + 1):
                part = obj.intersection(box(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE))
                if not part.is_empty:
                    yield kind, part


kinds, polys = zip(*pieces())
tree = geo.STRtree(polys)
z1, x1 = np.mgrid[0:TILE:DIST, 0:TILE:DIST]
x1, z1 = x1.ravel(), z1.ravel()


def surfaces(bounds):
    empty = geo.set_precision(bounds, 0.05)
    ids = tree.query(bounds, predicate="intersects")
    for kind in sorted(set(kinds[i] for i in ids)):
        layer = geo.union_all([polys[i] for i in ids if kinds[i] == kind])
        section = layer.intersection(empty)
        if not section.is_empty:
            yield kind, section
            empty = empty.difference(layer)
    yield 0, empty


def table_faces(table):
    """Creases shared with the analytic road height in src/roads/tables.ts."""
    dx, dz = table["dx"], table["dz"]

    def corners(a, b):
        return [(table["x"] + dx * u - dz * v, table["z"] + dz * u + dx * v)
                for u, v in [(-a, -b), (a, -b), (a, b), (-a, b)]]

    top = corners(profile["halfLength"], table["halfWidth"] - profile["taper"])
    foot = corners(profile["halfLength"] + profile["ramp"], table["halfWidth"])
    slopes = [Polygon([foot[i-1], foot[i], top[i], top[i-1]]) for i in range(4)]
    return geo.set_precision(Polygon(foot), 1 / SCALE), geo.set_precision([Polygon(top), *slopes], 1 / SCALE)


tables = [table_faces(t) for t in profile["tables"]]


def garden_grades():
    # Sample both shoulders of the graded garden at the white villa. The
    # pavement keeps its original height, with no break across tile borders.
    a = math.atan2(-5.301, 7.351)
    dx, dz = math.cos(a), math.sin(a)
    for u0, v0, u1, v1 in [(-40.6, -7.9, 3.05, 31.05), (-35.6, -2.9, 0.75, 28.95)]:
        ring = [(-1423.25 + dx * u - dz * v, 973.494 + dz * u + dx * v)
                for u, v in [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]]
        yield geo.set_precision(Polygon(ring), 1 / SCALE)


grades = list(garden_grades())


def cut_tables(tiles, bounds):
    # Only split affected asphalt cells. The kerb pass still uses the uncut
    # road outline so none of the interior creases acquire a vertical wall.
    for foot, facets in tables:
        if not foot.intersects(bounds):
            continue
        touched = geo.intersects(tiles, foot)
        cuts = [geo.difference(tiles[touched], foot)]
        for facet in facets:
            cuts.append(geo.intersection(tiles[touched], facet))
        parts = geo.get_parts(np.concatenate(cuts))
        tiles = np.concatenate((tiles[~touched], parts[geo.area(parts) > 0.00001]))
    return tiles


def tile(x0, z0):
    bounds = box(x0, z0, x0 + TILE, z0 + TILE)
    cells = geo.set_precision(geo.box(x1 + x0, z1 + z0, x1 + x0 + DIST, z1 + z0 + DIST), 0.05)
    coords, faces, lookup = [], [], {}

    def vertex(x, z, kind):
        point = (round((x - x0) * SCALE), round((z - z0) * SCALE), kind)
        i = lookup.get(point)
        if i is None:
            i = len(lookup)
            lookup[point] = i
            coords.extend(point)
        return i

    for kind, layer in surfaces(bounds):
        grid = geo.intersection(cells[geo.intersects(cells, layer)], layer)
        tiles = grid[geo.area(grid) > 0.00001]
        if not len(tiles):
            continue
        if kind == 1:
            tiles = cut_tables(tiles, bounds)
        elif kind < 11:
            for grade in grades:
                if grade.intersects(bounds):
                    split = geo.intersects(tiles, grade.boundary)
                    parts = geo.get_parts(np.concatenate((geo.intersection(tiles[split], grade),
                                                          geo.difference(tiles[split], grade))))
                    tiles = np.concatenate((tiles[~split], parts[geo.area(parts) > 0.00001]))
        triangles = geo.get_parts(geo.constrained_delaunay_triangles(tiles))
        pts = geo.get_coordinates(triangles).reshape(-1, 4, 2)
        for tri in pts:
            (x, z), (x2, z2), (x3, z3), _ = tri
            a, b, c = vertex(x, z, kind), vertex(x2, z2, kind), vertex(x3, z3, kind)
            # Our x-z plane has inverted winding compared with a flat x-y map.
            if (x2 - x) * (z3 - z) > (x3 - x) * (z2 - z):
                b, c = c, b
            faces.extend((a, b, c))
        if kind == 1:
            edges = geo.intersection(cells[geo.intersects(cells, layer.boundary)], layer.boundary)
            for edge in geo.get_parts(edges):
                line = geo.get_coordinates(edge)
                for (x, z), (xx, zz) in zip(line, line[1:]):
                    if abs(xx - x) + abs(zz - z) < 0.02:
                        continue
                    if (x == xx and x in (x0, x0 + TILE)) or (z == zz and z in (z0, z0 + TILE)):
                        continue
                    a, b = vertex(x, z, 11), vertex(xx, zz, 11)
                    c, d = vertex(x, z, 12), vertex(xx, zz, 12)
                    faces.extend((a, b, d, a, d, c))
    assert len(lookup) < 32768 and len(faces) // 3 < 32768
    return [x0, z0, len(lookup), len(faces) // 3, *coords, *faces]


def main():
    result = array("h")
    total = 0
    for i in range(*LIMITS[:2]):
        for j in range(*LIMITS[2:]):
            batch = tile(TILE * i, TILE * j)
            total += batch[3]
            result.extend(batch)
        print(i, total, flush=True)
    if sys.byteorder != "little":
        result.byteswap()
    (ROOT / "surface.bin").write_bytes(gzip.compress(result.tobytes(), compresslevel=9, mtime=0))


if __name__ == "__main__":
    main()
