"""Survey wall planting after terrain, frontage, pool and tree bakes.

From the root with scripts/map/requirements.txt: python scripts/map/wall-gardens.py
20 cm IGN PNOA MA and Catastro INSPIRE CP/BU (CC BY 4.0), with OSM-based
game exclusions (ODbL), see CREDITS.md. No imagery or parcel IDs exported.

[x,z,xx,zz,h,clear,back,kind,tone] in metres. Follow the wall centreline
in order, inward normal (+dz,-dx)/length. h = effective wall height above
street grade (+.135). clear = available inward depth from the centreline.
back bits: 1 upper screen, 2 existing hedge. kind: 0 bank, 1 small crown,
2 climber. tone: 0 deep, 1 olive, 2 fresh, 3 magenta, 4 red, 5 violet.
The forms and colours are interpretations of cover, not botanical IDs.
"""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import subprocess

import numpy as np
import shapely as geo
from shapely.geometry import LineString, Point, Polygon

from baja import DISTRICT, RESERVED, SURVEY, ortho_patch, polygon, read
from geometry import ROOT, paths


def paving():
    # The actual 5 cm road, kerb, path, pavement and parking triangles.
    data = np.frombuffer(gzip.decompress((ROOT/"surface.bin").read_bytes()), dtype="<i2")
    i = 0
    while i < len(data):
        x, z, n, m = map(int, data[i:i+4])
        i += 4
        vertices = data[i:i+3*n].reshape(-1, 3)
        i += 3*n
        faces = data[i:i+3*m].reshape(-1, 3)
        i += 3*m
        if -2000 < x < -300 and 500 < z < 2200:
            kind = vertices[faces[:, 0], 2]
            triangles = vertices[faces[(kind >= 1) & (kind <= 6)], :2]
            yield geo.polygons(triangles / 20 + (x, z))


def exclusions(game, town, survey, yards):
    obstacles = [RESERVED]
    for key in ("buildings", "pools"):
        for row in town[key]:
            shape = Polygon(paths(row[2:] if key == "buildings" else row))
            if DISTRICT.intersects(shape):
                obstacles.append(shape)
        obstacles.extend(polygon(row) for row in survey[key])
    for key in ("drives", "decks", "porches"):
        obstacles.extend(Polygon(p) for p in game[key])
    # Protect the direct approach to same-plot gates as well as the landing.
    lots = geo.STRtree([p for group in yards.values() for p in group])
    gates = geo.STRtree(geo.points(game["gates"]))
    for d in game["entries"]:
        x, z, nx, nz = (d[k] for k in ("x", "z", "nx", "nz"))
        obstacles.append(LineString([(x,z), (x+3*nx, z+3*nz)]).buffer(.65))
        for i in lots.query(Point(x, z), predicate="within"):
            for j in gates.query(lots.geometries[i], predicate="contains"):
                gate = gates.geometries[j]
                if (gate.x-x)*nx + (gate.y-z)*nz > 0:
                    walk = LineString([(x,z), (x+1.5*nx, z+1.5*nz), gate.coords[0]])
                    obstacles.append(walk.buffer(.65))
    obstacles.extend(Point(t["x"], t["z"]).buffer(t["r"], quad_segs=4) for t in game["trees"])
    return geo.STRtree(np.concatenate([obstacles, *paving()]))


