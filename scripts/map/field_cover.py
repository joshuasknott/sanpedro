"""Bake open land into a small mask for the soil shader and roadside herbs.

Run after baja.py with the same DGC and PNOA inputs and Node available.
The first byte stores coverage. The second stores exposure in the top 352
rows and premultiplied turf condition in the remaining garden windows.
No addresses, parcel references, photography or pre-lit shadows are exported.
"""
import base64
import json
from pathlib import Path
import subprocess
import zlib

import numpy as np
import shapely as geo
from scipy.ndimage import gaussian_filter, label
from shapely.geometry import LineString, Polygon

from baja import DISTRICT, SURVEY, ortho_patch, polygon, read
from frontages import OPEN

# The visible gardens follow the cadastral lines up to the old villa. From
# there the 2025 fence shifts east and finishes just inland of the beach.
EDGE = [
    (-912, 1545), (-913.2, 1534.6), (-911.1, 1507), (-912.5, 1475.1),
    (-909.6, 1441.7), (-910.2, 1410.6), (-915.6, 1413.8), (-950, 1404.5),
    (-952.3, 1452), (-951.6, 1486.1), (-955.5, 1554.5), (-943, 1593.3),
    (-928.55, 1621.54), (-921.57, 1638.19), (-876.11, 1618.86),
    (-883.46, 1601.72), (-902.1, 1557),
]
# Worn foot traces, in metres. No vehicular roads through this land.
TRACKS = [
    [(-912.7,1431.6), (-913.9,1442.8), (-913.5,1453), (-915.2,1466.1),
     (-914.4,1478), (-913.8,1490.8), (-914.2,1498)],
    [(-908.4,1569.3), (-905.6,1578), (-900.9,1585.6), (-900.5,1597.5),
     (-903.2,1604), (-902.9,1610.5), (-910.8,1614.6), (-919.8,1622.4),
     (-919.3,1626.5), (-919.2,1633.9)],
]


def paint(data, parcel, beach, bend):
    photo, west, north = ortho_patch(parcel)
    # One metre cells. Classify the median luminance of the 25 samples
    # to avoid paths turning into speckle. Keep low coverage in the shade
    # without reproducing the time of day at which IGN flew the survey.
    w, h = photo.width // 5, photo.height // 5
    rgb = np.asarray(photo).reshape((h, 5, w, 5, 3))
    r, g, _ = np.median(rgb, axis=(1,3)).transpose(2,0,1)
    brightness = .55 * r + .45 * g
    soil = np.interp(brightness, [60, 86, 111, 140, 172], [46, 71, 110, 150, 201])
    soil -= np.clip((g-r) * 2.3, 0, 24)
    z, x = np.indices((h,w))
    centers = geo.points(x+west+.5,z+north+.5)
    inset = .6 if beach else 1.45 if bend else 1.1
    edge = geo.distance(centers,parcel.boundary)
    cover = np.clip((edge-inset+.62)/1.24,0,1)*geo.contains(parcel,centers)
    if beach:
        paths = geo.union_all([LineString(p) for p in TRACKS])
        distance = geo.distance(centers,paths)
        soil = np.maximum(soil,242 - 113 * np.maximum(distance-.66,0))
    # Snap classes to 4-bit steps. Ramps are interpolated by the sampler.
    y0, x0 = (north-1396, west+966+416) if beach else (north-872,west+1490)
    assert 0 <= y0 <= 352-h and 0 <= x0 <= 512-w
    section = data[y0:y0+h,x0:x0+w]
    use = (cover>.015) & (cover*255>section[:,:,0])
    section[:,:,0][use] = 17*np.rint(15*cover[use])
    section[:,:,1][use] = 17*np.rint(soil[use]/17)


def playable(x, z, district=False):
    """Subtract the actual walks, coping and buildings, including edits to DGC."""
    # Run against the same town and surface as the game. Only send candidate
    # centres across, so this stays independent of the atlas layout.
    check = """
import { readFileSync } from 'node:fs'
import { loadMap } from './scripts/map/placements.ts'
import { inArcadaPath } from './src/arcada/paths.ts'
import { inAzoteaPaving } from './src/azotea/paving.ts'
import { pools, poolTerraces } from './src/estates/pools.ts'
import { drivewayMask } from './src/groundcover/driveways.ts'
import { tendedGround } from './src/estates/paths.ts'
import { patioLawns } from './src/estates/patios.ts'
import { gardenPlot } from './src/azahar/site.ts'
import { inside } from './src/math.ts'

const { streets } = loadMap()
const rims = pools(streets, []).filter(p => p.x > -1580 && p.x < -1250 && p.z > 770 && p.z < 935)
  .map(p => p.ring.flatMap(v => [v.x + v.nx*p.width, v.z + v.nz*p.width]))
const district = process.argv[1] === 'district'
const pavement = district && drivewayMask(streets, [
  ...poolTerraces(streets), ...streets.data.pools, ...streets.data.pitches,
  ...tendedGround.filter(p => !patioLawns.includes(p))
])
const hit = {kind: 0}
const mask = JSON.parse(readFileSync(0, 'utf8')).map(([x,z]) => {
  streets.index.sample(x,z,hit)
  return hit.kind === 0 && !streets.inBuilding(x,z) &&
    !inArcadaPath(x,z) && !inAzoteaPaving(x,z) &&
    (district ? !gardenPlot(x,z) && !pavement(x,z,0) : !rims.some(r => inside(x,z,r)))
})
process.stdout.write(Buffer.from(mask))
"""
    points = json.dumps(np.column_stack((x, z)).tolist()).encode()
    raw = subprocess.check_output(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', check, 'district' if district else 'gardens'],
        input=points)
    return np.frombuffer(raw, dtype=np.bool_)


