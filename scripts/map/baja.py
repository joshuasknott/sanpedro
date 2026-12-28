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
from shapely.ops import split

from geometry import ROOT, paths, polygons

SURVEY = Path(".cache/cadastre/guadalmina.json")
ORTHO = Path(".cache/corridor")
BASE = Path(".cache/cadre-baseline")
# The old Calle 14 roof spans the entire garden, including the lap pool.
CALLE_14 = (-1182.2, 1345.78)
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


def profile(blocks, palette):
    # Keep the same 5 cm grid as shape(). Rounding a shared wall twice on
    # a coarser grid leaves a sliver of the roof between flush storeys.
    x, z = ring(blocks[0][0])[0]

    def offsets(coords):
        return [d for u, v in coords for d in (round((u-x)*20), round((v-z)*20))]

    rows = []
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


# The game accepts one exterior ring per mesh. These inferred seams cross
# the patios and avoid the surveyed upper levels. Both wings share a lot.
# Key by the old map corner to keep its slot and every unrelated model stable.
COURTYARDS = {
    (-877.01, 1421.89): [(-825.8, 1434), (-826.6, 1455.5), (-838.5, 1468.5), (-840, 1487)],  # Calle 5
    (-1268.58, 819.75): [(-1262, 833), (-1230, 800)],  # Calle 4A
    (-1151.69, 1410.61): [(-1170, 1419.5), (-1120, 1422.5)],  # Calle 8
    (-883.51, 1205.07): [(-899, 1153), (-875, 1187.4)],  # Calle 7
}


def courtyard_wings(building, units, clear, seam):
    # Leave a rounding margin around the openings on the 5 cm ground grid.
    voids = geo.union_all([Polygon(h) for h in building.interiors])
    plan = Polygon(building.exterior).difference(voids.buffer(.05, join_style="mitre"))
    upper = geo.union_all([p for n, p in units if n == 2]).intersection(building)
    cut = LineString(seam)
    pieces = sorted(polygons(split(plan, cut)), key=lambda p: -p.area)
    if (len(pieces) != 2 or upper.is_empty or cut.intersects(upper)
            or count_storeys(building, units) != 2):
        raise ValueError("Review the courtyard cuts and floor plates against the survey")

    wings = []
    for piece in pieces:
        base = piece.difference(clear)
        if base.geom_type != "Polygon" or base.interiors:
            raise ValueError("The road clearance or a courtyard divided a wing")
        shell = shape(base, .12)
        if shell is None or shell.intersects(voids) or shell.intersection(clear).area > .01:
            raise ValueError("A rounded courtyard wing enters a patio or pavement")
        blocks = [(shell, 0, 1)]
        # The upper levels use decimetre offsets. Allow for rounding along
        # patio and outer walls, retaining disconnected upper floors.
        for part in polygons(upper.intersection(shell.buffer(-.12, join_style="mitre"))):
            plate = shape(part, .14)
            if plate is None or part.interiors:
                raise ValueError("Review the courtyard upper level")
            blocks.append((plate, 1, 1))
        wings.append(blocks)
    a, b = [blocks[0][0] for blocks in wings]
    tops = geo.union_all([p for blocks in wings for p, start, _ in blocks if start])
    expected = building.difference(clear)
    if (a.intersection(b).area > .01 or a.union(b).symmetric_difference(expected).area > .02 * expected.area
            or tops.symmetric_difference(upper).area > .04 * upper.area):
        raise ValueError("Recheck coverage of the two courtyard wings")
    return wings


def linked_roofs(b):
    """Separate linked homes and preserve patios in single-ring meshes."""
    if b.contains(Point(-483, 1226)) and 440 < b.area < 475:
        # Calle 3. Five adjoining homes read as one connected cadastral
        # building. The roof breaks follow the long edge of the garden.
        # Join matching re-entrant corners instead of bisecting the bays.
        # An equal-width cut can leave a long, thin triangle at a return.
        corners = list(b.exterior.coords)[:-1]
        homes = [b]
        for garden, street in [
            ((-495.35, 1219.70), (-487.96, 1214.00)),
            ((-489.77, 1226.48), (-482.70, 1220.25)),
            ((-484.65, 1232.75), (-477.11, 1227.23)),
            ((-478.99, 1239.80), (-471.88, 1233.60)),
        ]:
            wall = LineString([min(corners, key=lambda c: math.dist(c, target))
                               for target in (garden, street)])
            homes = [p for home in homes for p in polygons(split(home, wall))]
        if len(homes) != 5 or min(p.area for p in homes) < 75:
            raise ValueError("Review the Calle 3 terrace against the new survey")
        yield from homes
    elif b.contains(Point(-934, 915)) and len(b.interiors) == 2:
        # Calle 7D. Cut through both open courtyards, leaving each wing
        # with a simple perimeter instead of filling the two voids.
        a, c = [np.array(Polygon(h).centroid.coords[0]) for h in b.interiors]
        yield from polygons(split(b, LineString([a+2*(a-c), c+2*(c-a)])))
    elif sum(Polygon(h).area for h in b.interiors) <= 54:
        yield b


