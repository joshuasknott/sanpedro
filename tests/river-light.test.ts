import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { waterEdges } from '../src/game/water.ts'
import { createLie } from '../src/links/lie.ts'
import { shoreTexture } from '../src/mouth/margins.ts'
import { riverProbes } from '../src/mouth/survey.ts'
import { data, loadStreets } from './fixture.ts'

test('Guadalmina panoramas follow the channel at a constant interval above the water', () => {
  const streets = loadStreets()
  const lie = createLie(new Uint8Array(data('fairways.bin')).buffer, streets)
  assert.ok(riverProbes.length >= 2)
  for (const [i, probe] of riverProbes.entries()) {
    const { x, z, slope, radius } = probe
    assert.equal(z, riverProbes[0].z + i * (riverProbes[1].z - riverProbes[0].z))
    assert.ok(Number.isFinite(slope) && radius > 0 && radius < 25)
    const bed = lie(x, z)
    assert.equal(bed.kind, 8, 'station ' + i + ' must lie inside flowing water')
    const eye = streets.surface(x, z) + 0.37
    assert.ok(eye - bed.y > 0.28 && eye - bed.y < 0.45)
  }
})

test('the day and night atlas contains one 360 by 60 degree panorama per station and light', () => {
  const a = readFileSync(new URL('../public/art/river.webp', import.meta.url))
  assert.equal(a.toString('ascii', 8, 12), 'WEBP')
  const extended = a.toString('ascii', 12, 16) === 'VP8X'
  const w = extended ? a.readUIntLE(24, 3) + 1 : a.readUInt16LE(26) & 16383
  const h = extended ? a.readUIntLE(27, 3) + 1 : a.readUInt16LE(28) & 16383
  assert.equal(w, 768)
  assert.equal(h, (w / 6) * 2 * riverProbes.length)
})

test('shallows follow every collision edge of the spit and ignore internal tile seams', () => {
  const river = new Uint8Array(data('fairways.bin')).buffer
  const edges = waterEdges(river)
  const { image } = shoreTexture(river)
  const read = (x: number, z: number) => {
    const ix = Math.floor(((x + 1584) * image.width) / 100)
    const iz = Math.floor(((z - 2010) * image.height) / 200)
    return (image.data[ix + image.width * iz] * 5) / 255
  }
  let checked = 0
  for (let i = 0; i < edges.length; i += 4) {
    const x = (edges[i] + edges[i + 2]) * 0.5,
      z = (edges[i + 1] + edges[i + 3]) * 0.5
    if (x < -1576 || x > -1484 || z < 2080 || z > 2206) continue
    // Nearest texel is at most half a diagonal from the waterline.
    assert.ok(read(x, z) <= 0.24)
    checked++
  }
  assert.ok(checked > 90)
  assert.equal(read(-1540, 2091), 5)
  assert.equal(read(-1530, 2120), 5)
})
