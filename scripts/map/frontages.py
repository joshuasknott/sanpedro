"""Fit Guadalmina street elevations to the cadastral parcel fabric.

Keep kerbs, foot routes and landmark forecourts free. The survey fixes the
divisions along the street. Aerial observations and mapped driveways guide
the gates. A missing observation is never evidence for a separate dwelling.
"""
import argparse
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as geo
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

from baja import BASE, DISTRICT, compact, ortho_patch, polygon, read, ring
from geometry import paths, polygons
from pools import game_features, obstacles
from returns import fill_returns

# Ground observations are fixed to the map, never to temporary WFS row numbers.
OPEN = geo.points([(-1263.67, 1168.31), (-1335.22, 1157.43), (-1337.15, 1036.52),
                   (-1161.48, 1167.91), (-1114.85, 1062.31)])


# Reviewed kerb marks from entrances.json. On Calle 14 a second, smaller
# mouth adjoins the main drive. The 7C frontage is only 5.79 m long.
CALLE_14_MAIN = (-1470, 994)
CALLE_14_SIDE = (-1473.5, 987.5)
CALLE_7C = (-1227, 966.5)


def lines(g):
    if g.is_empty:
        return
    if g.geom_type == "LineString":
        yield g
    else:
        for part in getattr(g, "geoms", []):
            yield from lines(part)


def compounds(town, survey, game):
    # Match paving.py, allowing room for the actual thickness of a pier.
    # Include the lane at the first junction of Calle 16 even though
    # the mapped way has no name.
    road_lines, edges, protect = [], [], []
    for r in town["roads"]:
        path = LineString(paths(r["p"]))
        if path.distance(DISTRICT) > 45:
            continue
        edge = 4.7 if r["id"] == 63225150 else r["width"]/2 + [.7, 1.7, 2.8, 2.2][r["rank"]]
        protect.append(path.buffer(edge + .46, quad_segs=6))
        if (r["name"].startswith("Calle ") and r["name"][6:7].isdigit()) or r["id"] in (625812447, 63225148):
            road_lines.append(path)
            edges.append((edge, r["name"] or "Calle 4"))
    roads = geo.STRtree(road_lines)

    # The same masks are used for pool fitting. The old, inferred gate
    # positions are deliberately omitted while rebuilding these lines.
    raw = dict(game, fronts=[])
    nearby = DISTRICT.buffer(26)
    geo.prepare(nearby)
    # An OSM grass polygon often traces an entire private garden. It
    # rules out a pool, but it needn't punch a hole through a perimeter.
    reference = dict(town, green=[])
    exclusion = [p for p in obstacles(reference, town, survey, raw) if nearby.intersects(p)]
    for s in read(BASE/"paths.json"):
        line = LineString(paths(s))
        if nearby.intersects(line):
            # Retract the frontage to the back of the walking line.
            # Cutting just the wall would erase long runs on narrow streets.
            protect.append(line.buffer(.99, quad_segs=4))
    for row in survey["pools"]:
        p = polygon(row)
        if nearby.intersects(p):
            # The pool behind the Calle 7C wall comes within 89 cm of it.
            # Keep the wall continuous here and fit the coping to the space
            # that's left, as in the July 2025 orthophoto.
            gap = .62 if p.contains(Point(-1268.33, 838.35)) else 1.1
            exclusion.append(p.buffer(gap, quad_segs=3))
    for p in town["pools"]:
        pool = Polygon(paths(p))
        if nearby.intersects(pool):
            exclusion.append(pool.buffer(.75, quad_segs=3))
    hard = geo.STRtree(exclusion)
    streets = geo.union_all(protect)
    homes = defaultdict(list)
    for b in survey["buildings"]:
        if b["use"] == "1_residential":
            homes[b["lot"]].append(b)

    # Vacant land visible in PNOA. Retain its low fencing and open
    # aspect rather than treating the orchard as a building vacancy.
    for lot in survey["parcels"]:
        p = polygon(lot)
        if lot.get("clipped") or not 225 < p.area < 36000 or not DISTRICT.contains(p.centroid):
            continue
        if p.distance(road_lines[roads.nearest(p)]) > 12:
            continue
        houses = homes[lot["lot"]]
        if not houses and not geo.contains(p, OPEN).any():
            continue
        # Do not include an entire golf course or a public right of way
        # when clipping the outlines of larger apartment complexes.
        garden = p.difference(streets)
        clips = hard.query(p.buffer(3))
        avoid = geo.union_all(hard.geometries.take(clips))
        geo.prepare(avoid)
        runs = []
        for piece in polygons(garden):
            if piece.area < 65:
                continue
            for name, ln in frontage(piece, roads, edges):
                free = ln.difference(avoid.buffer(.15))
                for path in lines(free):
                    if path.length >= 2.4 and path.is_simple:
                        runs.append((name, path))
        if runs:
            yield lot["lot"], p, runs, houses, garden, avoid


