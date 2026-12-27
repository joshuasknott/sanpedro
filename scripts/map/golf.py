"""Rebuild the synchronous golf survey from the game root after world.py and paving.py.

    PYTHONPATH=.cache/python python scripts/map/golf.py

Map geometry © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
(ODbL 1.0). .cache/map.json and .cache/west.json, 26 December 2026. The
processed geographic layer is ODbL. No contributor metadata is exported.
Obra derivada de PNOA Máxima Actualidad (consulta 26-12-2026) CC BY 4.0 scne.es.
IGN orthophoto .cache/guadalmina.jpg, EPSG:25830, 318650,4036500,321950,4039600,
1 m/px. Used as a visual check and to estimate practice-green centres, river
widths and beach-edge details, never rendered or redistributed as imagery.
https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad

Course identification and local rules, for factual reference only:
https://www.guadalminagolf.com/es/campo-sur/
https://www.guadalminagolf.com/es/campo-norte/
https://www.guadalminagolf.com/es/campo-pitch-putt/
https://www.guadalminagolf.com/es/campo-de-practicas/
https://www.guadalminagolf.com/wp-content/uploads/2025/05/VERSION-2.0-LIBRO-DE-COMPETICIONES-RCGG-2025.pdf
https://www.atalaya-golf.com/the-old-course/
"""
import struct
import gzip
import json
import math
import random
import zlib
from pathlib import Path

import numpy as np
import shapely as geo
from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon, box

# Keys include type because an OSM node, way and relation can share an ID.
OSM = {(e["type"], e["id"]): e for file in ("map", "west")
       for e in json.loads(Path(f".cache/{file}.json").read_text(encoding="utf-8"))["elements"]}
NODES = {k: ((e["lon"] + 4.988) * 89610, (36.480 - e["lat"]) * 111100)
         for (t, k), e in OSM.items() if t == "node"}
WAYS = {k: e for (t, k), e in OSM.items() if t == "way"}
TOWN = json.loads(Path("public/data/town.json").read_text(encoding="utf-8"))
AREA = box(-2999.9, -1480, -500, 2679)
ALTITUDE = np.fromfile("public/data/altitude.bin", dtype="<i2").reshape(621, 641)
CELL = 320
OUTPUT = Path("src/golf/survey.ts")
ROUGH, FAIRWAY, TEE, GREEN, APRON, SAND, LIP, GRAVEL, CURRENT, POND = range(10)


def nodes(k):
    return [NODES[n] for n in WAYS[k]["nodes"]]


def line(k):
    return LineString(nodes(k))


def poly(k):
    return geo.make_valid(Polygon(nodes(k)))


def points(path):
    return list(zip(path[::2], path[1::2]))


def parts(shape):
    if shape.is_empty:
        return
    if shape.geom_type == "Polygon":
        if shape.area > .01:
            yield shape
    elif hasattr(shape, "geoms"):
        for piece in shape.geoms:
            yield from parts(piece)


def oval(x, z, rx, rz):
    return scale(Point(x, z).buffer(1, quad_segs=5), rx, rz)


def round_sand(shape):
    # Round the survey's chords, retaining the narrow necks and peninsulas.
    p = np.array(shape.exterior.coords[:-1])
    q = np.roll(p, -1, axis=0)
    step = np.minimum(.2, .68 / np.maximum(.01, np.linalg.norm(q - p, axis=1)))[:, None]
    return Polygon(np.stack([p + step * (q - p), q - step * (q - p)], axis=1)
                   .reshape(-1, 2)).simplify(.115)


def direction(coords):
    x, z = coords[0]
    xx, zz = coords[-1]
    return math.atan2(zz - z, xx - x)


