"""Extract likely garden crowns after compiling town.json, from the repo root.

IGN PNOA Máxima Actualidad (scne.es), 20 cm RGB tiles in baja.ORTHO,
and Dirección General del Catastro INSPIRE, adapted under CC BY 4.0.
Game exclusions include © OpenStreetMap contributors (ODbL). See CREDITS.md.
Output [east, south, diameter, hint] in metres. Hints 0 (generic broadleaf),
1 (small orchard) and 2 (palm) describe appearance only. The output contains
no imagery or cadastral identifiers.
"""
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

import numpy as np
import shapely as geo
from scipy import ndimage as nd
from shapely.geometry import LineString, Polygon, box

from baja import DISTRICT, RESERVED, SURVEY, compact, ortho_patch, polygon, read
from geometry import ROOT, paths, polygons

OUTPUT = Path("src/trees/canopies.json")

# Calle 16. Trace individual small crowns against bare soil at native scale.
# The narrow planted strips to their north-east are not rows of trees.
ORCHARD = [
    (-1343.6, 1046.3, 1.1), (-1339.1, 1046.6, 1.4),
    (-1347.5, 1049.5, 1.1), (-1343.8, 1050.5, 1.2), (-1339, 1051.2, 1.7),
    (-1334.3, 1051.1, 1.0), (-1343.2, 1054.4, 1.5), (-1339, 1055.7, 1.4),
    (-1334.3, 1055.6, 1.7), (-1330, 1056, 1.5), (-1325.9, 1055.6, 3.2),
    (-1321.6, 1055.3, 1.2), (-1317.8, 1052.3, 1.8),
    (-1333.4, 1059.8, 1.3), (-1329.6, 1060.2, 2.4), (-1332.3, 1063.6, 2.8),
]


def masks(town, survey):
    # Include roof and pool polygons from both surveys, including outlines
    # not retained in the game. Keep the crown centres back from walls.
    # Exclude the four low parterres inside the Calle 7 patio and the
    # planted west return on Calle 8. These are modelled separately in
    # src/trees/courtyards.ts. Counting them twice would displace real
    # crowns elsewhere when the 1,650 highest-scoring sites are selected.
    obstacles = [RESERVED.buffer(5), box(-890, 1169, -877, 1182),
                 box(-1157, 1399, -1147, 1412)]
    for row in survey["parts"]:
        if row["floors"] and DISTRICT.intersects(p := polygon(row)):
            obstacles.append(geo.make_valid(p).buffer(1.5))
    for kind in ("buildings", "pools"):
        for row in survey[kind]:
            p = polygon(row)
            if DISTRICT.intersects(p):
                obstacles.append(geo.make_valid(p).buffer(1.9))
        for row in town[kind]:
            p = Polygon(paths(row[2:] if kind == "buildings" else row))
            if DISTRICT.intersects(p):
                obstacles.append(geo.make_valid(p).buffer(1.9))
    roads = []
    for r in town["roads"]:
        line = LineString(paths(r["p"]))
        if line.distance(DISTRICT) < 30:
            roads.append(line.buffer(r["width"] / 2, quad_segs=3))
    street = geo.union_all(roads)
    obstacles.append(street.buffer(2))
    return geo.STRtree(obstacles), street