def frontage(parcel, roads, edges):
    """Test the normal at two-metre intervals, including curved junctions."""
    outline = ring(parcel.simplify(.16))
    samples = []
    for a, b in zip(outline, outline[1:]+outline[:1]):
        x, z = a
        dx, dz = b[0]-x, b[1]-z
        reach = math.hypot(dx, dz)
        n = math.ceil(reach/2)
        for i in range(n):
            mid = Point(x + dx*(i+.5)/n, z + dz*(i+.5)/n)
            label, score = None, 9
            for j in roads.query(mid, predicate="dwithin", distance=12):
                edge, name = edges[j]
                r = roads.geometries[j]
                pt = r.interpolate(r.project(mid))
                d = pt.distance(mid)
                if not d or d > edge+4.25:
                    continue
                dot = ((pt.y-mid.y)*dx - (pt.x-mid.x)*dz)/(d*reach)
                if dot > .62 and d-edge-dot < score:
                    label, score = name, d-edge-dot
            samples.append(((x + dx*i/n, z + dz*i/n), label))
    # Deliberately keep the true corners at changes of street name.
    cut = next((i for i, (_, v) in enumerate(samples) if v != samples[i-1][1]), 0)
    samples = samples[cut:] + samples[:cut]
    start = 0
    for i in range(1, len(samples)+1):
        label = samples[i-1][1]
        if i < len(samples) and label == samples[i][1]:
            continue
        if label:
            pts = [q for q, _ in samples[start:i]] + [samples[i % len(samples)][0]]
            # At the bend on Calle 5 the road turns away before the surveyed
            # arch. Follow the parcel edge to its far jamb and wall return.
            if label == "Calle 5" and Point(pts[-1]).distance(Point(-851.09, 1373.52)) < .1:
                end = (-858.03, 1378.46)
                if parcel.boundary.buffer(.04).covers(LineString([pts[-1], end])):
                    pts.append(end)
            yield label, LineString(pts).simplify(.08)
        start = i


def observations():
    # Use only anonymous measured points. The extra columns in the
    # survey notes never reach the released game.
    return [(Point(x, z), dx, dz, w)
            for x, z, dx, dz, w in read(Path(__file__).with_name("entrances.json"))]


def cover(p):
    # A dark canopy backing the wall is different from a terracotta
    # apron or a pale roof. Quantise the cover per plot, not per panel.
    image, x, z = ortho_patch(p)
    rgb = np.asarray(image, dtype=np.int16)
    r, g, b = rgb.transpose(2, 0, 1)
    shade = (g > r-3) & (g > b+3) & (g < 122)
    pavement = (r > 116) & (g > 109) & (b > 86) & (r > g-6) & (r-b < 66)
    def sample(pt, d, plane):
        u, v = round(5*(pt.x-x)), round(5*(pt.y-z))
        a = plane[max(0, v-d):v+d, max(0, u-d):u+d]
        return a.mean() if a.size else 0.
    return sample, shade, pavement


def normal(line, s):
    a, b = line.interpolate(max(s-.75, 0)), line.interpolate(min(s+.75, line.length))
    length = a.distance(b) or 1
    return (b.y-a.y)/length, (a.x-b.x)/length


def move(pt, dx, dz, d):
    return Point(pt.x + dx*d, pt.y + dz*d)

