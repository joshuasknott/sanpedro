import assert from 'node:assert/strict'
import test from 'node:test'
import { fitKerbs } from '../scripts/map/kerbs.ts'
import { loadMap } from '../scripts/map/placements.ts'
import { world } from '../src/azahar/site.ts'
import { enclosureAccess } from '../src/azotea/enclosures.ts'
import { inAzoteaPaving } from '../src/azotea/paving.ts'
import { at as gatePoint, layout, type Solid } from '../src/estates/layout.ts'
import { Collision } from '../src/game/collision.ts'
import { inside } from '../src/math.ts'
import { carPark } from '../src/recent/aparcamiento.ts'
import { esquinaFront } from '../src/recent/esquina.ts'
import works from '../src/recent/obras.json' with { type: 'json' }
import seto from '../src/recent/seto.json' with { type: 'json' }
import { southPlot } from '../src/recent/sites.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import { at, walls, type Side } from '../src/villas/plan.ts'
import { foot, tables } from '../src/roads/tables.ts'
import { groundTile } from '../src/world/ground.ts'
import { kerbWing } from '../src/world/kerbs.ts'
import mouths from '../src/world/kerbs.json' with { type: 'json' }
import { SurfaceIndex, TILE } from '../src/world/surface.ts'

const { streets, ground } = loadMap()
const flat = new SurfaceIndex(ground, () => 0)

test('fitted Baja driveways have a low lip, paired returns and a full-height inner footway', () => {
  assert.deepEqual(fitKerbs(streets), mouths)
  assert.ok(mouths.length > 100)
  const straight = mouths.filter((row) => row.length === 5)
  assert.equal(straight.length, mouths.length - 2)
  for (const [x, z, dx, dz, half] of straight) {
    const hit = { kind: 0 }
    function check(u: number, d: number, kind: number, height: number) {
      const y = flat.sample(x + dx * u + dz * d, z + dz * u - dx * d, hit)
      assert.equal(hit.kind, kind)
      assert.ok(Math.abs(y - height) < 0.00001, `${x},${z} at ${u},${d} = ${y}`)
    }
    for (const u of [-half, 0, half]) {
      check(u, -0.06, 1, 0)
      check(u, 0.06, 2, 0.0234)
      check(u, 0.65, 5, 0.0765)
      check(u, 1.36, 5, 0.135)
    }
    for (const side of [-1, 1]) {
      check(side * (half + kerbWing / 2), 0.06, 2, 0.0765)
      check(side * (half + kerbWing), 0.06, 2, 0.135)
    }
  }
})

// Survey each east-west section from the gravel towards the road.
function golfSection(z: number) {
  const hit = { kind: 0 }
  function boundary(kind: number, hi: number) {
    let lo = -1422
    for (let i = 0; i < 20; i++) {
      const x = (lo + hi) / 2
      flat.sample(x, z, hit)
      if (hit.kind === kind) hi = x
      else lo = x
    }
    return lo
  }
  const lip = boundary(1, -1413)
  const cap = boundary(2, lip)
  const back = boundary(5, cap)
  return { lip, cap, back, mid: (back + cap) / 2 }
}

test('the Calle 9 golf entrance follows the curved asphalt and keeps both returns continuous', () => {
  const nearby = mouths.filter(([x, z]) => Math.hypot(x + 1418.765, z - 1680.03) < 12)
  assert.equal(nearby.length, 1)
  assert.ok(nearby[0].length > 5)
  let previous = 0.135
  for (let j = 0; j <= 440; j++) {
    const z = 1675.25 + j / 40
    const { lip, back } = golfSection(z)
    const y = flat.sample(lip, z)
    assert.equal(flat.sample(lip + 0.01, z), 0)
    assert.equal(flat.sample(back + 0.01, z), 0.135)
    if (z >= 1677.45 && z <= 1684) assert.ok(Math.abs(y - 0.018) < 0.0001)
    if (z <= 1675.45 || z >= 1685.9) assert.equal(y, 0.135)
    assert.ok(Math.abs(y - previous) < 0.002)
    previous = y
  }
})

