import { Mesh } from 'three'
import { Collision } from '../game/collision.ts'
import { distance, type Point } from '../math.ts'
import { Streets } from '../world/town.ts'
import { bridge } from './bridge.ts'
import { churchFront, churchYaw, routes, type Point as Knot } from './sites.ts'
import { createCrossing } from './walk.ts'

// Node-only test in the browser TypeScript project, which has no @types/node.
const { test }: { test(name: string, run: () => void): void } = await import('node:test' as string)
const { readFileSync }: { readFileSync(path: URL): Uint8Array } = await import('node:fs' as string)
const { gunzipSync }: { gunzipSync(data: Uint8Array): Uint8Array } = await import('node:zlib' as string)
const read = (name: string) => readFileSync(new URL('../../public/data/' + name, import.meta.url))
const shorts = (b: Uint8Array) => new Int16Array(b.buffer, b.byteOffset, b.length / 2)
const streets = new Streets(
  JSON.parse(new TextDecoder().decode(read('town.json'))),
  shorts(read('altitude.bin')),
  shorts(gunzipSync(read('surface.bin'))),
)
const { step, solids } = createCrossing(streets.height)
const ground = new Collision(streets)
ground.add(solids)

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

// Read the planked quads independently of the collision code. Only deck panels
// use the timber region of the texture. Split at discontinuous cross sections.
type Board = Point & { y: number; start: Point; end: Point }
const runs: Board[][] = []
const model = bridge(streets.height)
for (const mesh of model.children) {
  if (!(mesh instanceof Mesh)) continue
  const { position: p, uv } = mesh.geometry.attributes
  const middle = (i: number, j: number) => ({ x: (p.getX(i) + p.getX(j)) / 2, z: (p.getZ(i) + p.getZ(j)) / 2 })
  let run: Board[] = []
  for (let i = 0; i < p.count; i++) {
    if (uv.getY(i) >= 0.9) continue
    const start = middle(i, i + 1),
      end = middle(i + 2, i + 3)
    if (!run.length || distance(run.at(-1)!.end, start) > 0.01) {
      run = []
      runs.push(run)
    }
    run.push({ ...middle(i, i + 2), y: (p.getY(i) + p.getY(i + 2)) / 2, start, end })
    i += 3
  }
}

test('both triangles meet on the rendered deck diagonal, including each tread and landing', () => {
  check(runs.length === 8, 'Expected two approaches per side, two common spans and two central paths')
  for (const board of runs.flat()) {
    const next = { x: board.x, z: board.z }
    const y = step(board, next, board.y)
    check(
      y !== undefined && Math.abs(y - board.y) < 0.001 && distance(next, board) < 0.001,
      'Deck differs from rendered board at ' + JSON.stringify(board),
    )
  }
})

function outside([x, z]: Knot, angle: number, dir: number) {
  return { x: x + dir * Math.cos(angle), z: z + dir * Math.sin(angle) }
}

function traverse(path: Point[]) {
  let p = path[0],
    y: number | undefined,
    entered = false,
    exited = false
  for (const target of path.slice(1)) {
    let ticks = 0
    while (distance(p, target) > 0.005) {
      check(++ticks < 100, 'Trapped at ' + JSON.stringify(p))
      const t = Math.min(1, 0.09 / distance(p, target))
      const next = { x: p.x + t * (target.x - p.x), z: p.z + t * (target.z - p.z) }
      const old = y ?? streets.surface(p.x, p.z)
      y = step(p, next, old)
      if (y !== undefined) {
        check(!exited && Math.abs(y - old) < 0.3, 'Height discontinuity at ' + JSON.stringify(next))
        entered = true
      } else {
        check(!ground.test(next.x, next.z, 0.31), 'Blocked entrance or exit at ' + JSON.stringify(next))
        if (entered) {
          check(distance(next, path.at(-1)!) <= 1.1, 'Walked off raised deck at ' + JSON.stringify(next))
          exited = true
        }
      }
      p = next
    }
  }
  check(entered && exited, 'Expected entry from pavement and exit to pavement')
}

test('walk from pavement to pavement via every ramp, stair and fork in both directions', () => {
  const [westSteps, westRamp, westSpan, waves, bypass, eastSpan, eastRamp, eastSteps] = runs
  for (const west of [westSteps, westRamp])
    for (const middle of [waves, bypass])
      for (const east of [eastSteps, eastRamp]) {
        const start =
          west === westSteps ? outside(routes.westSteps[0], -0.812, -1) : outside(routes.westRamp[0], -0.66, -1)
        const end =
          east === eastSteps ? outside(routes.eastSteps[9], -0.64, 1) : outside(routes.eastRamp[5], -0.62, 1)
        const path = [start, ...west, ...westSpan, ...middle, ...eastSpan, ...east, end]
        traverse(path)
        traverse(path.reverse())
      }
})

