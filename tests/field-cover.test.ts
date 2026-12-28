import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32 } from 'node:zlib'
import { inArcadaPath } from '../src/arcada/paths.ts'
import { inAzoteaPaving } from '../src/azotea/paving.ts'
import { gardenPlot } from '../src/azahar/site.ts'
import { canalPoint } from '../src/estates/canal-site.ts'
import { patioLawns } from '../src/estates/patios.ts'
import { tendedGround } from '../src/estates/paths.ts'
import { poolTerraces } from '../src/estates/pools.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { exposureAt, fieldCell, fieldMap, FIELD_STEP, irrigated, mown } from '../src/groundcover/fields.ts'
import { nursery, STRIDE, TRIALS } from '../src/groundcover/sites.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

// One point inside each of the five inland clearings, the former shopping
// centre and the long plot behind the strand. Negative x is west of town.
const plots = [
  [-1263.67, 1168.31],
  [-1335.22, 1157.43],
  [-1337.15, 1036.52],
  [-1161.48, 1167.91],
  [-1114.85, 1062.31],
  [-1462, 902],
  [-925, 1515],
]

test('the two atlas windows resolve to the right parcels and leave a bare coastal foot trace', () => {
  const texture = fieldMap()
  const { width, height, data: bytes } = texture.image
  assert.equal(bytes.length, width * height * 2)
  // Preserve all channels of the original seven plots including their gutters.
  const original = bytes.subarray(0, width * 352 * 2)
  assert.equal(crc32(original), 3133303989)
  let area = 0
  for (let p = 0; p < original.length; p += 2) area += bytes[p] / 255
  assert.ok(area > 20500 && area < 21500)
  for (const [x, z] of plots) {
    assert.ok(exposureAt(x, z) > 0 && exposureAt(x, z) <= 204)
    assert.ok(fieldCell(Math.floor(x / FIELD_STEP), Math.floor(z / FIELD_STEP)))
    const index = Math.floor(z - (z < 1396 ? 872 : 1396)) * width + Math.floor(x + (z < 1396 ? 1490 : 1382))
    assert.equal(exposureAt(x, z), bytes[index * 2 + 1])
  }
  // Same column as a valid strip, wrong half of the town. Also check
  // the custom villa, junction and actual sand beyond the seaward fence.
  for (const [x, z] of [
    [-1033, 991],
    [-1354, 1515],
    [-1423.25, 973.49],
    [-1408.72, 892.75],
    [-918, 1641],
  ]) {
    assert.equal(exposureAt(x, z), 0)
  }
  for (const [x, z] of [
    [-914, 1453],
    [-900.5, 1597.5],
    [-910.8, 1614.6],
    [-919.2, 1633.9],
  ])
    assert.ok(exposureAt(x, z) > 204)
  texture.dispose()
})

test('irrigation stops at garden walks, deck edges and the curved parking hedge', () => {
  const texture = fieldMap()
  const { width, height, data: bytes } = texture.image
  assert.equal(width, 512)
  assert.equal(height, 1024)
  // Both sides of the Adelfas landing, the terrace back gardens and the
  // adjoining communal lawn. The stepped cadastral seam is not a dry edge.
  for (const [x, z] of [
    [-1469.4, 817.2],
    [-1464, 817.2],
    [-1493, 827],
    [-1353, 878],
    [-1340, 860],
    [-1335, 893],
    [-1335, 912],
    [-1322, 914],
  ]) {
    assert.ok(irrigated(x, z), [x, z].join())
    assert.equal(exposureAt(x, z), 0)
  }
  // Path, sun deck, water, parking, street, sports court and open plots.
  for (const [x, z] of [
    [-1467.09, 817.19],
    [-1522, 837],
    [-1516, 843],
    [-1321, 891],
    [-1333, 917],
    [-1322, 917],
    [-1381, 870],
    [-1405, 865],
    [-1340, 944],
    ...plots,
  ]) {
    assert.ok(!irrigated(x, z), [x, z].join())
  }
  const streets = loadStreets()
  const hit = { kind: 0 }
  const areas = [0, 0]
  const tones = [new Set<number>(), new Set<number>()]
  for (let v = 352; v < 512; v++)
    for (let u = 0; u < 320; u++) {
      const i = (v * width + u) * 2
      if (!bytes[i]) continue
      const x = u - 1576 + 0.5,
        z = v + 420 + 0.5
      assert.ok(irrigated(x, z))
      streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 0)
      assert.ok(!streets.inBuilding(x, z) && !inArcadaPath(x, z) && !inAzoteaPaving(x, z))
      // Reading this as an inland texel would plant a second strip to the south.
      assert.equal(exposureAt(u - 1490 + 0.5, v + 872 + 0.5), 0)
      assert.ok(!fieldCell(Math.floor((u - 1490) / FIELD_STEP), Math.floor((v + 872) / FIELD_STEP)))
      const site = x < -1410 ? 0 : 1
      areas[site]++
      tones[site].add(bytes[i + 1])
    }
  assert.ok(areas[0] > 3300 && areas[0] < 3500)
  assert.ok(areas[1] > 4000 && areas[1] < 4200)
  assert.ok(tones.every((values) => values.size >= 10))
  texture.dispose()
})