test('both wheels cross the Calle 9 footway into the gravel without a second step', () => {
  const length = Math.hypot(2.87, 1),
    dx = -2.87 / length,
    dz = 1 / length
  const hit = { kind: 0 }
  for (const side of [-0.95, -0.76, 0.76, 0.95]) {
    const kinds: number[] = []
    let previous = 0
    for (let i = -100; i <= 450; i++) {
      const x = -1414.63 + (dx * i) / 100 - dz * side,
        z = 1679.25 + (dz * i) / 100 + dx * side
      const y = streets.index!.sample(x, z, hit)
      if (i > -100) assert.ok(Math.abs(y - previous) < (kinds.at(-1) === 1 && hit.kind === 2 ? 0.022 : 0.002))
      if (hit.kind === 0 && kinds.at(-1) === 5) assert.ok(inside(x + 0.05 * dx, z + 0.05 * dz, carPark))
      if (kinds.at(-1) !== hit.kind) kinds.push(hit.kind)
      previous = y
    }
    assert.deepEqual(kinds, [1, 2, 5, 0])
  }
})

test('planted feet follow the turning pavement across every Calle 9 ramp seam', () => {
  const hit = { kind: 0 }
  for (let j = 0; j <= 212; j++) {
    const z = 1675.4 + j * 0.05
    const { back, cap } = golfSection(z)
    const across = golfSection(z + 0.35).mid - golfSection(z - 0.35).mid
    const length = Math.hypot(across, 0.7),
      dx = across / length,
      dz = 0.7 / length
    for (const t of [0.35, 0.5, 0.65]) {
      const x = back + (cap - back) * t,
        y = streets.surface(x, z)
      for (const side of [-0.17, 0.17])
        for (const step of [-0.42, 0, 0.42]) {
          const footY = streets.index!.sample(x + step * dx + side * dz, z + step * dz - side * dx, hit)
          assert.equal(hit.kind, 5)
          assert.ok(Math.abs(footY - y) < 0.05)
        }
    }
  }
})

test('Azotea wheel tracks cross low lips on the gate axes except at the raised crossing', () => {
  const served: number[] = []
  const hit = { kind: 0 }
  assert.equal(enclosureAccess.length, 13)
  for (const [i, gate] of enclosureAccess.entries()) {
    const { x, z, ux, uz, width } = gate
    const cuts = mouths.filter(([a, b]) => Math.hypot(a - x, b - z) < 5)
    assert.ok(cuts.length <= 1)
    if (cuts.length) {
      served.push(i + 1)
      const [a, b, dx, dz, half] = cuts[0]
      assert.ok(Math.abs((a - x) * ux + (b - z) * uz) < 0.01)
      if (i === 0) assert.equal(half, 1.1)
      else if (i === 4) assert.equal(half, 0.96)
      else assert.ok(Math.abs(-2 * half * (dx * ux + dz * uz) - width) < 0.002)
      // Check the whole return, including the narrow gap between homes 4 and 5.
      for (const [c, d, , , other] of mouths) {
        if (a === c && b === d) continue
        assert.ok(Math.hypot(c - a, d - b) > half + other + 2 * kerbWing)
      }
      for (let j = -40; j <= 40; j++) {
        const u = ((half + kerbWing) * j) / 40
        const px = a + u * dx,
          pz = b + u * dz
        assert.ok(tables.every((t) => Math.hypot(px - t.x, pz - t.z) >= Math.hypot(foot, t.halfWidth) + 0.2))
        for (const [depth, kind] of [
          [-0.035, 1],
          [0.12, 2],
          [0.39, 5],
          [1.36, 5],
        ]) {
          flat.sample(px + dz * depth, pz - dx * depth, hit)
          assert.equal(hit.kind, kind)
        }
      }
    }
    // Follow the private paving right to the actual back of the footway.
    // Measure the step where each wheel hits the road, not at the nominal edge.
    for (const u of [-0.76, 0.76]) {
      const kinds: number[] = []
      let previous = 0.135
      for (let k = 0; k <= 500; k++) {
        const a = x + ux * u + (uz * k) / 100,
          b = z + uz * u - (ux * k) / 100
        const y = flat.sample(a, b, hit)
        if (kinds.at(-1) !== hit.kind) kinds.push(hit.kind)
        if (hit.kind === 0) assert.ok(inAzoteaPaving(a, b))
        if (hit.kind === 1) {
          if (cuts.length) {
            const [cx, cz, dx, dz, half] = cuts[0]
            assert.ok(half - Math.abs((a - cx) * dx + (b - cz) * dz) > 0.19)
            assert.ok(previous >= 0.014 && previous < 0.022)
          } else assert.equal(previous, 0.135)
          break
        }
        assert.ok(Math.abs(previous - y) < 0.002)
        previous = y
      }
      assert.deepEqual(kinds, [0, 5, 2, 1])
    }
  }
  assert.deepEqual(served, [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13])
})

