import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { contactHeight } from '../src/azahar/floor.ts'
import { axles } from '../src/car/body.ts'
import { contact } from '../src/car/suspension.ts'
import { groundShadow } from '../src/view/shadow.ts'
import { loadStreets } from './fixture.ts'

test('the shadow follows the kerb, across the driveway and over both speed-table ramps without airborne corners', () => {
  const streets = loadStreets()
  const { mesh, follow } = groundShadow()
  const root = new Group()
  root.rotation.order = 'YXZ'
  root.add(mesh)
  const positions = mesh.geometry.getAttribute('position')
  assert.ok('version' in positions)
  const point = new Vector3()
  const kerb = { x: -1422.256382, z: 963.218374, yaw: 2.834865 }
  const poses = [kerb, { x: -1430.722457, z: 970.629393, yaw: -1.117763 }]
  for (let d = -4; d <= 4; d += 0.25) {
    poses.push({
      x: -1443.2 + d * 0.593208485,
      z: 932.11 + d * 0.805048876,
      yaw: Math.atan2(-0.593208485, -0.805048876),
    })
  }
  let parked: number[] = []
  for (const pose of [...poses, kerb]) {
    const road = contact(streets, pose)
    const version = positions.version
    root.position.set(pose.x, road.height + 0.012, pose.z)
    root.rotation.set(road.pitch, pose.yaw, road.roll)
    follow(streets, pose, road)
    assert.ok(positions.version !== version)
    const uploaded = positions.version
    follow(streets, pose, road)
    assert.equal(positions.version, uploaded, 'the parked car re-uploaded its grid')
    root.updateMatrixWorld()
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i)
      assert.ok(mesh.geometry.boundingSphere?.containsPoint(point))
      point.applyMatrix4(mesh.matrixWorld)
      const clearance = point.y - contactHeight(streets, point.x, point.z)
      assert.ok(Math.abs(clearance - 0.015) < 0.00001, 'receiver offset ' + clearance)
    }
    if (pose === kerb) {
      if (parked.length) assert.deepEqual(Array.from(positions.array), parked)
      else parked = Array.from(positions.array)
    }
  }
})

test('both axles have distinct tyre patches that fade into a lighter body shadow with clear edges', () => {
  const { mesh } = groundShadow()
  const { width, height } = mesh.geometry.parameters
  const {
    data,
    width: w,
    height: h,
  } = mesh.material.map!.image as { data: Uint8Array; width: number; height: number }
  const alpha = (x: number, z: number) => {
    const u = Math.round((0.5 + x / width) * w - 0.5),
      v = Math.round((0.5 - z / height) * h - 0.5)
    return data[(v * w + u) * 4 + 3]
  }
  for (const axle of axles) {
    for (const sign of [-1, 1]) {
      const x = sign * axle.halfTrack
      assert.ok(alpha(x, axle.z) > 248)
      assert.ok(alpha(x, axle.z - 0.55) < 190)
      assert.ok(alpha(x, axle.z + 0.55) < 190)
      assert.ok(alpha(sign * (width / 2 - 0.025), axle.z) < 2)
    }
  }
  assert.ok(alpha(0, 0) > 150 && alpha(0, 0) < 200)
  assert.equal(alpha(0, height / 2 - 0.025), 0)
  assert.equal(alpha(0, 0.025 - height / 2), 0)
  assert.equal(mesh.material.depthWrite, false)
})
