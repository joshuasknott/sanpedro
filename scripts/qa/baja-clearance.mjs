// node --experimental-strip-types scripts/qa/baja-clearance.mjs
// Static, ground-level clearance in the live development layout. No renderer,
// saved obstacle dump or traffic simulation. Append --walk for real steering
// to the beach from Calle 16 and back, plus the existing Baja guided trips.
import { readFileSync } from 'node:fs'
import { MeshLambertMaterial, Texture } from 'three'
import { loadMap } from '../map/placements.ts'
import { searchPlaces } from '../../src/game/places.ts'
import { Session } from '../../src/game/session.ts'
import { bajaWalk, followTrail } from './baja-walk.ts'
import { coastalPaths } from '../../src/game/paths/index.ts'
import { aisle, gate, parkingPoint } from '../../src/parque/parkingSite.ts'
import { addWater } from '../../src/game/water.ts'
import { parking } from '../../src/traffic/parking.ts'
import { layout } from '../../src/roads/layout.ts'
import { urbanLayout } from '../../src/urban/layout.ts'
import { plantings } from '../../src/trees/planting.ts'
import { Track, shift } from '../../src/roads/path.ts'
import { heading, distance } from '../../src/math.ts'
import { createCoast } from '../../src/coast/index.ts'
import { createEstates } from '../../src/estates/index.ts'
import { createGolf } from '../../src/golf/index.ts'
import { createHeritage } from '../../src/heritage/index.ts'
import { createPlaces } from '../../src/places/index.ts'
import { createCentro } from '../../src/centro/index.ts'
import { createIngenio } from '../../src/ingenio/index.ts'
import { createFabrica } from '../../src/fabrica/index.ts'
import { createSanLuis } from '../../src/sanluis/index.ts'
import { createPueblo } from '../../src/pueblo/index.ts'
import { createParque } from '../../src/parque/index.ts'
import { createParking } from '../../src/parque/parking.ts'
import { createGrounds } from '../../src/playa/grounds.ts'
import { createLane } from '../../src/playa/lane.ts'
import { createEnclosures } from '../../src/azotea/enclosures.ts'
import { createArcada } from '../../src/arcada/index.ts'
import { createRecent } from '../../src/recent/index.ts'
import { createPatio } from '../../src/patio/index.ts'
import { createPasaje } from '../../src/pasaje/index.ts'
import { createBajada } from '../../src/bajada/index.ts'
import { createBeachfront } from '../../src/beachfront/index.ts'
import { createLitoral } from '../../src/litoral/index.ts'
import { createMouth } from '../../src/mouth/index.ts'
import { createAzahar } from '../../src/azahar/index.ts'

const { streets, ground, projection } = loadMap()
const fairways = Uint8Array.from(readFileSync(new URL('../../public/data/fairways.bin', import.meta.url))).buffer
const game = new Session(streets)
const { physics } = game
const owners = new WeakMap()
function add(label, { solids }) {
  for (const p of solids) owners.set(p, label)
  physics.add(solids)
}
// Session already registered the two bridge systems.
for (const p of game.overpass.solids) owners.set(p, 'overpass')
for (const p of game.crossing.solids) owners.set(p, 'bridge')
add('parked', parking(streets))
const roads = layout(streets, projection.pavedLane)
add('sign', roads)
const urban = urbanLayout(streets)
add('urban', urban)
add('tree', plantings(streets))
// Districts build atlas materials alongside their solids. Ignore drawing only.
const ctx = new Proxy({}, { get: () => () => ctx })
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
try {
  const textures = new Proxy({}, { get: () => new Texture({ width: 512, height: 512 }) })
  const stone = new MeshLambertMaterial()
  add('adelfas', createArcada({ streets }, { stone, facades: stone, flat: stone }))
  add('recent', createRecent({ streets }, { stone, facades: stone, flat: stone }))
  add('azahar', createAzahar({ streets, textures }, game.garden, { value: 0 }))
  for (const create of [
    createCoast,
    createEstates,
    createGolf,
    createHeritage,
    createPlaces,
    createCentro,
    createIngenio,
    createFabrica,
    createSanLuis,
    createPueblo,
    createParque,
    createParking,
    createGrounds,
    createLane,
    createPatio,
    createEnclosures,
    createPasaje,
    createBajada,
    createBeachfront,
    createLitoral,
    createMouth,
  ]) {
    add(create.name, create({ streets, ground, fairways, textures }))
  }
} finally {
  delete globalThis.document
}
addWater(physics, fairways)