function checkFeet([x, z, dx, dz, half]: number[], wing = kerbWing) {
  const hit = { kind: 0 }
  // Use the same stance offsets and height limit as the residential walks.
  for (let j = -80; j <= 80; j++) {
    const u = ((half + wing) * j) / 80
    for (const depth of [0.8, 1, 1.2]) {
      const a = x + dx * u + dz * depth,
        b = z + dz * u - dx * depth
      const centre = streets.surface(a, b)
      for (const step of [-0.42, 0, 0.42])
        for (const side of [-0.17, 0.17]) {
          const y = streets.index!.sample(a + dx * step + dz * side, b + dz * step - dx * side, hit)
          assert.equal(hit.kind, 5)
          assert.ok(Math.abs(y - centre) < 0.05)
        }
    }
  }
}

test('the Calle 13 turning head has one continuous ramp through the open jambs', () => {
  const solids: Solid[] = []
  const gate = layout(solids).find(
    (p) => p.gate?.open && Math.hypot(p.gate.x + 1042.42, p.gate.z - 1497.05) < 0.1,
  )?.gate
  assert.ok(gate)
  const cuts = mouths.filter(([x, z]) => Math.hypot(x - gate.x, z - gate.z) < 10)
  assert.equal(cuts.length, 1)
  const [x, z, , , , ...wall] = cuts[0]
  assert.equal(streets.nearest(x, z)!.segment.road.name, 'Calle 13')
  assert.ok(wall.length >= 6)
  const hit = { kind: 0 }
  let previous = 0.135
  for (let i = 2; i < wall.length; i += 2) {
    const ax = wall[i - 2],
      az = wall[i - 1],
      vx = wall[i] - ax,
      vz = wall[i + 1] - az
    const length = Math.hypot(vx, vz),
      dx = vx / length,
      dz = vz / length
    checkFeet([ax + vx / 2, az + vz / 2, dx, dz, length / 2], 0)
    const n = Math.ceil(length * 50)
    for (let j = 0; j <= n; j++) {
      const a = ax + (vx * j) / n,
        b = az + (vz * j) / n
      // Inside by 1 mm to disambiguate shared edges on the compiled cap.
      const y = flat.sample(a + dz * 0.001, b - dx * 0.001, hit)
      assert.equal(hit.kind, 2)
      assert.equal(flat.sample(a - dz * 0.01, b + dx * 0.01), 0)
      assert.equal(flat.sample(a + dz * 1.36, b - dx * 1.36), 0.135)
      const u = (a - gate.x) * gate.ux + (b - gate.z) * gate.uz
      if (Math.abs(u) < 1.89) assert.ok(Math.abs(y - 0.018) < 0.0002)
      assert.ok(Math.abs(y - previous) < 0.0013)
      previous = y
    }
  }
  assert.equal(previous, 0.135)

  const car = new Collision(streets)
  car.add(solids)
  const yaw = Math.atan2(-gate.uz, gate.ux)
  for (let j = -200; j <= 320; j++) {
    const [x, , z] = gatePoint(gate, 0, 0, j / 100)
    assert.ok(car.clear({ x, z, yaw }))
  }
  for (const track of [-1.9, -0.95, -0.76, 0, 0.76, 0.95, 1.9]) {
    const kinds: number[] = []
    let last = 0.135
    for (let j = 0; j <= 320; j++) {
      const [x, , z] = gatePoint(gate, track, 0, j / 100)
      const y = flat.sample(x, z, hit)
      if (kinds.at(-1) !== hit.kind) kinds.push(hit.kind)
      if (hit.kind === 1) {
        assert.ok(last > 0.017 && last < 0.02)
        break
      }
      assert.ok(Math.abs(y - last) < 0.001)
      last = y
    }
    assert.deepEqual(kinds, [0, 5, 2, 1])
  }
})