def select_shells(selected, footprints, reviewed):
    # A small overlap must not consume a complete town block. Recalculate
    # coverage if rejecting a shared candidate also removes the main roof
    # from another block. Use the same matches for coverage and assignment.
    while True:
        covered = Counter()
        for _, _, _, matches in selected:
            for area, i in matches:
                covered[i] += area
        blocked = {i for i, area in covered.items()
                   if i not in reviewed and area < 0.55 * footprints[i].area}
        if not blocked:
            return selected
        selected = [row for row in selected if not any(i in blocked for _, i in row[3])]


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
    court_slots = {i: COURTYARDS[tuple(row[2:4])] for i, row in enumerate(original)
                   if tuple(row[2:4]) in COURTYARDS}
    courts = {}
    selected = []
    for row in cadastre["buildings"]:
        if row.get("clipped") or row["use"] != "1_residential":
            continue
        building = polygon(row)
        if (not DISTRICT.contains(building.centroid) or building.area < 22
                or building.area > 2700 or RESERVED.intersects(building)):
            continue
        units = parts[row["lot"]]
        if not units:
            continue
        if building.interiors:
            matches = [i for i in court_slots
                       if building.intersection(footprints[i]).area > .55 * footprints[i].area]
            if matches:
                if len(matches) != 1 or matches[0] in courts:
                    raise ValueError("Ambiguous courtyard match")
                i = matches[0]
                courts[i] = (building, courtyard_wings(building, units, clear, court_slots[i]))
                continue
        for b in linked_roofs(building):
            for piece in polygons(b.difference(clear) if clear.intersects(b) else b):
                if piece.area < max(22, b.area * 0.34):
                    continue
                shell = shape(piece, 0.32)
                if shell is not None and clear.intersection(shell).area > 1.5:
                    # Keep tight bends (e.g. Calle 9B) clear of projections.
                    shell = shape(piece, 0.10)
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
    styles, counts = {}, Counter()
    # PNOA shows garden between roofs on Calle 16, a pool and lawn within
    # the old Calle 14 polygon, and an offset in the Calle 3 terrace.
    anchors = {(-1477.57, 949.45), CALLE_14, (-492.22, 1217.7)}
    reviewed = {i for i, row in enumerate(original) if tuple(row[2:4]) in anchors}
    if len(reviewed) != len(anchors):
        raise ValueError("Recheck the reviewed buildings against the new baseline")
    allowed = select_shells(selected, footprints, reviewed)
    counts["preserved"] = len(selected) - len(allowed)

    def model(blocks, palette):
        shell = blocks[0][0]
        key, value = profile(blocks, palette)
        if key in styles:
            raise ValueError(f"Duplicate shell anchor {key}")
        styles[key] = value
        counts["stepped"] += bool(value[1])
        counts["roof colour"] += bool(value[0])
        height = max(lo + count for _, lo, count in blocks)
        return [height, 1 if height >= 3 else 0, *[round(t, 2) for uv in ring(shell) for t in uv]]

    for shell, units, floors, matches in sorted(allowed, key=lambda e: -e[0].area):
        x, z = shell.centroid.coords[0]
        if not matches and not (-1770 < x < -423 and z > 746):
            continue
        shape_row = model(steps(shell, floors, units), roof_palette(shell))
        slots = [i for _, i in matches if i not in claimed]
        if slots:
            i = slots[0]
            replacements[i] = shape_row
            counts["changed storeys"] += original[i][0] != shape_row[0]
            counts["replaced"] += 1
        else:
            extra.append(shape_row)
            counts["added"] += 1
        claimed.update(slots)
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
    # On the eastern return of Calle 9A the 2022 villa has gone in the
    # July 2025 orthophoto. The cadastral shell still occupies the site.
    # Fill this one slot with the final coordinate-seeded villa so the
    # indices (and appearances) of the rest of the district stay stable.
    buildings = town["buildings"]
    cleared = [i for i, row in enumerate(buildings) if row[2:6] == [-1465.55, 1940.1, -1466.25, 1941.0]]
    if len(cleared) != 1 or "146555,194010" not in styles:
        raise ValueError("Recheck the cleared Calle 9A plot against the new imagery")
    tail = buildings.pop()
    if cleared[0] < len(buildings):
        buildings[cleared[0]] = tail
    palette, levels = styles.pop("146555,194010")
    counts["cleared"] += 1
    counts["stepped"] -= bool(levels)
    counts["roof colour"] -= bool(palette)

    # July 2025 IGN, checked against older flights and the December 2026
    # survey. The three beachfront structures disappeared by 2016. The
    # curved shopping centre at Calles 4/14/16 was demolished in 2020.
    # Occupy exactly these four slots with the courtyard return wings.
    # Their finishes use coordinates, other streets keep their seed indices.
    # For each original frontage, pair its vacant outline with a specific
    # return, independently of the order of cadastral records.
    vacant = {
        (-932.05, 1516.37): (-1151.69, 1410.61),  # Calle 8
        (-946.60, 1570.92): (-883.51, 1205.07),  # Calle 7
        (-933.85, 1540.58): (-877.01, 1421.89),  # Calle 5
        (-1482.86, 923.42): (-1268.58, 819.75),  # Calle 4A
    }
    slots = {vacant[tuple(b[2:4])]: i for i, b in enumerate(buildings) if tuple(b[2:4]) in vacant}
    if (len(courts) != len(COURTYARDS) or courts.keys() != court_slots.keys()
            or claimed.intersection(courts) or slots.keys() != COURTYARDS.keys()
            or (claimed | courts.keys()).intersection(slots.values())):
        raise ValueError("Review the courtyard matches and cleared parcels against the new baseline")
    counts["cleared"] += len(slots)
    for i, (building, (main, side)) in courts.items():
        palette = roof_palette(building)
        buildings[i] = model(main, palette)
        buildings[slots[tuple(original[i][2:4])]] = model(side, palette)
        counts["changed storeys"] += original[i][0] != buildings[i][0]
        counts["replaced"] += 1
        counts["added"] += 1
    # Two occupied storeys, then the separate penthouses facing the
    # chapel. The 6 in the base export made the orbit camera climb to 21 m.
    wing = [b for b in buildings if b[2:4] == [-1525.13, 882.49]]
    if len(wing) != 1 or len(wing[0]) != 182 or wing[0][:2] != [6, 1]:
        raise ValueError("Review the south apartment wing opposite the chapel")
    wing[0][0] = 3
    # The north side of the Calle 9 bend has two rows of covered parking.
    # Keep the old row until the independent wall and pool bakes finish.
    if styles.pop("146555,170460", None) != [3, []]:
        raise ValueError("Review the removed Calle 9 villa profile")
    counts["cleared"] += 1
    counts["roof colour"] -= 1
    # At Calle 7C the old six-sided pool surround survives only as a
    # seed reservation in buildingSlots. It no longer needs a villa model.
    if styles.pop("100215,103975", None) != [0, []]:
        raise ValueError("Recheck the former Calle 7C pool against the new survey")
    counts["cleared"] += 1
    output = Path("src/villas/levels.json")
    output.write_text(compact(styles) + "\n", encoding="utf8")
    print("Villas", len(styles), counts, "total", len(town["buildings"]))