def channel():
    # The OSM way follows the thalweg. A single broad, blue ribbon would
    # lose the exposed shingle, particularly upstream of the tidal pool.
    raw = line(46639872).intersection(AREA)
    if raw.coords[-1][1] < raw.coords[0][1]:
        raw = raw.reverse()
    pts = geo.get_coordinates(geo.line_interpolate_point(raw, np.linspace(0, raw.length, int(raw.length / 5))))
    pts[1:-1] = .24 * pts[2:] + .52 * pts[1:-1] + .24 * pts[:-2]
    tangent = np.gradient(pts, axis=0)
    normal = np.column_stack([tangent[:, 1], -tangent[:, 0]]) / np.linalg.norm(tangent, axis=1)[:, None]
    z = pts[:, 1]
    s = np.arange(len(pts)) * 5
    # Stage widths in metres estimated against the supplied PNOA photograph.
    stations, dry, wet = np.array([
        [-1480, 22, 6], [-1070, 23, 8], [-620, 27, 7], [-430, 18, 4], [-60, 16, 4],
        [70, 13, 3], [280, 19, 4], [490, 18, 3], [625, 24, 3], [760, 35, 5],
        [826, 40, 5], [918, 20, 3], [1010, 17, 3], [1078, 14, 4], [1172, 20, 4],
        [1310, 24, 3], [1450, 16, 4], [1620, 20, 4], [1704, 18, 3], [1770, 13, 3],
        [1820, 11, 3], [1845, 13, 5], [1882, 15, 9], [1920, 21, 12], [2002, 19, 13],
        [2057, 25, 17], [2100, 39, 29], [2124, 35, 27], [2148, 20, 10],
        [2162, 16, 7], [2180, 14, 5], [2202, 10, 4],
    ]).T
    # The last bend sits west of the mapped centre line, behind the gravel bar.
    bend = np.interp(z, [2057, 2124, 2148, 2175, 2202], [0, 2, -1, -12, 0])
    mid = pts + normal * bend[:, None]

    def bank(width, swing):
        r = np.interp(z, stations, width) * .5
        off = swing * (np.sin(s * .041) + .55 * np.sin(s * .094) + .22 * np.sin(s * .32))
        bank_a = mid + normal * (off + r * (1 + .12 * np.sin(s * .17)))[:, None]
        bank_b = mid + normal * (off - r * (1 + .14 * np.sin(.136 * s + 1.3)))[:, None]
        return geo.make_valid(Polygon(np.vstack([bank_a, bank_b[::-1]]))).simplify(.22)

    bed = bank(dry, .6)
    water = bank(wet, 1.15).intersection(bed)
    return bed, water