def gardens(data):
    # July 2025 PNOA. Clip the maintenance boundaries to DGC, picking parcels
    # by interior points so a reordered survey has no effect. Trace the inside
    # of the two building rows and the hedge above the curved parking apron.
    parcels = [polygon(f) for f in read(SURVEY)['parcels']]

    def lot(x, z):
        return next(p for p in parcels if p.contains(geo.Point(x, z)))

    adelfas = lot(-1493, 827).intersection(Polygon([
        (-1540, 897), (-1546, 864), (-1544, 831), (-1518, 816), (-1481, 801),
        (-1459, 792), (-1432, 782), (-1434, 801), (-1465, 837),
        (-1490, 859), (-1519, 882), (-1523, 891),
    ]))
    # The pale Adelfas sun deck runs further north than the stone pool rim.
    adelfas = adelfas.difference(Polygon([
        (-1530.6, 852), (-1529.8, 847), (-1525, 843), (-1524, 838),
        (-1521, 833), (-1516, 831.7), (-1510, 831.5), (-1506.6, 833.9),
        (-1504.8, 837.3), (-1506.5, 839), (-1512, 841), (-1525, 854),
    ]))
    terrace = lot(-1372, 890).intersection(Polygon([
        (-1392, 898), (-1346, 862), (-1330, 836), (-1293, 845),
        (-1270, 864), (-1265, 873), (-1320, 916), (-1366, 927),
    ]))
    shared = lot(-1335, 893).intersection(Polygon([
        (-1369, 850), (-1366, 923), (-1356, 921.5), (-1345, 917),
        (-1338, 914.8), (-1332, 914), (-1327.8, 914.7), (-1322, 916.6),
        (-1317, 912.7), (-1314, 910.8), (-1310.7, 910.15), (-1305, 912),
        (-1305.8, 907), (-1306, 902), (-1304.6, 897), (-1300.6, 892),
        (-1296, 889), (-1287, 884.8), (-1283, 883.5), (-1282, 879), (-1286, 850),
    ]))
    # Inset after joining to avoid an artificial dry strip at the stepped
    # property line. Each selected 1 m cell fits within the private grounds.
    maintained = geo.union_all([adelfas, terrace, shared]).buffer(-.72)
    photo, west, north = ortho_patch(geo.box(-1576, 772, -1256, 932))
    z, x = np.indices((160, 320), dtype=float)
    x += west + .5
    z += north + .5
    mask = geo.contains_xy(maintained, x, z)
    mask[mask] = playable(x[mask], z[mask])
    # Discard tiny gaps between roof steps, retaining all the planted courts.
    components, _ = label(mask)
    mask &= np.bincount(components.ravel())[components] >= 20

    # Treat relative greenness as an estimate of summer turf condition.
    # Average over nearby sunlit ground so roofs, trees and their shadows
    # cannot leave permanent silhouettes. Unobserved patches get mid green.
    rgb = np.asarray(photo).reshape((160, 5, 320, 5, 3))
    r, g, b = np.median(rgb, axis=(1, 3)).transpose(2, 0, 1)
    valid = mask & (g > 65) & (g < 155) & (g > b + 5) & (g > r - 10)
    green = np.clip((g - r + 4) / 22, 0, 1)
    weight = gaussian_filter(valid.astype(float), 2)
    condition = (gaussian_filter(green * valid, 2) + .025) / (weight + .05)
    garden = data[352:512, :320]
    garden[:, :, 0][mask] = 255
    garden[:, :, 1][mask] = 17 * np.rint(condition[mask] * 15)
    print('Maintained garden m²:', mask.sum())