def entrances(line, hints, garden, avoid, paving, houses, mapped):
    """Prefer a reviewed opening. Otherwise try contiguous pale paving."""
    values = []
    for i, (pt, u, v, w) in enumerate(hints):
        station = line.project(pt)
        at = line.interpolate(station)
        if at.distance(pt) > 5.55:
            continue
        x, z = normal(line, station)
        if u*x+v*z > .66 and garden.distance(move(pt, u, v, 4)) < .75:
            values.append((station, w, 200 - 4*pt.distance(at), i))
    if not houses:
        return []
    for gate in mapped:
        if line.distance(gate) < 3:
            values.append((line.project(gate), 4, 22, -1))
    # Reject lawns, canopies and terraces isolated behind another building.
    if line.length >= 9:
        for d in np.arange(4.2, line.length-3.7, 1.8):
            pt = line.interpolate(d)
            dx, dz = normal(line, d)
            sample, _, pale = paving
            prob = [sample(move(pt, dx, dz, k), 6, pale) for k in [1.8, 4.0, 6.6]]
            score = 42*min(prob[0], prob[1]) + 8*prob[2] + 4*max(prob)
            values.append((d, 3.9, score, -2))

    def fit(t, width, score, identity, compact=False):
        # The car leaves stay back from the property line, with room for
        # full-height gateposts, splayed cheeks and the footway outside.
        half = 2.39 if compact else max(2.96, min(3.64, width*.5+1.15))
        margin = .6
        if compact and hints[identity][0].coords[0] == CALLE_7C:
            half, margin = 2.34, .45
        if line.length < 2*(half + margin):
            return
        s = min(max(half+margin, t), line.length-half-margin)
        a, b = line.interpolate(s-half), line.interpolate(s+half)
        chord = LineString([a, b])
        pt = chord.centroid
        if chord.length < (4.59 if compact else 5.78) or pt.distance(line.interpolate(s)) > .17:
            return
        dx, dz = (b.y-a.y)/chord.length, (a.x-b.x)/chord.length
        corners = [move(a, dx, dz, .25), move(b, dx, dz, .25)]
        for depth in ((3.1, 2.3, 1.55) if compact else (15, 12, 9, 7, 5.5, 4.3, 3.7)):
            tail = move(pt, dx, dz, depth)
            strip = Polygon(corners + [
                (tail.x - dz*1.78, tail.y + dx*1.78),
                (tail.x + dz*1.78, tail.y - dx*1.78),
            ])
            if not garden.covers(strip) or avoid.intersects(strip):
                continue
            # Secondary leaves and overhanging lamp housings occupy the
            # inside corners of the entry, even on a very short drive.
            apron = LineString([move(pt, dx, dz, .15), move(pt, dx, dz, 1 if compact else 2.23)])
            if avoid.intersects(apron.buffer(2.02 if compact else 2.57, cap_style="flat")):
                continue
            return score + depth*.12 - abs(s-t)*2, identity, s, half, depth, width
    results = []
    for t, w, merit, i in sorted(values, key=lambda item: -item[2]):
        if merit < 11:
            break
        if i < 0 and results:
            break
        # Keep these two short aprons on their measured axes. Never shift a
        # blocked one along the wall in search of a more convenient opening.
        if i >= 0 and hints[i][0].coords[0] in (CALLE_14_SIDE, CALLE_7C):
            result = fit(t, min(w, 3.2), merit-2, i, True)
            if result:
                results.append(result)
            continue
        for offset in ([0, -.85, .85, -1.55, 1.55, -2.3, 2.3] if i >= 0 else [0]):
            result = fit(t+offset, w, merit-6*abs(offset), i)
            if not result and i >= 0:
                result = fit(t+offset, min(w, 3.2), merit-6*abs(offset)-2, i, True)
            if result:
                results.append(result)
                break
    return results


def gate_row(line, gate, left, right):
    _, _, pos, h, d, width = gate
    before, after = substring(line, left, pos-h), substring(line, pos+h, right)
    pts = list(before.coords) + list(after.coords)
    return len(before.coords)-1, d, LineString(pts), round(width*10)