def features():
    courses = geo.union_all([poly(m["ref"]) for k in (3300481, 3300476)
                             for m in OSM["relation", k]["members"] if m["role"] == "outer"])
    golf = {}
    for k, w in WAYS.items():
        tag = w.get("tags", {}).get("golf")
        if tag and line(k).intersects(AREA):
            golf.setdefault(tag, []).append(k)
    holes = [(k, line(k)) for k in golf["hole"]]
    pins = []
    tees = []
    for k, h in holes:
        end = h.coords[-1]
        if AREA.covers(Point(end)):
            # Sur is split across the autovía. Its first four holes are inland.
            south = (k == 1333162709 or 1333166799 <= k <= 1333166817)
            course = 2 if end[0] < -2300 else (0 if south else 1)
            tags = WAYS[k]["tags"]
            num = int(tags["ref"])
            pins.append([*end, course, num, int(tags["par"]), *h.coords[0], direction(h.coords[:2])])
    keep_clear = geo.STRtree([LineString(points(r["p"])).buffer(r["width"]/2 + 2, quad_segs=3)
                              for r in TOWN["roads"] if min(r["p"][::2]) < -460])
    for k in golf["tee"]:
        p = poly(k)
        if not AREA.contains(p.centroid):
            continue
        nearest = min(holes, key=lambda item: item[1].distance(p.centroid) +
                      .085 * Point(item[1].coords[0]).distance(p.centroid))[1]
        a = direction(nearest.coords[:2])
        axis = np.array([math.sin(a), -math.cos(a)])
        c = np.array(p.centroid.coords[0])
        # Keep the two markers on the actual platform even for narrow tee boxes.
        width = 2.3
        while width >= .8:
            pair = LineString([c - axis * width, c + axis * width])
            if p.covers(pair) and not len(keep_clear.query(pair, predicate="intersects")):
                break
            width -= .15
        if width >= .8:
            tees.append([*c, a, width, int(min(2, nearest.project(p.centroid) // 15))])

    # The short course and practice area have mapped limits and bunkers but
    # no tagged pins. These small greens are estimates, not new full holes.
    short = [(-1846, -79), (-1932, -124), (-1985, -121), (-2046, -205), (-2049, -248),
             (-2071, -265), (-2090, -286), (-2005, -165), (-1899, -101)]
    practice = [(-2019, -331, 12, 10), (-1928, -316, 13, 11), (-1884, -312, 10, 10),
                (-1601, -75, 12, 21), (-1660, -97, 14, 11)]
    greens = [poly(k) for k in golf["green"]] + [oval(x, z, 8.3, 7.2) for x, z in short] + [oval(*v) for v in practice]
    sand = [round_sand(p) for k in golf["bunker"] for p in parts(poly(k))]
    sand += [oval(-1668, -118, 9.5, 3.3), oval(-1859, -315, 11, 4), oval(-1943, -285, 5, 3)]
    ponds = [poly(k) for tag in ("water_hazard", "lateral_water_hazard") for k in golf[tag]]
    bed, water = channel()
    # Exposed stretches only. Keep culverts, residential drains and other
    # town features outside this layer.
    chopo = geo.union_all([line(k) for k in (99790411, 596204958, 1383287579)])
    chopo = chopo.intersection(courses.buffer(1))
    bed = bed.union(chopo.buffer(2.25, quad_segs=2))
    water = water.union(chopo.buffer(1.16, quad_segs=2))
    marked = []
    for k in golf["fairway"] + golf["driving_range"]:
        shape = poly(k)
        hole = min(holes, key=lambda item: item[1].distance(shape.centroid))[1]
        marked.append((shape, direction(hole.coords)))
    marked.append((Polygon([(-1909,-292),(-1771,-306),(-1679,-139),(-1715,-120),(-1895,-246)]), 1.04))

    # Remove structures and the public walking route. Roads and smaller paths
    # are excluded using the actual baked face kinds below.
    # Reserve a single continuous sandy apron around both the surveyed
    # beach track and the desire line, leaving no isolated scraps of grass.
    track = line(614282765).buffer(2.65)
    walk = track.union(LineString([(-1525, 2048), (-1483, 2114)]).buffer(2.6)).convex_hull
    zone = courses.union(bed).union(poly(golf["driving_range"][0])).buffer(3, quad_segs=2)
    geo.prepare(zone)
    footprints = (Polygon(points(p[2:])) for p in TOWN["buildings"] if p[2] < -470)
    built = geo.union_all([p.buffer(.2, quad_segs=1) for p in footprints if zone.intersects(p)])
    area = AREA.difference(walk).difference(built)
    layers = []

    def add(kind, shapes, angle=0):
        nonlocal area
        layer = geo.union_all(shapes)
        for part in parts(layer.intersection(area)):
            layers.append((kind, angle, part))
        area = area.difference(layer)

    add(POND, ponds)
    add(CURRENT, [water])
    add(GRAVEL, [bed])
    add(SAND, sand)
    add(LIP, [p.buffer(.78, quad_segs=2).simplify(.12) for p in sand])
    add(GREEN, greens)
    add(APRON, [p.buffer(1.22, quad_segs=2).simplify(.19) for p in greens])
    add(TEE, [poly(k) for k in golf["tee"]])
    for p, a in marked:
        add(FAIRWAY, [p], a)
    add(ROUGH, [courses])
    # Small, deterministic fans of exposed pebbles at the waterline. Sample
    # from the same wet outline as the renderer, away from public crossings.
    roads = geo.union_all([LineString(points(r["p"])).buffer(r["width"]/2 + 3.2, quad_segs=2)
                           for r in TOWN["roads"] if min(r["p"][::2]) < -1270])
    paths = geo.union_all([LineString(points(p[1:])).buffer(3.0, quad_segs=2)
                           for p in TOWN["paths"] if len(p) >= 5 and min(p[1::2]) < -1250])
    avoid = roads.union(paths).union(walk).union(built.buffer(2))
    geo.prepare(avoid)
    shingle = []
    rng = random.Random(1959)
    for shape in [water, poly(1333162656)]:
        for part in parts(shape):
            if part.area < 800 or part.centroid.x > -1400:
                continue
            edge = part.exterior
            along = 5
            while along < edge.length:
                q = edge.interpolate(along)
                interval = 15 if q.y > 1830 or shape is not water else 46
                if not avoid.intersects(q) and q.x < -1400 and q.y < 2140:
                    shingle.append([q.x, q.y, rng.uniform(.19, .47)])
                along += rng.uniform(.6, 1.4) * interval
    return layers, pins, tees, short, shingle

def ground():
    """Keep all triangle seams. A free-standing n-gon intersects the 8 m DEM."""
    data = np.frombuffer(gzip.open("public/data/surface.bin").read(), dtype="<i2")
    offset = 0
    while offset < len(data):
        x, z, count, n = map(int, data[offset:offset + 4])
        v = offset + 4
        i = v + count * 3
        offset = i + n * 3
        if x > -500 or z > 2250 or x + 160 < -3000:
            continue
        pts = data[v:i].reshape(-1, 3)
        faces = data[i:offset].reshape(-1, 3)
        # Some of the 11th is within the terrain's 70 m beach strip.
        keep = np.isin(pts[faces[:, 0], 2], (0, 8, 9))
        if np.any(keep):
            yield (x // CELL * CELL, z // CELL * CELL), geo.polygons(pts[faces[keep], :2] / 20 + [x, z])


def mesh(layers):
    shapes = [p for _, _, p in layers]
    tree = geo.STRtree(shapes)
    # A second contour for sand faces and shallow water. Otherwise a canal
    # narrower than a 10 m ground triangle has only bank vertices.
    widths = {SAND: .89, POND: 2.0, CURRENT: .94}
    interior = {j: p.buffer(-widths[k], quad_segs=2).simplify(.17).intersection(p)
                for j, (k, _, p) in enumerate(layers) if k in widths}
    cells, support = {}, {}
    for tile, grid in ground():
        triangles, areas = tree.query(grid, predicate="intersects")
        if not len(areas):
            continue
        support.setdefault(tile, []).append(grid)
        items = cells.setdefault(tile, {})
        for j in np.unique(areas):
            shape = shapes[j]
            faces = grid[triangles[areas == j]]
            inner = interior.get(j)
            regions = [shape]
            if inner is not None and not inner.is_empty:
                regions = [shape.difference(inner), inner]
            for region in regions:
                clipped = geo.intersection(faces, region)
                clipped = clipped[geo.area(clipped) > .001]
                if len(clipped):
                    items.setdefault(j, []).extend(clipped)
    return cells, support


def elevation(local, tile, support):
    # Mirror Streets.height + SurfaceIndex at compile time. Four bilinear
    # samples per mesh corner, then barycentric interpolation over the same
    # triangle as the rendered ground. All retained kinds have the turf lift.
    xz = np.array(tile) + local * .01
    grid = np.concatenate(support)
    lookup = geo.STRtree(grid)
    triangles = geo.get_coordinates(grid).reshape(-1, 4, 2)[:, :3]
    x, z = np.moveaxis(triangles, 2, 0)
    u, v = 440 + x/8, 220 + z/8
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    u, v = u-i, v-j
    h = ALTITUDE
    heights = ((h[j, i] * (1-u) + h[j, i+1] * u) * (1-v)
               + (h[j+1, i] * (1-u) + h[j+1, i+1] * u) * v) * .01
    # Rounding to centimetres can put a point just outside a curved path.
    faces = lookup.nearest(geo.points(xz))
    a, b, c = np.moveaxis(triangles[faces], 1, 0)
    u, v, w = heights[faces].T
    weights = np.linalg.solve(np.stack([b-a, c-a], axis=2), (xz-a)[:, :, None])[:, :, 0]
    y = u + (v-u)*weights[:, 0] + (w-u)*weights[:, 1] + .135
    # Two-millimetre units, biased for the tideline.
    packed = np.rint((y + 8) * 500).astype(np.int32)
    assert np.all((0 <= packed) & (packed < 65536))
    return packed


def encode(layers, tile, entries, sand, support):
    verts, indices = {}, []
    for j, regions in sorted(entries.items()):
        kind, angle, shape = layers[j]
        tris = geo.get_parts(geo.constrained_delaunay_triangles(regions))
        if not len(tris):
            continue
        points = geo.get_coordinates(tris).reshape(-1, 4, 2)[:, :3, :]
        # Integer centimetres relative to this cell. Snap common boundaries
        # only once so a hole in the ground never opens between materials.
        coords = np.round((points - np.array(tile)) * 100).astype(np.int32)
        d = coords[:, 1] - coords[:, 0]
        e = coords[:, 2] - coords[:, 0]
        signed = d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0]
        coords[signed > 0] = coords[signed > 0][:, ::-1]
        coords = coords[signed != 0].reshape((-1, 2))
        # A nearest-edge value creates a rolled lip outside sand and shallow
        # shelves in water without sampling distance fields in the renderer.
        yaw = round((angle % math.pi) * 255 / math.pi)
        tone = np.zeros(len(coords), dtype=np.uint8)
        if kind in (SAND, LIP, GREEN, CURRENT, POND, GRAVEL):
            dist = geo.distance(geo.points(coords / 100 + tile), shape.boundary)
            if kind == LIP:
                nearby = sand.query(shape, predicate="dwithin", distance=1.0)
                rim = geo.union_all(sand.geometries[nearby])
                dist = geo.distance(geo.points(coords / 100 + tile), rim)
            span = {SAND: .89, LIP: .78, GREEN: 1.7, CURRENT: .98, POND: 2.1, GRAVEL: 2.6}[kind]
            tone = np.round(255 * np.clip(dist / span, 0, 1)).astype(np.uint8)
        for (u, v), t in zip(coords.tolist(), tone.tolist()):
            k = (u, v, kind, yaw, t)
            indices.append(verts.setdefault(k, len(verts)))
    if not verts:
        return 0, 0, b""
    assert len(verts) < 65536
    data = np.array(list(verts), dtype=np.int32)
    # Separate byte planes before deflate. Each index is the distance behind
    # the next unseen vertex (0 introduces that vertex). Small backward
    # references and deltas repeat well. Decoded once at scene setup.
    def planes(values):
        words = values.astype("<u2").reshape(-1)
        return words.view("u1").reshape(-1, 2).T.tobytes()

    height = elevation(data[:, :2], tile, support)
    xyz = np.column_stack([data[:, :2], height])
    positions = np.diff(xyz, axis=0, prepend=[[0, 0, 0]]).T
    ids = np.array(indices, dtype=np.int32)
    gaps = np.maximum.accumulate(ids, axis=0)
    gaps[1:] = gaps[:-1] + 1
    gaps[0] = 0
    payload = planes(positions) + data[:, 2:].T.astype("u1").tobytes() + planes(gaps - ids)
    return len(verts), len(indices) // 3, zlib.compress(payload, 6)


def run():
    layers, pins, tees, short, shingle = features()
    print("Zones", len(layers), "pins", len(pins), "tees", len(tees), flush=True)
    assert sorted(v[3] for v in pins if v[2] == 0) == list(range(1, 19))
    assert sorted(v[3] for v in pins if v[2] == 1) == list(range(1, 19))
    cells, support = mesh(layers)
    print("Batches", len(cells), flush=True)
    count = nverts = 0
    lines = ["// Generated by scripts/map/golf.py. Geometry © OpenStreetMap contributors (ODbL 1.0).",
             "// PNOA Máxima Actualidad, CC BY 4.0 scne.es. Sources and attribution in the compiler."]
    frames = bytearray()
    sand = geo.STRtree([p for k, _, p in layers if k == SAND])
    for tile, entries in sorted(cells.items()):
        n, tris, payload = encode(layers, tile, entries, sand, support[tile])
        if n:
            frames.extend(struct.pack("<hhHI", tile[0], tile[1], n, len(payload)))
            frames.extend(payload)
        count += tris
        nverts += n
    Path("public/data/fairways.bin").write_bytes(frames)
    for name, data in [("pins", pins), ("tees", tees), ("practicePins", short), ("shingle", shingle)]:
        lines.append(f"export const {name}: number[][] = [")
        for v in data:
            lines.append("  " + json.dumps([round(float(x), 3) for x in v]) + ",")
        lines.append("]")
    temp = OUTPUT.with_suffix(".tmp")
    temp.write_text("\n".join(lines) + "\n", encoding="utf-8")
    temp.replace(OUTPUT)
    print("Triangles", count, "vertices", nverts, "bytes", OUTPUT.stat().st_size)


if __name__ == "__main__":
    run()