test('the model’s buried column bases have matching collision discs', () => {
  const feet = new Set<string>()
  for (const mesh of model.children) {
    if (!(mesh instanceof Mesh)) continue
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      // The centres of the bottom caps sit 39 cm below the terrain.
      if (Math.abs(streets.height(x, z) - p.getY(i) - 0.39) > 0.000005) continue
      feet.add(x + ',' + z)
      check(
        solids.some((s) => distance(s, { x, z }) < 0.001 && s.r >= 0.295),
        'Missing footing at ' + [x, z],
      )
    }
  }
  check(feet.size === 80, 'Expected four bases at each of twenty piers')
})

test('the raised rails stop lateral motion and let the walker turn back', () => {
  for (const run of runs)
    for (const side of [-1, 1]) {
      const board = run[Math.floor(run.length / 2)]
      const dx = board.end.x - board.start.x,
        dz = board.end.z - board.start.z
      const k = (side * 0.08) / Math.hypot(dx, dz)
      let p: Point = board,
        y = board.y
      for (let i = 0; i < 65; i++) {
        const t = i < 60 ? k : -k
        const next = { x: p.x + t * dz, z: p.z - t * dx }
        const h = step(p, next, y)
        if (h === undefined) throw new Error('Lost deck at railing')
        y = h
        p = next
        if (i === 59) check(distance(board, p) < 2.6, 'Crossed railing')
      }
      check(distance(board, p) < 2.15, 'Could not back away from railing')
    }
})

test('underpass stays on the street and all solid footprints clear the mapped asphalt', () => {
  let count = 0
  for (const board of runs.flat()) {
    if ((streets.nearest(board.x, board.z)?.edge ?? Infinity) > 0) continue
    const next = { x: board.x, z: board.z }
    const p = { x: board.x - 0.08, z: board.z }
    check(
      step(p, next, streets.surface(p.x, p.z)) === undefined && !distance(next, board),
      'Teleported onto bridge',
    )
    check(!ground.test(next.x, next.z, 0.91), 'Road blocked under deck')
    count++
  }
  check(count > 10, 'Missing underpass samples')
  for (const { x, z, r } of solids) {
    check((streets.nearest(x, z)?.edge ?? Infinity) > r, 'Solid intersects road at ' + [x, z])
  }
  for (const run of [runs[0], runs[1], runs[6], runs[7]]) {
    const p = run[Math.floor(run.length * (run === runs[6] || run === runs[7] ? 0.9 : 0.1))]
    check(!!ground.test(p.x, p.z, 0.31), 'Missing low barrier')
  }
})

test('church walls, closed gates and stair cheeks stop movement, all eight treads are walkable', () => {
  const c = Math.cos(churchYaw),
    s = Math.sin(churchYaw)
  const point = (u: number, v: number) => ({ x: churchFront[0] + c * u + s * v, z: churchFront[1] + c * v - s * u })
  for (const [u, v] of [
    [0, -17],
    [0, -34.5],
    [0, -0.2],
    [9.64, -5],
    [-9.64, -29],
    [8.56, 2],
    [-8.56, 2],
  ]) {
    const p = point(u, v)
    check(!!ground.test(p.x, p.z, 0.31), 'Missing church solid')
  }
  for (let u = -9.6; u < 9.64; u += 0.25)
    for (let v = -34.5; v < -0.2; v += 0.25) {
      const p = point(u, v)
      check(!!ground.test(p.x, p.z, 0.31), 'Gap in church mass at ' + [u, v])
    }
  const lip = point(0, 3.6),
    base = streets.height(lip.x, lip.z) + 0.142
  for (const u of [-7.8, 0, 7.8]) {
    const path = Array.from({ length: 34 }, (_, i) => point(u, 3.74 - 0.1 * i))
    traverse([...path, ...path.toReversed()])
    const gate = point(u, 0.35)
    step(point(u, 0.44), gate, base + 1.28)
    check(distance(gate, point(u, 0.44)) < 0.0001, 'Stepped through closed facade')
    for (let i = 0; i < 8; i++) {
      const p = point(u, 3.4 - i * 0.385)
      const y = step(p, { ...p }, base + i * 0.16)
      check(y !== undefined && Math.abs(y - base - (i + 1) * 0.16) < 0.001, 'Wrong church tread height')
    }
  }
})