def recent_sites(town, survey):
    """Add the July 2025 PNOA roofs missing from the DGC building clip.

    Surveyed parcels constrain the orthophoto traces. The Calle 4 utility
    shed occupies a separate cadastral hole. Dry shells under construction
    have physical surrounds in the game but are deliberately not map water.
    """
    folder = Path("src/recent")
    corner = read(folder / "triangulo.json")
    seto = read(folder / "seto.json")
    south, north = read(folder / "obras.json")
    shed = {"p": corner["kiosk"], "floors": 1}
    buildings = town["buildings"]
    old = [i for i, b in enumerate(buildings) if b[2:6] == [-1465.55, 1704.6, -1450.55, 1716.7]]
    if len(old) != 1 or abs(Polygon(paths(buildings[old[0]][2:])).area - 351.22) > 0.02:
        raise ValueError("Review the cleared Calle 9 car park against the baseline")
    parcels = [polygon(row) for row in survey["parcels"]]
    lots = geo.STRtree(parcels)
    occupied = [Polygon(paths(b[2:])) for b in buildings]
    occupied += [Polygon(paths(p)) for p in town["pools"]]
    roofs = geo.STRtree(occupied)
    additions = []

    def check(p, lot):
        if not p.is_valid or p.exterior.is_ccw or not lot.buffer(0.08).covers(p):
            raise ValueError(f"Review trace and parcel around {p.centroid}")
        for i in roofs.query(p):
            if p.intersection(occupied[i].buffer(0)).area > 0.1:
                raise ValueError(f"Existing roof or pool overlaps new trace at {p.centroid}")
        if any(p.intersection(q).area > 0.1 for q in additions):
            raise ValueError(f"Overlapping new traces at {p.centroid}")
        additions.append(p)

    for item in [corner, seto, south, north, shed]:
        p = polygon(item)
        matches = lots.query(p.representative_point(), predicate="within")
        if len(matches) != 1:
            raise ValueError(f"Ambiguous parcel under new roof at {p.centroid}")
        lot = parcels[matches[0]]
        check(p, lot)
        if "pool" in item:
            check(Polygon(paths(item["pool"])), lot)
        row = [item["floors"], 1, *item["p"]]
        # Reuse the old slot for a bespoke model. Preserve every other
        # building index so neighbouring houses keep their seeded finishes.
        if item is corner:
            buildings[old[0]] = row
        else:
            buildings.append(row)
    town["pools"].append(corner["pool"])
    # The old court crosses the new pool-side house and its front wall.
    # Remove just this ring from the map and all surface/route consumers.
    court = [-1619.87, 1052.91, -1612.75, 1061.54, -1626.39, 1072.74, -1633.52, 1064.1]
    if town["pitches"].count(court) != 1:
        raise ValueError("Review the former court at the Calle 4 / Calle 8 junction")
    town["pitches"].remove(court)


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
    recent_sites(town, survey)
    (ROOT / "town.json").write_text(compact(town), encoding="utf8")