const radius = 0.31 // Session's on-foot collision test
const inBaja = (p) => ['Guadalmina Baja', 'Playa de Guadalmina'].includes(streets.district(p))
const round = (n) => +n.toFixed(2)
const location = (p) => [round(p.x), round(p.z)]
const stats = { guides: 0, ways: 0, paths: 0, crossings: 0, roadMetres: 0, lanePoses: 0, footSections: 0 }
const spans = []
function source(p) {
  const label = owners.get(p)
  if (label !== 'urban') return label
  let best
  for (const site of urban.sites) if (!best || distance(site, p) < distance(best, p)) best = site
  return best.kind
}
function cause(p, r) {
  const q = physics.props
    .at(p.x, p.z)
    .filter((o) => distance(o, p) < r + o.r)
    .sort((a, b) => distance(a, p) - a.r - distance(b, p) + b.r)[0]
  return q ? [source(q), ...location(q), round(q.r)] : ['wall/interior/boundary']
}

function report(label, id, side, s, issue) {
  const prev = spans.at(-1)
  if (prev && prev.label === label && prev.id === id && prev.side === side && s >= prev.end && s - prev.end < 0.3)
    prev.end = round(s)
  else spans.push({ label, id, side, start: round(s), end: round(s), ...issue })
}

// Follow connected rows of walker positions along a strip. A lamp on the
// centre line is fine if one can pass it. Constrain lateral steps to 10 cm,
// test links longer than 20 cm in smaller pieces around the outside of bends.
// 2 cm radial guard covers the sagitta of a 20 cm chord at the walker radius.
function clear(p) {
  return !physics.test(p.x, p.z, radius + 0.02, false) && !streets.inBuilding(p.x, p.z)
}
function linked(a, b) {
  if (distance(a, b) <= 0.2) return true
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
  return clear(mid) && linked(a, mid) && linked(mid, b)
}
function walk(label, id, side, length, frame, lo, hi) {
  let seen = false
  const n = Math.max(1, Math.ceil(length / 0.15)),
    m = Math.ceil((hi - lo) / 0.1)
  let prev
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      f = frame(s)
    if (!inBaja(f)) {
      prev = undefined
      continue
    }
    seen = true
    stats.footSections++
    const next = []
    for (let j = 0; j <= m; j++) {
      const p = shift(f, lo + ((hi - lo) * j) / (m || 1))
      if (prev && ![j, j - 1, j + 1].some((k) => prev[k] && linked(prev[k], p))) continue
      // Stay on actual paving along Calle 16, except at the two road mouths.
      if (id === 63225150 && s > 7 && s < length - 7) {
        const hit = {}
        streets.index.sample(p.x, p.z, hit)
        if (![2, 3, 4, 5].includes(hit.kind)) continue
      }
      if (clear(p)) next[j] = p
    }
    if (next.length) prev = next
    else {
      const p = shift(f, (lo + hi) / 2)
      report(label, id, side, s, {
        at: location(p),
        cause: clear(p) ? ['check approach'] : cause(p, radius + 0.02),
      })
      prev = undefined
    }
  }
  return seen
}
for (const r of streets.data.roads) {
  const t = new Track(r)
  const { id, name, rank, one } = r
  const label = name || 'road'
  const n = Math.max(1, Math.ceil(t.length / 0.2))
  let seen = false
  for (let i = 0; i <= n; i++) {
    const s = (i * t.length) / n,
      f = t.tangent(s)
    if (!inBaja(f)) continue
    if (!seen) {
      stats.ways++
      seen = true
    }
    if (i) stats.roadMetres += t.length / n
    for (const dir of one ? [1] : [1, -1])
      for (const offset of t.centres()) {
        const p = shift(f, dir * offset)
        p.yaw = heading(f.dx * dir, f.dz * dir)
        stats.lanePoses++
        if (!physics.clear(p)) {
          const axle = [0, -1.31, 1.31].map((d) => shift(p, 0, d)).find((q) => physics.test(q.x, q.z, 0.91, false))
          report(label, id, 'lane ' + dir * offset, s, { at: location(p), cause: cause(axle ?? p, 0.91) })
        }
      }
  }
  if (!seen || id === -17) continue // chapel walks are beyond the parking rows, below
  // scripts/map/paving.py: the outer edge of Calle 16 is fixed, regardless of road width.
  const width = id === 63225150 ? 4.7 - t.side : [0.7, 1.7, 2.8, 2.2][rank]
  for (const side of [-1, 1])
    walk(label, id, side, t.length, (s) => t.tangent(s, side), t.side + 0.05, t.side + width - 0.05)
}
function line(label, id, p, width) {
  if (p.length < 4) return
  const t = new Track({ p, width })
  if (!walk(label, id, 0, t.length, (s) => t.tangent(s, 1, 0.7), -t.side, t.side)) return
  if (label === 'guide') stats.guides++
  else if (label === 'chapel crossing') stats.crossings++
  else stats.paths++
}
for (const [i, [kind, ...p]] of streets.data.paths.entries()) {
  if (kind === 3) continue // plaza polygons are areas, not routes
  line(['footway', 'cycleway', 'promenade'][kind], i, p, [2.2, 2.44, 6.4][kind] - 0.62)
}
// The guide planner can detour around posts. Check a 70 cm sidestep each way.
for (const [i, p] of coastalPaths.entries()) line('guide', i, p, 1.4)
// The two 2 m walks and the gated crossing sit outside the chapel aisle.
for (const u of [-9, 9]) {
  const a = parkingPoint(-18, aisle + u),
    b = parkingPoint(18, aisle + u)
  line('chapel walk', u, [a.x, a.z, b.x, b.z], 1.38)
}
const a = parkingPoint(gate, aisle - 9),
  b = parkingPoint(gate, aisle + 10.5)