def typeset(coords):
    return [round(q, 2) for p in coords for q in p]


def corner_return(runs):
    # The forecourt between Calles 4 and 5 faces the roundabout. The
    # parcel corner splits the opening across two differently named runs.
    tip = Point(-1419.5, 900.76)
    a = next((i for i, (name, s) in enumerate(runs)
              if name == "Calle 5" and tip.distance(Point(s.coords[-1])) < .4), None)
    b = next((i for i, (name, s) in enumerate(runs)
              if name == "Calle 4" and tip.distance(Point(s.coords[0])) < .4), None)
    if a is None or b is None:
        return
    left = substring(runs[a][1], 0, -4.55)
    right = substring(runs[b][1], 4.3, runs[b][1].length)
    runs[a] = (runs[a][0], LineString([*left.coords, right.coords[0]]))
    runs[b] = (runs[b][0], right)


def overlaps_crossing(point, width, raised):
    """Pale surfacing behind a hedge is not evidence of a dropped kerb."""
    reach = raised["halfLength"] + raised["ramp"] + width / 2
    for table in raised["tables"]:
        x, z = point.x - table["x"], point.y - table["z"]
        along = abs(x*table["dx"] + z*table["dz"])
        across = abs(x*table["dz"] - z*table["dx"])
        if along < reach and across < table["halfWidth"] + 5:
            return True
    return False


def fit_lines(town, survey, game):
    hints = observations()
    marks = [pt.coords[0] for pt, *_ in hints]

    def paired(a, b):
        return a[1] >= 0 and b[1] >= 0 and {marks[a[1]], marks[b[1]]} == {CALLE_14_MAIN, CALLE_14_SIDE}

    raised = read("src/roads/tables.json")
    counts = Counter()
    used, dividers = set(), []
    out = []
    driveways = [LineString(paths(p[1:])) for p in town["paths"] if p[0] == 0]
    for lot, p, runs, homes, garden, avoid in compounds(town, survey, game):
        corner_return(runs)
        geo.prepare(garden)
        mapped = [Point(end) for path in driveways if path.distance(p) < 3
                  for end in (path.coords[0], path.coords[-1])]
        paving = cover(p)
        test, shadow, _ = paving
        choices, ids = [], defaultdict(list)
        for i, (_, path) in enumerate(runs):
            for gate in entrances(path, hints, garden, avoid, paving, homes, mapped):
                choices.append((gate, i))
        accepted = []
        for gate, i in sorted(choices, reverse=True):
            _, hint, s, *_ = gate
            if (hint < 0 and accepted) or (hint >= 0 and hint in used):
                continue
            pt = runs[i][1].interpolate(s)
            # Keep inferred paving and both compact additions off raised tables.
            protect = hint == -2 or (hint >= 0 and marks[hint] in (CALLE_14_SIDE, CALLE_7C))
            if protect and overlaps_crossing(pt, gate[-1], raised):
                counts["protected crossings"] += 1
                continue
            # Only the reviewed pair on the same run may sit closer than
            # 8.9 m. Reserve at least 1.1 m of wall between the two splays.
            if any(pt.distance(other) < 8.9 and not (
                i == run and paired(gate, prior) and abs(s-prior[2]) >= gate[3]+prior[3]+1.1
            ) for other, run, prior in accepted):
                continue
            accepted.append((pt, i, gate))
            counts["measured" if hint >= 0 else "mapped" if hint == -1 else "paving"] += 1
            ids[i].append(gate)
            if hint >= 0:
                used.add(hint)
        counts["lots"] += 1
        counts["without entrance"] += int(not accepted and bool(homes))
        seed = (round(-p.centroid.x*20) * 191 + round(p.centroid.y*20)) % 65521
        year = max((b.get("year") or 0 for b in homes), default=0)
        era = 0 if not homes else 3 if year >= 2014 else 2 if year >= 1993 else 1
        for i, (name, path) in enumerate(runs):
            gates = sorted(ids[i], key=lambda a: a[2])
            intervals = []
            if not gates:
                intervals.append((-1, 0, path, 0))
            else:
                cut = 0
                for j, current in enumerate(gates):
                    end = path.length
                    if j+1 < len(gates):
                        following = gates[j+1]
                        end = (following[2]+current[2])/2
                        if paired(current, following):
                            # Split the intervening wall, clear of the wider mouth.
                            end += (current[3]-following[3])/2
                    intervals.append(gate_row(path, current, cut, end))
                    cut = end
            for gate, depth, line, width in intervals:
                greens = []
                for s in np.arange(1, line.length, 2):
                    x, z = normal(line, s)
                    greens.append(test(move(line.interpolate(s), x, z, 1.7), 8, shadow))
                density = int(np.clip(np.mean(greens)*10+.5, 0, 10))
                out.append((name, [gate, depth, *typeset(line.coords)], [seed, era, density, width]))
                counts["lines"] += 1
                counts["metres"] += line.length
        # The two lots on opposite sides of a division share one line.
        dividers.append((lot, p, garden, avoid, seed, era))
    # Round the full survey once. Truncating every run loses about 180 m.
    counts["metres"] += fill_returns(out, dividers)
    counts["lines"] = len(out)
    counts["metres"] = round(counts["metres"])
    print("Frontages", counts, "of", len(hints), "reviewed entrances")
    print("Unfitted", [list(pt.coords[0]) for i,(pt,*_) in enumerate(hints) if i not in used])
    return out, dividers