def samples(edge, yards, blocked):
    a, b = ([p["x"], p["z"]] for p in (edge["a"], edge["b"]))
    u = np.subtract(b, a)
    length = np.linalg.norm(u)
    u = u / length
    n = np.array([u[1], -u[0]])
    yard = next((p for p in yards[edge["seed"]] if p.contains(Point(a + u*length/2 + n*.6))), None)
    if yard is None:
        return
    # Allow for endpoint rounding and keep the whole planting strip at
    # least 35 cm back from walkable paving, doors, water and driveways.
    run = length - edge["start"] - .44
    cuts = np.linspace(edge["start"], length-.44, int(np.ceil(run/.4))+1)
    line = a + cuts[:, None]*u
    clear = np.zeros(len(cuts)-1)
    for depth in (1., 1.5, 2.1, 2.8):
        strips = geo.polygons(np.stack([line[:-1], line[1:], line[1:]+n*depth, line[:-1]+n*depth], axis=1))
        inside = geo.covers(yard, geo.polygons(np.stack(
            [line[:-1]+n*.15, line[1:]+n*.15, line[1:]+n*depth, line[:-1]+n*depth], axis=1)))
        hit, _ = blocked.query(strips, predicate="dwithin", distance=.40)
        inside[hit] = False
        clear[inside] = depth
    if not clear.any():
        return
    # Two samples along each ~40 cm cell. Include overhanging flowers in
    # the orthophoto *only*. The geometry stays on the garden side.
    image, x, z = ortho_patch(LineString([a,b]).buffer(3))
    offsets = cuts[:-1, None] + np.diff(cuts)[:, None]*np.array([.25,.75])
    xy = a + offsets[:, :, None, None]*u + np.arange(-1.7, 2.8, .2)[:, None]*n
    ix, iz = np.floor((xy - (x,z))*5).astype(int).transpose(3, 0, 1, 2)
    pixels = np.asarray(image)[iz, ix].astype(float)
    return line, clear, pixels