line('chapel crossing', -17, [a.x, a.z, b.x, b.z], 1.38)
// The actual painted stripes can be shifted away from the surveyed node.
// Group consecutive bands and test a straight traverse including both landings.
const groups = []
for (const m of roads.marks) {
  if (m.width !== 0.5 || distance(m.a, m.b) < 1) continue
  const p = shift(m.a, 0, distance(m.a, m.b) / 2)
  const group = groups.at(-1)
  if (group && distance(p, group.at(-1)) < 1.1) group.push(p)
  else groups.push([p])
}
for (const group of groups) {
  if (group.length < 2) continue
  const a = group[0],
    b = group.at(-1),
    span = distance(a, b)
  const f = { ...a, dx: (b.x - a.x) / span, dz: (b.z - a.z) / span }
  const mid = shift(f, 0, span / 2)
  if (!inBaja(mid)) continue
  stats.crossings++

  walk('crossing', stats.crossings, 0, span + 2.4, (s) => shift(f, 0, s - 1.2), -1, 1)
}
stats.roadMetres = Math.round(stats.roadMetres)
// Known ground-level conflicts are local to the ramp lip and the closed hotel
// works. Check their public approaches with --walk. Report new spans elsewhere,
// including new contacts on either of these same paths.
console.log(stats)
if (!stats.ways || !stats.guides || !stats.crossings || !stats.paths) throw Error('Incomplete Baja coverage')
for (const row of spans) {
  const [x, z] = row.at
  const ramp = row.cause[0] === 'overpass' && Math.hypot(x + 1457.35, z - 710.57) < 0.6 && row.end - row.start < 0.7
  const works =
    row.cause[0] === 'createHeritage' && Math.hypot(x + 1374.73, z - 1816.77) < 1 && row.end - row.start < 30
  if (row.label === 'footway' && (ramp || works)) {
    console.log(ramp ? 'Overpass lip' : 'Hotel works', JSON.stringify(row))
  } else {
    console.error('Review', JSON.stringify(row))
    process.exitCode = 1
  }
}

if (process.argv.includes('--walk')) {
  console.log(bajaWalk(game))
  game.title()
  game.roam(0)
  game.exitOrEnter()
  game.navigate(undefined, searchPlaces(streets, 'Hotel Guadalmina')[0])
  console.log(followTrail(game))
  const t = new Track(streets.data.roads.find((r) => r.id === 63225150))
  for (const s of [10, 62, 255, t.length - 16]) {
    game.title()
    game.roam()
    const f = t.tangent(s)
    game.car.place({ ...f, yaw: heading(f.dx, f.dz) })
    game.navigate(0)
    game.exitOrEnter()
    const beach = followTrail(game)
    game.navigate(undefined, game.parkedPin)
    const back = followTrail(game)
    if (!game.carInReach) throw Error('Missed parked car at Calle 16 station ' + s)
    game.exitOrEnter()
    if (game.walking) throw Error('Could not re-enter car')
    console.log('Calle 16', location(f), beach.metres, 'm to beach,', back.metres, 'm back')
  }
}