def evidence(photo):
    """Pool spectral and fine texture cues into 80 cm cells."""
    r, g, b = np.asarray(photo, dtype=np.float32).transpose(2, 0, 1)

    def pool(a):
        h, w = a.shape
        return a[:h//4*4, :w//4*4].reshape(h//4, 4, w//4, 4).mean((1, 3))

    # Bluish shadow and water fail the green-blue test. A lawn may pass
    # the colour test but has very little high frequency relief.
    green = (g-r >= 4) & (g-b >= 2) & (g > 45) & (g < 139)
    dark = green & (g < 95)
    texture = pool(np.minimum(18, np.abs(g - nd.uniform_filter(g, 5))))
    rough = np.clip((texture - 1.6) / 3.6, 0, 1)
    foliage = pool(green) * (0.24 + 0.46 * rough) + 0.30 * pool(dark)
    return nd.gaussian_filter(foliage, 0.68)


@lru_cache(maxsize=1)
def frond_samples():
    """Test a 0.8–2.6 m annulus at offsets up to 1 m from the fitted centre."""
    y, u = np.mgrid[-13:14, -13:14]
    radius = np.hypot(u, y)
    angle = np.arctan2(y, u)
    band = (radius >= 4) & (radius <= 13)
    cosine, sine = np.cos(angle[band]), np.sin(angle[band])
    sector = np.floor((angle[band] + np.pi) * 4 / np.pi).astype(int) % 8
    iy, ix = np.mgrid[-5:6, -5:6]
    return (ix.ravel()[:, None] + u[band], iy.ravel()[:, None] + y[band],
            cosine.astype(np.float32), sine.astype(np.float32), sector)


def palm(x, z):
    """Radiating fronds have strong tangential gradients in every sector."""
    photo, left, top = ortho_patch(box(x-4, z-4, x+4, z+4))
    g = np.asarray(photo, dtype=np.float32)[:, :, 1]
    dx, dy = nd.sobel(g, 1) / 8, nd.sobel(g, 0) / 8
    ox, oy, cosine, sine, sector = frond_samples()
    ii = round((x-left)*5) + ox
    jj = round((z-top)*5) + oy
    a, b = dx[jj, ii], dy[jj, ii]
    radial = np.minimum(18, np.abs(cosine*a + sine*b))
    across = np.minimum(18, np.abs(cosine*b - sine*a))
    delta = across - radial
    by_sector = np.stack([delta[:, sector == i].mean(1) for i in range(8)])
    score = delta.mean(1) - 0.65 * by_sector.std(0)
    return score.max() > 1.65


def peaks(p):
    photo, x, z = ortho_patch(p.buffer(8))
    score = evidence(photo)
    # Prefer a filled, textured disc with a drop in evidence beyond the
    # rim. Compare multiple scales so a mature crown wins over its lobes.
    best = np.zeros_like(score)
    size = np.zeros_like(score)
    for radius in (2, 3, 4, 5, 6):
        v = np.arange(-radius-2, radius+3)
        dist = np.hypot(v[:, None], v)
        disc = dist <= radius
        rim = (dist > radius) & (dist <= radius + 1.8)
        inner = nd.correlate(score, disc / disc.sum())
        outer = nd.correlate(score, rim / rim.sum())
        fit = inner + 0.33 * (inner - outer) + 0.044 * min(radius, 5)
        replace = (fit > best) & (inner > 0.42)
        best[replace] = fit[replace]
        size[replace] = radius * 1.6
    maxima = (best == nd.maximum_filter(best, 5)) & (best > 0.64)
    j, i = np.nonzero(maxima)
    xx, zz = x + i * 0.8 + 0.4, z + j * 0.8 + 0.4
    inside = geo.contains_xy(p, xx, zz)
    for k in np.flatnonzero(inside):
        # Avoid narrow green lines (hedges) and gaps inside a clump.
        a, b = j[k], i[k]
        r = round(size[a, b] / 1.6)
        patch = score[a-r:a+r+1, b-r:b+r+1]
        if score[a, b] < 0.31 or min(patch[r].mean(), patch[:, r].mean(),
                                    patch.diagonal().mean(), np.fliplr(patch).diagonal().mean()) < 0.24:
            continue
        if r == 2:
            # A hedge tends to continue along one axis but not across it.
            around = score[a-4:a+5, b-4:b+5]
            axes = [around[4], around[:, 4], around.diagonal(), np.fliplr(around).diagonal()]
            lengths = [line[[0, 1, -2, -1]].mean() for line in axes]
            if best[a, b] < 0.79 or max(lengths) - min(lengths) > 0.29:
                continue
        yield (float(best[a, b]), round(float(xx[k]), 1),
               round(float(zz[k]), 1), round(float(size[a, b]), 1), 0)


def extract(town, survey):
    blocked, street = masks(town, survey)
    frontage = street.buffer(17)
    geo.prepare(frontage)
    residential = {r["lot"] for r in survey["buildings"] if r["use"] == "1_residential"}
    candidates = []
    for row in survey["parcels"]:
        orchard = geo.contains_xy(polygon(row), -1337.15, 1036.52)
        if row["clipped"] or (row["lot"] not in residential and not orchard):
            continue
        lot = geo.make_valid(polygon(row)).intersection(DISTRICT).buffer(-0.8)
        for piece in polygons(lot):
            if piece.area < 60:
                continue
            if orchard:
                batch = [(2, x, z, d, 1) for x, z, d in ORCHARD if geo.contains_xy(piece, x, z)]
            else:
                batch = peaks(piece)
            for score, x, z, d, hint in batch:
                if len(blocked.query(geo.Point(x, z), predicate="intersects")):
                    continue
                if geo.contains_xy(frontage, x, z):
                    score += 0.09
                candidates.append((score, x, z, d, hint))

    # Suppress neighbouring lobes and duplicates across lot boundaries.
    cells = defaultdict(list)
    rows = []
    for score, x, z, d, hint in sorted(candidates, reverse=True):
        i, j = x // 11, z // 11  # beyond 0.54 * (9.6 + 9.6)
        if any((x-u)**2 + (z-v)**2 < max(4.7 if hint == 0 else 2.6, 0.54*(d+w))**2
               for a in range(-1, 2) for b in range(-1, 2)
               for u, v, w in cells[i+a, j+b]):
            continue
        cells[i, j].append((x, z, d))
        rows.append([x, z, d, hint])
        if len(rows) == 1650:
            break
    # Process in tile order to reuse the small cache of decoded PNOA tiles.
    for row in sorted(rows, key=lambda r: ((r[0]+2160)//500, (r[1]-390)//500)):
        if row[3] == 0 and palm(row[0], row[1]):
            row[2] = min(7.2, max(4.0, row[2]))
            row[3] = 2
    if sum(r[3] == 1 for r in rows) != len(ORCHARD):
        raise ValueError("Recheck the Calle 16 orchard against the current parcel and masks")
    print(len(candidates), "candidates,", len(rows), "retained", Counter(r[3] for r in rows))
    print(sum(geo.contains_xy(frontage, x, z) for x, z, *_ in rows), "near streets")
    return sorted(rows)


if __name__ == "__main__":
    rows = extract(read(ROOT / "town.json"), read(SURVEY))
    OUTPUT.write_text(compact(rows) + "\n", encoding="utf8")