def old_stretches(out):
    # The earlier map also includes sites that are outside the cadastral
    # cut. Keep those intact, including the interruption for Pueblo.
    current = [LineString(paths(row[2:])) for _, row, _ in out]
    index = geo.STRtree(current)
    previous = (BASE/"fronts.ts").read_text(encoding="utf8")
    for line in previous.splitlines():
        line = line.strip()
        if line.startswith("// "):
            label = line[3:]
        if not line.startswith("["):
            continue
        row = json.loads(line.rstrip(","))
        ln = LineString(paths(row[2:]))
        candidates = index.query(ln, predicate="dwithin", distance=4.65)
        if not len(candidates):
            yield label, row
            continue
        mask = geo.union_all(index.geometries.take(candidates)).buffer(4.75)
        for piece in lines(ln.difference(mask)):
            if piece.length < 4:
                continue
            # Preserve the original splay if both hinges survived the cut.
            i = row[0]
            if i >= 0:
                a, b = list(ln.coords)[i:i+2]
                for j, v in enumerate(piece.coords):
                    if v == a and j+1 < len(piece.coords) and piece.coords[j+1] == b:
                        yield label, [j, row[1], *typeset(piece.coords)]
                        break
                else:
                    yield label, [-1, 0, *typeset(piece.coords)]
            else:
                yield label, [-1, 0, *typeset(piece.coords)]


