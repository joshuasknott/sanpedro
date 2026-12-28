import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshPhongMaterial, ShaderLib, Texture, type WebGLRenderer } from 'three'
import { poolProbes, surveyWater } from '../src/estates/glints.ts'
import { pools } from '../src/estates/pools.ts'
import { inside } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

type Probe = ReturnType<typeof poolProbes>[number]

// Regenerate the shader's occupancy bits from the same Float32 site data
// that reaches the water. A candidate at a corner or outside the ring fails.
function atWall(view: Probe, dx: number, dz: number) {
  const x = Math.fround(Math.fround(view.x) + Math.fround(dx))
  const z = Math.fround(Math.fround(view.z) + Math.fround(dz))
  const { ring } = view.pool
  if (
    !inside(
      x,
      z,
      ring.flatMap((p) => [p.x, p.z]),
    )
  )
    return false
  let nearest = Infinity,
    along = 0
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length]
    const u = b.x - a.x,
      v = b.z - a.z
    const t = Math.min(1, Math.max(0, ((x - a.x) * u + (z - a.z) * v) / (u * u + v * v)))
    const distance = Math.hypot(x - a.x - u * t, z - a.z - v * t)
    if (distance < nearest) {
      nearest = distance
      along = t
    }
  }
  return nearest >= 0.2 && nearest <= 0.63 && along >= 0.08 && along <= 0.92
}

test('submerged lights sit against surveyed walls and leave the majority of pools dark', () => {
  const material = new MeshPhongMaterial()
  const shader = { ...ShaderLib.phong, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0]
  surveyWater(material, new Texture(), { value: 0 }, { value: 0 })
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  const { fragmentShader } = shader
  const baked = Uint32Array.from([...fragmentShader.matchAll(/0x([0-9a-f]{8})u/g)], (m) => parseInt(m[1], 16))
  const expected = new Uint32Array(16)
  const views = poolProbes(pools(loadStreets(), []))
  // The basin at the end of the channel gets its own second fitting.
  for (const [dx, dz] of [
    [-5.891, -7.948],
    [4.594, 1.641],
  ]) {
    assert.ok(fragmentShader.includes(`vec2(${dx},${dz})`))
    assert.ok(atWall(views[0], dx, dz))
  }
  expected[0] = 1
  let lit = 1
  // Skip the other four individually measured basins, small plunge pools
  // and large communal sites. Each remaining house has one candidate.
  for (const [slot, view] of views.entries()) {
    if (slot < 5 || view.radius < 3.75 || view.radius > 15) continue
    const span = Math.fround(1.25 * Math.fround(view.radius))
    const offset = (stride: number) => (((slot * stride) % 1024) / 1024 - 0.5) * span
    if (!atWall(view, offset(739), offset(489))) continue
    expected[slot >> 5] |= 1 << (slot & 31)
    lit++
  }
  assert.deepEqual(baked, expected)
  assert.ok(lit > 1 && lit < views.length / 5)
})
