import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { wardrobe } from '../src/people/figures.ts'
import { arm, Cast, head, leg } from '../src/people/mesh.ts'
import { animate } from '../src/people/pose.ts'
import { travel, travellers } from '../src/people/routes.ts'

const cast = new Cast()
const bones = Array.from({ length: 17 }, () => new Matrix4())
cast.joint = (id, transform) => bones[id].copy(transform)

test('Calle 16 and beach walkers roll over planted soles without sliding with the pelvis', (t) => {
  const world = new Matrix4(),
    v = new Vector3()
  const residents = travellers([]).filter(
    (a) => a.path.nodes[0].z > 1800 || (a.singleFile && [0.44, 0.28].includes(a.seed)),
  )
  assert.ok(residents.some((a) => a.mode === 'jog') && residents.some((a) => a.path.turnRadius))
  let worst = 0
  for (const resident of residents) {
    const actor = { ...resident, ...wardrobe(resident) }
    const { scale, girth, mode, style, seed } = actor
    const anchors: (Vector3 | undefined)[] = []
    let contacts = 0
    // Keep the actual route wander but isolate foot motion on level ground.
    for (let frame = 0; frame < 240; frame++) {
      const time = frame / 60,
        point = travel(actor, time)
      world
        .makeRotationY(point.yaw)
        .scale(v.set(scale * girth, scale, scale))
        .setPosition(point.x, 0, point.z)
      animate(cast, mode, style, seed, point.distance / scale, time, 0, point.turning, false, actor, point)
      for (let k = 0; k < 4; k++) {
        v.set(0, -0.081, k % 2 ? 0.074 : -0.198)
          .applyMatrix4(bones[leg + 2 + (k >> 1) * 3])
          .applyMatrix4(world)
        assert.ok(v.y >= -0.001)
        if (v.y > 0.001) {
          anchors[k] = undefined
          continue
        }
        const anchor = (anchors[k] ??= v.clone())
        worst = Math.max(worst, anchor.distanceTo(v))
        contacts++
      }
    }
    assert.ok(contacts > (mode === 'jog' ? 155 : 320))
  }
  t.diagnostic('Worst stance drift ' + (1000 * worst).toFixed(1) + ' mm')
  assert.ok(worst < 0.012)
})

test('runners glance briefly, relax their arms between efforts and reproduce a pose after a seek', () => {
  const runner = travellers([]).find((a) => a.mode === 'jog' && a.seed === 0.28)!
  const { style, scale } = wardrobe(runner)
  function sample(time: number) {
    const point = travel(runner, time)
    animate(cast, runner.mode, style, runner.seed, point.distance / scale, time, 0, 0)
  }
  sample(2)
  const before = bones.map((m) => m.clone())
  let ahead = 0,
    peak = 0,
    previous = 0,
    minFlex = Infinity,
    maxFlex = -Infinity
  const pitch = (id: number) => Math.atan2(bones[id].elements[6], bones[id].elements[5])
  for (let i = 0; i < 600; i++) {
    sample(i / 30)
    const yaw = Math.atan2(bones[head].elements[8], bones[head].elements[10])
    if (i) assert.ok(Math.abs(yaw - previous) < 0.05)
    previous = yaw
    if (Math.abs(yaw) < 0.035) ahead++
    peak = Math.max(peak, Math.abs(yaw))
    const flex = pitch(arm + 1) - pitch(arm)
    minFlex = Math.min(minFlex, flex)
    maxFlex = Math.max(maxFlex, flex)
  }
  assert.ok(ahead > 360 && peak > 0.1 && peak < 0.25)
  assert.ok(minFlex > 1.1 && maxFlex < 1.9 && maxFlex - minFlex > 0.2)
  sample(2)
  assert.deepEqual(bones, before)
})