test('the narrow Azotea returns keep both planted feet on the walk at the bends', () => {
  for (const number of [1, 5]) {
    const gate = enclosureAccess[number - 1]
    checkFeet(mouths.find(([a, b]) => Math.hypot(a - gate.x, b - gate.z) < 5)!)
  }
})

test('the four new gates meet clear kerb cuts on the actual driveway axes', () => {
  const sites = urbanLayout(streets).sites
  const hit = { kind: 0 }
  // Use the wall stations in esquina, seto, sur and norte independently
  // of the jamb surveys in the baker. Positive d points into the road.
  const south = walls([southPlot[2] - 1.01, southPlot[3] + 0.98, southPlot[0] - 0.91, southPlot[1] + 0.4], 4)[0]
  const north = walls([-946.53, 1029.46, -925.56, 1054.99], 4)[0]
  const station = (s: Side, [x, z]: number[]) => (x - s.x) * s.ux + (z - s.z) * s.uz
  const drives = [
    { wall: walls(esquinaFront, 4)[2], u: 2.925, sign: -1, road: 'Calle 8' },
    { wall: walls(seto.plot, 4)[1], u: 17.47, sign: 1, road: 'Calle 7C' },
    { wall: south, u: station(south, works[0].gate), sign: -1, road: 'Calle 7' },
    { wall: north, u: station(north, works[1].gate) - 1.04, sign: 1, road: 'Calle 7' },
  ]
  for (const { wall, u, sign, road } of drives) {
    const [x, , z] = at(wall, u, 0, 0)
    const cuts = mouths.filter(([a, b]) => Math.hypot(a - x, b - z) < 5)
    assert.equal(cuts.length, 1, road)
    const [a, b, dx, dz, half] = cuts[0]
    assert.equal(streets.nearest(a, b)!.segment.road.name, road)
    for (const other of mouths)
      if (other !== cuts[0]) assert.ok(Math.hypot(other[0] - a, other[1] - b) > half + other[4] + 2 * kerbWing)
    for (const p of sites) {
      if (Math.abs((p.x - a) * dz - (p.z - b) * dx) > 1.7) continue
      assert.ok(Math.abs((p.x - a) * dx + (p.z - b) * dz) > half + kerbWing + 0.23)
    }
    checkFeet(cuts[0])
    // Also check a square approach at the open delivery gate on Calle 7C.
    for (const slope of road === 'Calle 7C' ? [0.57, 0] : [0]) {
      const n = Math.hypot(1, slope)
      for (const track of [-0.95, -0.76, 0, 0.76, 0.95]) {
        const kinds: number[] = []
        let previous = 0.135
        for (let i = 0; i <= 400; i++) {
          const d = i / 100
          const [px, , pz] = at(wall, u + (track + slope * d) / n, 0, (sign * (d - track * slope)) / n)
          const y = flat.sample(px, pz, hit)
          if (kinds.at(-1) !== hit.kind) kinds.push(hit.kind)
          if (hit.kind === 1) {
            assert.ok(previous >= 0.014 && previous < 0.022)
            const along = (px - a) * dx + (pz - b) * dz
            assert.ok(Math.abs(along) < half - 0.19)
            if (track === 0 && (road !== 'Calle 7C' || slope)) assert.ok(Math.abs(along) < 0.02)
            break
          }
          assert.ok(Math.abs(previous - y) < 0.002)
          previous = y
        }
        assert.deepEqual(kinds, [0, 5, 2, 1])
      }
    }
  }
})

test('Azotea 9 retains a full kerb because even a wheel-width return would enter the raised crossing', () => {
  const { x, z, ux, uz } = enclosureAccess[8]
  const hit = { kind: 0 }
  // Find the actual cap on the table side. Only 0.99 m beyond the wheel
  // is clear of the table, short of the required 1.95 m return.
  function cap(u: number) {
    const a = x + ux * u,
      b = z + uz * u
    let lo = 0,
      hi = 5
    for (let j = 0; j < 16; j++) {
      const d = (lo + hi) / 2
      flat.sample(a + uz * d, b - ux * d, hit)
      if (hit.kind === 1) hi = d
      else lo = d
    }
    const px = a + uz * lo,
      pz = b - ux * lo
    assert.equal(flat.sample(px, pz, hit), 0.135)
    assert.equal(hit.kind, 2)
    return Math.min(...tables.map((t) => Math.hypot(px - t.x, pz - t.z) - Math.hypot(foot, t.halfWidth) - 0.2))
  }
  assert.ok(cap(0.76) > 0)
  assert.ok(cap(0.76 + kerbWing) < -0.6)
})

