import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { createOverpass } from '../src/centro/overpass-walk.ts'
import { overpass } from '../src/centro/overpass.ts'
import { Collision } from '../src/game/collision.ts'
import { distance, mix, type Point } from '../src/math.ts'
import { colorMaterial } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { deck, step, line, solids } = createOverpass(streets.surface)
const physics = new Collision(streets)
physics.add(solids)
const ground = (p: Point) => streets.surface(p.x, p.z)
const between = (a: Point, b: Point, t: number) => ({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) })

test('walk both ways between the ground anchors without losing the deck at an early turn', () => {
  for (const path of [line, line.toReversed()]) {
    for (const tolerance of [0.01, 0.65]) {
      let p = path[0],
        height: number | undefined,
        transitions = 0
      for (const q of path.slice(1)) {
        let steps = 0
        while (distance(p, q) > tolerance) {
          assert.ok(++steps < 1500, 'Stuck at ' + JSON.stringify(p))
          const next = between(p, q, Math.min(1, 0.05 / distance(p, q)))
          const before = height ?? ground(p)
          const y = step(p, next, before)
          assert.ok(Math.abs((y ?? ground(next)) - before) < 0.12)
          if ((height === undefined) !== (y === undefined)) transitions++
          if (y === undefined) assert.ok(!physics.test(next.x, next.z, 0.31))
          else assert.equal(y, deck(next))
          height = y
          p = next
        }
      }
      assert.equal(transitions, 2)
      assert.equal(height, undefined)
    }
  }
})

test('the road remains open below the span and a low ramp cannot be boarded from the side', () => {
  for (const p of solids) assert.ok(streets.nearest(p.x, p.z)!.edge > p.r)
  const a = line[3],
    b = line[4]
  for (let i = 1; i < 20; i++) {
    const p = between(a, b, i / 20)
    const next = { x: p.x + 0.08, z: p.z }
    const original = { ...next }
    assert.equal(step(p, next, ground(p)), undefined)
    assert.deepEqual(next, original)
    assert.ok(!physics.test(p.x, p.z, 0.31))
  }
  for (const path of [line, line.toReversed()]) {
    const [a, b] = path.slice(1, 3)
    const length = distance(a, b)
    const p = between(a, b, 0.5 / length)
    const side = (v: number) => ({ x: p.x - (v * (b.z - a.z)) / length, z: p.z + (v * (b.x - a.x)) / length })
    for (const s of [-1, 1]) {
      const previous = side(s * 1.04)
      const next = side(s * 0.96)
      assert.ok(physics.test(next.x, next.z, 0.31))
      assert.equal(step(previous, next, ground(previous)), undefined)
    }
    const low = between(a, b, 0.1)
    assert.ok(physics.test(low.x, low.z, 0.31))
  }
})

test('the inner guard keeps the walker on the correct flight even near the level switchback', () => {
  const a = between(line[5], line[4], 0.04)
  const b = between(line[6], line[7], 0.03)
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    const next = { ...to }
    const y = step(from, next, deck(from)!)
    assert.ok(y !== undefined && Math.abs(y - deck(from)!) < 0.05)
    assert.ok(distance(from, next) < 0.8)
    assert.ok(distance(from, next) > 0.45)
    assert.ok(step(next, { ...from }, y) !== undefined)
  }
})

test('the visible slab follows the walk surface, including both paved ground approaches', () => {
  const { root } = overpass(streets.surface, colorMaterial())
  assert.equal(root.children.length, 2)
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    const n = Math.ceil(distance(a, b) / 0.8)
    for (let j = 0; j < n; j++) {
      const p = between(a, b, (j + 0.5) / n)
      const y = deck(p) ?? ground(p)
      down.ray.origin.set(p.x, y + 0.2, p.z)
      const hit = down.intersectObject(root)[0]
      assert.ok(hit && Math.abs(hit.point.y - y) < 0.03)
    }
  }
})

test('the main girders clear all carriageways', () => {
  const { root } = overpass(streets.surface, colorMaterial())
  const up = new Raycaster(new Vector3(), new Vector3(0, 1, 0))
  const a = line[3],
    b = line[4],
    length = distance(a, b)
  for (let i = 2; i < length - 2; i++) {
    const p = between(a, b, i / length)
    for (const side of [-0.46, 0.46]) {
      const x = p.x - (side * (b.z - a.z)) / length,
        z = p.z + (side * (b.x - a.x)) / length
      up.ray.origin.set(x, streets.surface(x, z), z)
      const underside = up.intersectObject(root)[0]
      assert.ok(underside && underside.distance > 5.4)
    }
  }
})