def survey_rows(game):
    survey = read(SURVEY)
    yards = defaultdict(list)
    for row in survey["parcels"]:
        if row.get("clipped"):
            continue
        p = polygon(row)
        c = p.centroid
        # Match frontages.fit_lines, checking geometric containment as well.
        yards[(round(-c.x*20)*191 + round(c.y*20)) % 65521].append(p)
    blocked = exclusions(game, read(ROOT/"town.json"), survey, yards)
    for edge in sorted(game["edges"], key=lambda e: (e["a"]["x"]//500, e["a"]["z"]//500)):
        result = samples(edge, yards, blocked)
        if result is not None:
            yield edge, *result

# Points on the wall near flower colour clusters checked in the IGN tiles.
# Red cars, aprons, tiled wall caps and roof edges can all fool a colour
# threshold. Recheck the local chroma on every bake, including overhangs.
FLOWERS = [
    (-1668.2, 1136.5), (-1548.5, 1508.5), (-1521.8, 2003.6),
    (-1152.1, 938.7), (-1342.9, 1190.3), (-1352.3, 1196.5),
    (-1317.9, 1232.8), (-1400, 1321.7), (-1273.3, 1117.5),
    (-1208.3, 1080), (-1211.9, 1076.9), (-1136, 1081.5),
    (-1061.6, 1117.5), (-1424.4, 1753.3), (-819.3, 852),
    (-805.4, 1244.8), (-738.6, 1199.6), (-736.7, 1198.8),
]


def spans(mask):
    changes = np.diff(np.r_[False, mask, False].astype(int))
    return zip(np.flatnonzero(changes == 1), np.flatnonzero(changes == -1))


def clusters(edge, line, clear, photo, trunks):
    pixels = photo[:, :, 10:]
    r, g, b = pixels.transpose(3, 0, 1, 2)
    leaves = (g-r >= 4) & (g-b >= 2) & (g > 40) & (g < 150)
    near = leaves[:, :, :7].mean((1, 2))
    deep = leaves[:, :, 7:].mean((1, 2))
    width = np.linalg.norm(line[1]-line[0])
    hedge = edge["backing"] & 2
    screen = edge["backing"] & 1
    free = clear > 0

    def emit(i, j, kind, tone):
        free[i:j] = False
        a, b = line[i], line[j]
        return [*np.round(a, 2), *np.round(b, 2), round(edge["h"], 2), float(clear[i:j].min()),
                edge["backing"], kind, tone]

    def shade(i, j):
        color = pixels[i:j][leaves[i:j]]
        r, g, b = np.median(color, axis=0)
        return 0 if g < 74 else 2 if g-r > 13 else 1

    for pt in FLOWERS:
        if np.linalg.norm(line-pt, axis=1).min() > .35:
            continue
        centres = (line[:-1]+line[1:])/2
        for i, j in spans(free & (np.linalg.norm(centres-pt, axis=1) < 1.28)):
            if (j-i)*width < 1.05:
                continue
            flowers = photo[i:j, :, :19].reshape(-1, 3)
            red, green, blue = flowers.T
            pink = (red > 65) & (red < 160) & (red-green > 9) & (blue-green > 1)
            if pink.sum() >= 5:
                red, green, blue = flowers[pink].mean(0)
                yield emit(i, j, 2, 5 if blue > red-5 else 3)

    # Seek a small, deep, textured mass rather than a flat swathe of lawn.
    # Leave existing trunks alone. At most one crown per continuous patch.
    dense = (near > .45) & (deep > .65) & (clear >= 2.1) & free
    n = max(5, round(2.4/width))
    for start, end in spans(dense):
        candidates = []
        for i in range(start, end-n+1):
            j = i+n
            patch = g[i:j].reshape(-1, 13)
            texture = np.abs(np.diff(patch, axis=0)).mean()
            if texture < 6.3 or patch.std() < 9:
                continue
            centre = Point((line[i]+line[j])/2)
            if trunks.query(centre, predicate="dwithin", distance=3.6).size:
                continue
            candidates.append((texture, i))
        if candidates:
            _, i = max(candidates)
            yield emit(i, i+n, 1, shade(i, i+n))
    if hedge:
        return

    # Bridge a single thin spot in the evidence, never a gap in clearance.
    # A narrow strip rising along openwork suits a leafy climber.
    bank = near >= .45
    bank[1:-1] |= bank[:-2] & bank[2:]
    for start, end in spans(bank & free):
        pieces = int(np.ceil((end-start)/int(4.98/width)))
        breaks = np.linspace(start, end, pieces+1).round().astype(int)
        for i, j in zip(breaks, breaks[1:]):
            if (j-i)*width < 1.05 or near[i:j].mean() < .6:
                continue
            patch = g[i:j, :, :7].reshape(-1, 7)
            if np.abs(np.diff(patch, axis=0)).mean() < 3.8:
                continue
            kind = 2 if screen and deep[i:j].mean() < .36 else 0
            yield emit(i, j, kind, shade(i, j))


def bed(row):
    x, z, a, b, _, depth = row[:6]
    normal = np.array([b-z, x-a])/np.hypot(b-z, a-x)
    return Polygon([(x, z), (a, b), [a, b]+depth*normal, [x, z]+depth*normal])


def bake(game):
    trunks = geo.STRtree([Point(t["x"], t["z"]) for t in game["trees"]])
    rows = [row for args in survey_rows(game) for row in clusters(*args, trunks)]
    # Inside corners can claim the same space from two directions. Retain
    # the more distinctive group, then the longer uninterrupted bed.
    rows.sort(key=lambda r: (-r[7], -np.hypot(r[2]-r[0], r[3]-r[1])))
    areas = geo.STRtree([bed(row) for row in rows])
    keep = set()
    for i, area in enumerate(areas.geometries):
        if any(j in keep and area.intersection(areas.geometries[j]).area > .04
               for j in areas.query(area)):
            continue
        keep.add(i)
    return sorted(rows[i] for i in keep)


if __name__ == "__main__":
    game = json.loads(subprocess.check_output(["node", "--experimental-strip-types",
                                               "scripts/map/wall-gardens.ts"]))
    rows = bake(game)
    if not rows:
        raise ValueError("No wall gardens found. Check survey inputs.")
    body = ",\n".join("  " + json.dumps(row) for row in rows)
    Path("src/estates/gardens.json").write_text("[\n"+body+"\n]\n", encoding="utf8", newline="\n")
    print(len(rows), "beds by form", Counter(row[7] for row in rows))