def garden_divisions(lots, front, kept):
    """A neighbour pair shares one wall. Never double up opposing faces."""
    surfaces = [row for _, row, _ in front] + [row for _, row in kept]
    bars = []
    for gate, depth, *p in surfaces:
        ln = LineString(paths(p))
        bars.append(ln.buffer(.12))
        if gate >= 0:
            xy, uv = list(ln.coords)[gate:gate+2]
            chord = LineString([xy, uv])
            u, v = normal(chord, chord.length/2)
            bars.append(LineString([chord.centroid, move(chord.centroid, u, v, depth)]).buffer(2.52))
    # At the Playa blocks the parcel boundary runs through a shared
    # lawn. The visible separation is the low terracotta edge to the bays.
    bars.append(LineString([(-1188.38, 1675.76), (-1222.43, 1709.15),
                            (-1225, 1710.85), (-1228.16, 1711.45)]).buffer(.75))
    blocks = geo.STRtree(bars)
    neighbours = geo.STRtree([p for _,p,*_ in lots])
    # Two shorter plots meet the long garden edge of the 4A courtyard.
    # Their intermediate break is a few millimetres off the long edge and
    # one has no qualifying house. PNOA shows the line continuing through.
    court = LineString([(-1233.317, 826.559), (-1264.488, 857.961)])

    def common_edges(i, p):
        missing = None
        if p.boundary.dwithin(court, .02) and p.boundary.buffer(.02).covers(court):
            # Offset 5 mm into the yard so clipping a coincident edge
            # against the rounded street setback retains the full line.
            missing = geo.offset_curve(court, .005)
        for j in sorted(neighbours.query(p, predicate="intersects")):
            if i == j:
                continue
            _, other, _, _, _, kind = lots[j]
            shared = geo.line_merge(p.boundary.intersection(other.boundary))
            if missing is not None and shared.length > 0:
                missing = missing.difference(shared.buffer(.02))
            if j < i:
                yield shared, kind
        if missing is not None:
            yield missing, 1

    metres = 0
    for i, (lot, p, yard, avoid, seed, era) in enumerate(lots):
        for shared, kind in common_edges(i, p):
            if shared.length < 4:
                continue
            impediments = blocks.query(shared, predicate="intersects")
            protected = geo.union_all(blocks.geometries.take(impediments))
            free = shared.intersection(yard).difference(avoid).difference(protected)
            for line in lines(geo.line_merge(free)):
                if line.length < 3.5 or not line.is_simple:
                    continue
                # A long diagonal across a garden also needs to load at
                # either end when walking up to it from the opposite street.
                n = math.ceil(line.length/48)
                for t in range(n):
                    part = substring(line, t/n, (t+1)/n, normalized=True)
                    coords = part.simplify(.18).coords
                    metres += part.length
                    yield "Garden boundaries", [-1, 0, *typeset(coords)], [seed, -1 if era and kind else 0, 0, 0]
    print(f"Shared garden boundaries {metres:.0f} m")


HEADER = """// Street fronts in local metres. Geometry from © OpenStreetMap contributors
// (ODbL), Dirección General del Catastro INSPIRE CP/BU and IGN PNOA MA.
// Adapted to the pavement, pedestrian and landmark clearances. See CREDITS.md.
// [gate edge (-1 for a blank return), safe drive length, ...east/south pairs].
// Traversing a line, the normal (-dz, dx) faces the street.
export const fronts: number[][] = ["""


def write(town, survey, preview=False, *, preview_dir=None):
    out, dividers = fit_lines(town, survey, game_features(town))
    out.sort(key=lambda row: (row[0], row[1][2], row[1][3]))
    kept = list(old_stretches(out))
    out.extend(garden_divisions(dividers, out, kept))
    text = [HEADER]
    label = ""
    for name, row in kept+[(n, r) for n, r, _ in out]:
        if name != label:
            text.append("  // " + name)
            label = name
        text.append("  " + compact(row) + ",")
    text.extend(["]", "", "// Final surveyed rows: plot palette key, era (-1 divider, 0 open land),",
                 "// foliage cover in tenths, estimated vehicle opening in decimetres.",
                 "export const profiles: number[][] = ["])
    text.extend("  " + compact(row) + "," for _, _, row in out)
    text.extend(["]", "", "// Open land, including the small cultivated corner along Calle 16.",
                 "export const openGround: number[][] = ["])
    for lot in survey["parcels"]:
        if geo.contains(polygon(lot), OPEN).any():
            text.append("  " + compact(typeset(ring(polygon(lot).simplify(.18)))) + ",")
    text.extend(["]", ""])
    where = Path(".cache/newfronts.ts" if preview else "src/estates/fronts.ts")
    if preview_dir is not None:
        preview_dir.mkdir(parents=True, exist_ok=True)
        where = preview_dir / "fronts.ts"
    where.write_text("\n".join(text), encoding="utf8")
    print(f"Retained {len(kept)} previous stretches, fitted {len(out)}")
    if preview and preview_dir is None:
        Path(".cache/newfronts.json").write_text(compact(out), encoding="utf8")


if __name__ == "__main__":
    # Preview the same stage as baja.py, before adding the chapel aisle
    # and replacing the original pools. The villa shells must already exist.
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview-dir", type=Path, help="write just fronts.ts to this directory")
    args = parser.parse_args()
    town = read(BASE / "town.json")
    town["buildings"] = read("public/data/town.json")["buildings"]
    write(town, read(".cache/cadastre/guadalmina.json"), True, preview_dir=args.preview_dir)
