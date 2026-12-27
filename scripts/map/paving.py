"""Compile contiguous, batched terrain with raised kerbs at street edges.

Every tile is cut by the same grid so the elevation function and the kerb
walls agree on vertices. The binary record is documented in ground.ts.
"""
from array import array
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import shapely as geo
from shapely.geometry import LineString, Polygon, box

from world import ROOT, paths, polygons, road_area

TILE = 160
DIST = 10
SCALE = 20
LIMITS = (-20, 8, -10, 18)
data = json.loads((ROOT / "town.json").read_text(encoding="utf-8"))
roads = road_area(data["roads"])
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
    add(5, LineString(paths(road["p"])).buffer(road["width"] / 2 + w, quad_segs=3).simplify(0.15))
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