test('the adjacent drives on Calle 14 share one continuous dropped kerb', () => {
  const cuts = mouths.filter(([x, z]) => Math.hypot(x + 1469.7, z - 989.7) < 8)
  assert.equal(cuts.length, 1)
  const [x, z, dx, dz, half] = cuts[0]
  assert.ok(half > 6.4 && half < 6.6)
  for (let u = -6.4; u <= 6.4; u += 0.05) {
    const y = flat.sample(x + u * dx + 0.06 * dz, z + u * dz - 0.06 * dx)
    assert.ok(Math.abs(y - 0.0234) < 0.00001)
  }
})

test('both wheel tracks cross the through plot without the original 135 mm step', () => {
  for (const [edge, v, side] of [
    [6.205, -5.84, 1],
    [-42, -6.915, -1],
  ]) {
    for (const offset of [-0.76, 0.76]) {
      let previous = 0
      for (let i = -30; i <= 155; i++) {
        const p = world(edge - side * i * 0.01, v + offset)
        const y = flat.sample(p.x, p.z)
        assert.ok(Math.abs(y - previous) < 0.022)
        previous = y
      }
      assert.equal(previous, 0.135)
    }
  }
})

test('streamed caps, walls and ramps agree with contact heights and retain the original asphalt', (t) => {
  let checked = 0,
    lips = 0,
    extra = 0
  for (let h = 0; h < ground.length; h += 4 + (ground[h + 2] + ground[h + 3]) * 3) {
    const x = ground[h],
      z = ground[h + 1]
    if (
      !mouths.some(([a, b, , , half]) => {
        const reach = half + kerbWing + 1.3
        return a >= x - reach && a < x + TILE + reach && b >= z - reach && b < z + TILE + reach
      })
    )
      continue
    const { position: p, kind, coords, elements: e } = groundTile(streets, ground, h)
    assert.ok(kind.length < 65536)
    extra += e.length / 3 - ground[h + 3]
    const start = h + 4 + 3 * ground[h + 2]
    const roads: number[] = []
    const base = new Map<string, number>()
    const top = new Map<string, number>()
    for (let i = 0; i < e.length; i += 3) {
      const a = e[i],
        b = e[i + 1],
        c = e[i + 2],
        k = kind[a] & 15
      if (k === 1) roads.push(a, b, c)
      if (k === 11) {
        for (const j of [a, b, c]) {
          const wall = coords[2 * j + 1] === 0 ? base : top
          wall.set(p[3 * j] + ',' + p[3 * j + 2], p[3 * j + 1])
        }
      }
      if (k !== 2 && k !== 5) continue
      const cx = (p[3 * a] + p[3 * b] + p[3 * c]) / 3,
        cy = (p[3 * a + 1] + p[3 * b + 1] + p[3 * c + 1]) / 3,
        cz = (p[3 * a + 2] + p[3 * b + 2] + p[3 * c + 2]) / 3
      assert.ok(Math.abs(streets.surface(cx, cz) - cy) < 0.0002)
      checked++
    }
    // Vertical faces are excluded from the contact index. Verify the
    // simulated lip also exists between coincident pairs of wall vertices.
    for (const [key, y] of top) {
      const step = y - base.get(key)!
      assert.ok(step > 0.014 && step < 0.136)
      if (step < 0.022) lips++
    }
    const expected: number[] = []
    for (let i = start; i < start + ground[h + 3] * 3; i += 3) {
      if (ground[h + 6 + ground[i] * 3] === 1) expected.push(ground[i], ground[i + 1], ground[i + 2])
    }
    assert.deepEqual(roads, expected)
  }
  assert.ok(lips >= 2 * mouths.length)
  assert.ok(extra > 0 && extra < 60 * mouths.length)
  t.diagnostic(
    `${mouths.length} driveways, ${lips} lowered wall pairs, ${checked} triangles checked, ${extra} extra`,
  )
})
