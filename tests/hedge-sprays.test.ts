import assert from 'node:assert/strict'
import test from 'node:test'
import { geometry } from '../src/trees/geometry.ts'
import { hedgeSprays } from '../src/trees/hedge.ts'
import type { Planting } from '../src/trees/planting.ts'

const green: Planting = { kind: 'hedge', x: -1417.3, z: 978.27, yaw: 1.6, tone: 0.45, width: 0.57, height: 4.58 }

test('clipped hedges keep their centre, envelope and uninterrupted cover at both detail levels', () => {
  for (const level of [0, 1] as const) {
    const shape = geometry('hedge', level)
    shape.computeBoundingBox()
    const top = shape.boundingBox!.max.y
    const bottom = shape.boundingBox!.min.y
    for (const width of [0.32, 0.57, 0.86, 1.31]) {
      const plant = { ...green, width }
      const sprays: (Planting & { lift?: number })[] = []
      hedgeSprays(plant, (p) => sprays.push(p))
      assert.ok(sprays.length >= 2 && sprays.length <= 7)
      let covered = 0
      for (const part of sprays) {
        assert.equal(part.kind, plant.kind)
        assert.equal(part.x, plant.x)
        assert.equal(part.z, plant.z)
        assert.ok(part.width <= plant.width)
        assert.ok(part.height < 3.4 * part.width)
        const lift = part.lift ?? 0
        assert.ok(lift + bottom * part.height < covered)
        covered = Math.max(covered, lift + top * part.height)
      }
      assert.ok(Math.abs(covered - top * plant.height) < 0.00001)
      assert.equal(sprays.at(-1)!.yaw, plant.yaw)
      assert.equal(sprays.at(-1)!.width, plant.width)
    }
  }
})

test('ground cover and broad plants keep their original single mesh', () => {
  for (const plant of [
    { ...green, width: 1.9 },
    { ...green, height: 1.2 },
    { ...green, kind: 'oleander' as const, height: 1.07 },
  ]) {
    const parts: Planting[] = []
    hedgeSprays(plant, (p) => parts.push(p))
    assert.deepEqual(parts, [plant])
  }
})

test('narrow flowering screens keep the original bloom at its surveyed height', () => {
  for (const kind of ['oleander', 'bougainvillea'] as const) {
    const source = { ...green, kind, width: 0.54, height: kind === 'oleander' ? 2.09 : 1.64 }
    const parts: (Planting & { lift?: number })[] = []
    hedgeSprays(source, (p) => parts.push(p))
    assert.ok(parts.length > 1)
    assert.ok(parts.slice(0, -1).every((p) => p.kind === 'hedge'))
    const top = parts.at(-1)!
    assert.equal(top.kind, kind)
    for (const i of [0, 1] as const) {
      const shape = geometry(kind, i)
      shape.computeBoundingBox()
      assert.ok(Math.abs((source.height - top.height) * shape.boundingBox!.max.y - top.lift!) < 1e-5)
    }
  }
})