test('all residential lawn cells stay clear of dry plots, paths, pitches, buildings and pools', () => {
  const streets = loadStreets(),
    texture = fieldMap()
  const bytes = texture.image.data
  const excluded = drivewayMask(streets, [
    ...poolTerraces(streets),
    ...streets.data.pools,
    ...streets.data.pitches,
    ...tendedGround.filter((p) => !patioLawns.includes(p)),
  ])
  const hit = { kind: 0 }
  const tones = new Set<number>(),
    areas = [0, 0]
  for (let v = 352; v < 1024; v++)
    for (let u = v < 512 ? 320 : 0; u < 512; u++) {
      const off = 2 * (v * 512 + u),
        cov = bytes[off]
      if (!cov) continue
      const fine = v < 512
      const x = fine ? u - 1831.5 : 3 * u - 1810.5,
        z = fine ? v + 580.5 : 3 * v - 856.5
      streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 0)
      assert.ok(
        !streets.inBuilding(x, z) &&
          !gardenPlot(x, z) &&
          !excluded(x, z, 0) &&
          !inArcadaPath(x, z) &&
          !inAzoteaPaving(x, z),
        `Residential lawn overlaps a protected surface at ${x}, ${z}`,
      )
      assert.equal(exposureAt(x, z), 0)
      assert.ok(bytes[off + 1] <= cov)
      tones.add(bytes[off + 1])
      // The coarse window retains a 1.5 m interpolation gutter around
      // the two fine windows. The CPU chooses the finer layer there.
      if (
        !fine &&
        ((x >= -1576 && x < -1256 && z >= 772 && z < 932) || (x >= -1512 && x < -1320 && z >= 932 && z < 1092))
      )
        continue
      assert.equal(mown(x, z), cov >= 68)
      areas[fine ? 0 : 1]++
    }
  assert.ok(areas[0] > 9000 && areas[0] < 9900 && areas[1] > 35000 && areas[1] < 38000)
  assert.equal(tones.size, 16)
  for (const [u, v, kept] of [
    [3, -7, true],
    [-3.2, -7, true],
    [0, -7, false],
    [0, 2, false],
    [3, 7, false],
    [-6, -8, false],
  ] as const) {
    const [x, z] = canalPoint(u, v)
    assert.equal(mown(x, z), kept)
  }
  texture.dispose()
})

test('the tall layer grows only on playable soil, clear of the worn tracks, in every open plot', () => {
  const streets = loadStreets()
  const grow = nursery({ streets, fairways: new Uint8Array(data('fairways.bin')).buffer } as Assets)
  const hit = { kind: 0 },
    visits = new Set<number>(),
    species = new Set<number>()
  let cells = 0,
    total = 0
  for (let i = -194; i <= -101; i++)
    for (let j = 100; j < 215; j++) {
      if (!fieldCell(i, j)) continue
      cells++
      const rows = grow(i, j, true)
      assert.equal(rows.length % STRIDE, 0)
      assert.ok(rows.length <= STRIDE * TRIALS && rows.every(Number.isFinite))
      for (let k = 0; k < rows.length; k += STRIDE) {
        const x = rows[k],
          y = rows[k + 1],
          z = rows[k + 2],
          r = rows[k + 7] * 0.72 + 0.025
        assert.ok(exposureAt(x, z) > 0)
        assert.ok(Math.abs(streets.index!.sample(x, z, hit) - y) < 0.002)
        assert.ok(hit.kind === 0 || hit.kind === 8)
        assert.ok(
          exposureAt(x, z) <= 204 &&
            exposureAt(x - r, z) <= 204 &&
            exposureAt(x + r, z) <= 204 &&
            exposureAt(x, z - r) <= 204 &&
            exposureAt(x, z + r) <= 204,
        )
        species.add(rows[k + 9] % 8)
        for (const [p, [cx, cz]] of plots.entries()) {
          if (Math.hypot(cx - x, cz - z) < 10) visits.add(p)
        }
        total++
      }
    }
  assert.ok(cells > 350 && cells < 500)
  assert.ok(total > 3800 && total < 4900)
  assert.deepEqual(species, new Set([2, 3, 7]))
  assert.equal(visits.size, plots.length)
  // Streaming the sparse layer must never advance the low cover's RNG.
  const a = grow(-365, 226)
  assert.ok(a.length > 0)
  grow(-183, 113, true)
  assert.deepEqual(grow(-365, 226), a)
})
