import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3, type InstancedMesh } from 'three'
import { gulls } from '../src/people/gulls.ts'
import { Cast } from '../src/people/mesh.ts'
import { stations } from '../src/skim/round.ts'
import { sampleSea } from '../src/world/waves.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const sea = sampleSea(streets)
const throws = stations(streets)

// Inspect the instanced transforms and joint poses sent to the renderer.
function scene() {
  const cast = new Cast()
  const update = gulls(cast, streets)
  const mesh = cast.root.getObjectByName('Gaviotas de orilla') as InstancedMesh
  const high = cast.root.getObjectByName('Gaviotas') as InstancedMesh
  assert.equal(cast.root.children.length, 2)
  const { part, position } = mesh.geometry.attributes
  const poses: Matrix4[][] = []
  const joint = cast.joint.bind(cast)
  cast.joint = (id, m) => {
    joint(id, m)
    if (mesh.count) (poses[mesh.count - 1] ??= [])[id] = m.clone()
  }
  return (x: number, z: number, t: number) => {
    poses.length = 0
    cast.begin()
    update(x, z, t, 290)
    cast.end()
    assert.ok(high.visible && high.count > 0)
    return poses.map((bones, index) => {
      const root = new Matrix4()
      mesh.getMatrixAt(index, root)
      const centre = new Vector3().setFromMatrixPosition(root)
      const feet: Vector3[][] = [[], []]
      let span = 0,
        bill = Infinity
      for (let i = 0; i < part.count; i++) {
        const id = part.getX(i)
        const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(bones[id])
        if (id >= 1 && id <= 4) span = Math.max(span, 2 * Math.abs(p.x) * root.getMaxScaleOnAxis())
        p.applyMatrix4(root)
        if (id === 6) feet[Number(position.getX(i) > 0)].push(p)
        if (id === 5 && part.getY(i) === 2) bill = Math.min(bill, p.y - streets.surface(p.x, p.z))
      }
      return { centre, feet, span, bill, root, bones }
    })
  }
}

function onBeach(birds: ReturnType<ReturnType<typeof scene>>) {
  for (const {
    centre: { x, z },
    feet,
    span,
  } of birds) {
    assert.ok(span < 0.21)
    assert.ok(Math.hypot(x + 1448.4, z - 2123.25) > 12)
    for (const site of throws) {
      const across = (x - site.x) * Math.cos(site.yaw) - (z - site.z) * Math.sin(site.yaw)
      assert.ok(Math.abs(across) > 12)
    }
    for (const foot of feet) {
      const hit = { kind: 0 }
      const gap = Math.min(...foot.map((p) => p.y - streets.index!.sample(p.x, p.z, hit)))
      assert.equal(hit.kind, 9)
      assert.ok(gap >= -0.01 && gap < 0.003)
    }
    const sand = streets.surface(x, z)
    assert.ok(sand >= 0.39 && sand < 0.43)
    for (let t = 0; t < 180; t += 0.25) assert.ok(sea(x, z, t) < sand - 0.008)
  }
}

for (const [i, [x, z, count]] of [
  [-1468, 2145, 3],
  [-1111, 1833, 2],
].entries()) {
  test(throws[i].name + ' has grounded winter gulls that flush in succession, freeze and resettle', () => {
    const frame = scene()
    const standing = frame(x - 10, z - 8, 1)
    assert.equal(standing.length, count)
    onBeach(standing)
    const peck = frame(x - 10, z - 8, i ? 1.817 : 1.666)
    assert.ok(peck.some((p) => Math.abs(p.bill) < 0.01))
    const alert = frame(x - 4, z - 5, 2)
    assert.ok(alert.every((p) => p.bill > 0.23))
    const close = frame(x, z, 6)
    assert.equal(close.length, count)
    const leaving = frame(x, z, 6.3)
    assert.equal(leaving.filter((p) => p.centre.y > 0.7).length, 1)
    const air = frame(x, z, 7.3)
    assert.ok(air.every((p) => p.span > 0.98 && p.centre.y > 2))
    assert.deepEqual(frame(x + 7, z - 4, 7.3), air)
    const landed = frame(x, z, 9.3)
    assert.equal(landed.length, count)
    onBeach(landed)
    for (const { centre: p } of landed) assert.ok(Math.hypot(x - p.x, z - p.z) > 11)
    assert.equal(frame(-1180, 1850, 10).length, 0)
    const returned = frame(x - 10, z - 8, 11)
    assert.deepEqual(
      returned.map((p) => p.centre),
      standing.map((p) => p.centre),
    )
  })
}

test('a blocked landing sends the birds around again without dropping onto the walker', () => {
  const frame = scene()
  const initial = frame(-1468, 2145, 0)
  const diverted = frame(-1477, 2158, 1.9)
  assert.ok(diverted.every((p) => p.centre.y > 1.5))
  const turn = frame(-1477, 2158, 2.9)
  assert.ok(turn.every((p) => p.span > 0.95 && p.centre.y > 2))
  const clear = frame(-1477, 2158, 6)
  assert.deepEqual(
    clear.map((p) => p.centre),
    initial.map((p) => p.centre),
  )
  onBeach(clear)
})
