import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { dates, patioPoint } from '../src/estates/galerias-site.ts'
import { entrance } from '../src/estates/gates.ts'
import { layout } from '../src/estates/layout.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { nursery, STEP, STRIDE } from '../src/groundcover/sites.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const paved = drivewayMask(streets)

test('the carriageway, ring and gate aprons match the rendered paving', () => {
  let faces = 0
  for (const { gate, style } of layout([])) {
    if (!gate) continue
    const work = new Work()
    entrance(streets, gate, style, work, false)
    const mesh = work.build()
    const p = mesh.attributes.position
    const e = mesh.index!.array
    for (let i = 0; i < e.length; i += 3) {
      let x = 0,
        z = 0
      for (let j = i; j < i + 3; j++) {
        const u = p.getX(e[j]),
          v = p.getZ(e[j])
        if (Math.abs(p.getY(e[j]) - streets.surface(u, v)) > 0.075) {
          x = NaN
          break
        }
        x += u
        z += v
      }
      if (!Number.isFinite(x)) continue
      faces++
      assert.ok(paved(x / 3, z / 3, 0.025), 'Uncovered paving near ' + [x / 3, z / 3])
    }
    mesh.dispose()
  }
  assert.ok(faces > 4000)
  assert.ok(!paved(-849.4, 1431.25, 0.63), 'The lawn inside the ring should be clear')
  assert.ok(!paved(-855, 1382, 0.63), 'Keep the garden alongside the entrance')
})

test('Calle 8 follows the turning court round the date palms and into the solar bays', () => {
  for (const [u, v] of dates) assert.ok(!paved(...patioPoint(u, v), 0.2))
  for (const [u, v] of [
    [-1.91, 32.93],
    [5.8, 27.9],
    [6.46, 23.84],
    [13.49, 35.46],
  ]) {
    assert.ok(paved(...patioPoint(u, v), 0))
  }
})

test('no grass reaches the Calle 5 carriage loop or the four narrow driveway ends', () => {
  const grow = nursery({ streets, fairways: new Uint8Array(data('fairways.bin')).buffer } as Assets)
  const zones = [
    [-863, 1365, -814, 1452],
    [-1388, 1143, -1387, 1144],
    [-1762, 1903, -1761, 1904],
    [-920, 1057, -919, 1058],
    [-1071, 1274, -1070, 1275],
  ]
  let lawn = 0
  for (const [x0, z0, x1, z1] of zones)
    for (let i = Math.floor(x0 / STEP); i <= Math.floor(x1 / STEP); i++)
      for (let j = Math.floor(z0 / STEP); j <= Math.floor(z1 / STEP); j++) {
        const rows = grow(i, j)
        for (let k = 0; k < rows.length; k += STRIDE) {
          const x = rows[k],
            z = rows[k + 2]
          assert.ok(!paved(x, z, rows[k + 7] * 0.72 + 0.025))
          if (Math.hypot(x + 849.4, z - 1431.25) < 3.85) lawn++
        }
      }
  assert.ok(lawn > 2, 'Grass on the central lawn is missing')
})