def lawns(data):
    """Fitted ground beneath residential gardens from the July 2025 flight.

    Keep the fine grid around Calle 16 in the spare 192 × 160 window. The
    larger district uses three-metre cells. Only store a coverage estimate
    and smoothed turf condition, without reproducing roofs or tree shadows.
    """
    survey = read(SURVEY)
    homes = {f['lot'] for f in survey['buildings'] if f['use'] == '1_residential'}
    clearings = geo.union_all([*OPEN, *geo.points([(-1462, 902), (-925, 1515), (-1459, 1931)])])
    fields = [(data[352:512, 320:], -1512, 932, 1), (data[512:], -1812, 678, 3)]
    plots = 0
    for f in survey['parcels']:
        if f.get('clipped') or f['lot'] not in homes:
            continue
        p = polygon(f)
        if not (225 < p.area < 36000 and DISTRICT.contains(p.centroid)) or p.intersects(clearings):
            continue
        photo, west, north = ortho_patch(p)
        w, h = photo.width // 5, photo.height // 5
        z, x = np.indices((h, w))
        interior = geo.contains_xy(p.buffer(-.55), x + west + .5, z + north + .5)
        r, g, b = np.median(np.asarray(photo).reshape((h, 5, w, 5, 3)), axis=(1, 3)).transpose(2, 0, 1)
        # Retain sun-faded lawns. Exclude hardscape, blue water and underexposed
        # pixels. Infer the shaded fringes only next to visible planted ground.
        valid = interior & (g > 45) & (g < 178) & (g > b + 6) & (g > r - 4)
        if valid.sum() < 20:
            continue
        density = gaussian_filter(valid.astype(float), 1.24, mode='constant')
        weights = (g > 63) * valid
        weight = gaussian_filter(weights.astype(float), 2.2, mode='constant')
        signal = np.clip((g - r + 4) / 22, 0, 1)
        condition = (gaussian_filter(weights * signal, 2.2, mode='constant') + .025) / (weight + .05)
        components, _ = label(interior & (density > .21))
        grass = (components != 0) & (np.bincount(components.ravel())[components] >= 18)
        if not grass.any():
            continue
        plots += 1
        for window, x0, z0, step in fields:
            # The coarser cells are sampled at their centres, so the game can
            # make the same hard path and pool exclusions before quantisation.
            v, u = np.nonzero(grass)
            col, row = u + west - x0, v + north - z0
            keep = ((col >= 0) & (col < window.shape[1]*step) & (row >= 0) & (row < window.shape[0]*step)
                    & (col % step == step//2) & (row % step == step//2))
            if not keep.any():
                continue
            col, row, u, v = col[keep]//step, row[keep]//step, u[keep], v[keep]
            coverage = np.clip((density[v, u] - .14) / .38, 0, 1)
            window[row, col, 0] = 17 * np.rint(coverage * 15)
            window[row, col, 1] = 17 * np.rint(coverage * condition[v, u] * 15)
    print('Residential outlines with planted ground:', plots)
    for window, x0, z0, step in fields:
        v, u = np.nonzero(window[:, :, 0])
        x, z = x0 + step*(u+.5), z0 + step*(v+.5)
        # Beyond the old villa the fence crosses the cadastral boundary.
        # Keep the entire worn strip and its bilinear filter footprint bare.
        keep = ~geo.contains_xy(Polygon(EDGE).buffer(step), x, z)
        if step == 3:
            # Keep just a half-texel gutter where the district meets the
            # two finer windows. Deeper cells are never sampled.
            for left, top, right, bottom in [(-1576,772,-1256,932), (-1512,932,-1320,1092)]:
                keep &= ~((x >= left + 1.5) & (x < right - 1.5) &
                          (z >= top + 1.5) & (z < bottom - 1.5))
        keep[keep] = playable(x[keep], z[keep], district=True)
        window[v[~keep], u[~keep]] = 0
        print('Planted cells at', step, 'm:', keep.sum())


def bake():
    data = np.zeros((1024,512,2),dtype=np.uint8)
    mask = geo.union_all([*OPEN,*geo.points([(-1462,902),(-925,1515)])])
    used = 0
    for f in read(SURVEY)['parcels']:
        p = polygon(f)
        if not p.intersects(mask):
            continue
        beach = p.contains(geo.Point(-925,1515))
        bend = p.contains(geo.Point(-1462,902))
        paint(data, Polygon(EDGE) if beach else p, beach, bend)
        used += 1
    assert used==7
    gardens(data)
    lawns(data)
    payload = base64.b64encode(zlib.compress(data.tobytes(), 9)).decode()
    header = ("// Generated by scripts/map/field_cover.py. DGC INSPIRE geometry and\n"
              "// PNOA Máxima Actualidad, CC BY 4.0 scne.es. See CREDITS.md.\n"
              "// prettier-ignore\n")
    Path('src/groundcover/field-data.ts').write_text(
        header + "export const fields = '" + payload + "'\n", encoding='utf8')
    print(used, 'plots,', len(payload), 'base64 characters,', int(data[:352,:,0].sum()/255), 'm²')


if __name__ == '__main__':
    bake()
