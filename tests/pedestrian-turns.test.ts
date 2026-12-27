import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Matrix4, Vector3 } from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { clamp } from '../src/math.ts'
import { wardrobe } from '../src/people/figures.ts'
import { Cast, leg } from '../src/people/mesh.ts'
import { animate } from '../src/people/pose.ts'
import { paths, travel, travellers } from '../src/people/routes.ts'

test('resident heels and toes stay planted through both pavement reversals', (t) => {
  const { streets } = loadMap()
  const cast = new Cast()
  const bones = Array.from({ length: 17 }, () => new Matrix4())
  cast.joint = (id, transform) => bones[id].copy(transform)
  const world = new Matrix4(),
    euler = new Euler(),
    v = new Vector3()
  const residents = travellers(paths(streets)).filter((a) => a.path.verge)
  assert.ok(residents.some((a) => a.mode === 'jog') && residents.some((a) => a.mode === 'walk'))
  let worst = 0
  for (const resident of residents) {
    const actor = { ...resident, ...wardrobe(resident) }
    const { scale, girth, speed, seed, mode, path, offset, style } = actor
    // The resident returns last 1.35 s. Cover both ends at 60 Hz,
    // including the small phase variation in travel().
    const half = path.length / speed + 1.35
    for (let i = 0; i < 2; i++) {
      const start = (path.length - offset) / speed + i * half
      const planted: (Vector3 | undefined)[] = []
      let contacts = 0
      for (let frame = -24; frame < 108; frame++) {
        const time = start + frame / 60
        const point = travel(actor, time)
        const { x, z, yaw, distance, turning } = point
        const a = -Math.sin(yaw) * 0.352 * scale,
          b = -Math.cos(yaw) * 0.352 * scale
        const grade = clamp(
          (streets.surface(x + a, z + b) - streets.surface(x - a, z - b)) / (0.704 * scale),
          -0.28,
          0.28,
        )
        world
          .makeRotationFromEuler(euler.set(0, yaw, turning * 0.033, 'YXZ'))
          .scale(v.set(scale * girth, scale, scale))
          .setPosition(x, streets.surface(x, z), z)
        animate(cast, mode, style, seed, distance / scale, time, grade, turning, false, actor, point, streets)
        if (turning < 0.01) continue
        let grounded = false
        for (let k = 0; k < 4; k++) {
          const foot = bones[leg + 2 + (k >> 1) * 3]
          v.set(0, -0.081, k % 2 ? 0.074 : -0.198)
            .applyMatrix4(foot)
            .applyMatrix4(world)
          const height = v.y - streets.surface(v.x, v.z)
          assert.ok(height > -0.026)
          if (Math.abs(height) > 0.005) {
            planted[k] = undefined
            continue
          }
          grounded = true
          const anchor = (planted[k] ??= v.clone())
          const slide = Math.hypot(v.x - anchor.x, v.z - anchor.z)
          worst = Math.max(worst, slide)
          assert.ok(slide < 0.03, `${mode} slid ${slide} m at ${x},${z}`)
        }
        if (grounded) contacts++
      }
      assert.ok(contacts > (mode === 'walk' ? 58 : 24), 'the stride must retain ground contact')
    }
  }
  t.diagnostic(`${residents.length} residents, worst planted drift ${(worst * 1000).toFixed(1)} mm`)
})
