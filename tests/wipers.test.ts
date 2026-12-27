import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, Raycaster, ShaderMaterial, Vector3 } from 'three'
import type { Object3D } from 'three'
import { createCockpit } from '../src/cockpit/index.ts'
import { Labels } from '../src/cockpit/printing.ts'

test('driver rain uses the existing aperture and clears the glass only at blade contact', (t) => {
  // Omit just the canvas artwork. Use the real bonnet, mirrors, wheel and trim.
  t.mock.method(Labels.prototype, 'mount', () => new MeshBasicMaterial())
  const { root, weather } = createCockpit()
  const mesh = (name: string) => {
    const item = root.getObjectByName(name)
    assert(item instanceof Mesh)
    return item
  }
  const dryCount = root.children.length
  const trim = [mesh('Cabin · mouldings'), mesh('Cabin · satin metal')]
  weather(false, 5, 0, false, 0)
  assert.equal(root.getObjectByName('Windscreen · rain'), undefined)
  assert.equal(root.children.length, dryCount)
  weather(true, 10, 0, false, 4)
  root.updateMatrixWorld(true)
  const pane = mesh('Windscreen · rain')
  const driver = mesh('Driver wiper'),
    passenger = mesh('Passenger wiper')
  const parked = driver.geometry.getAttribute('position').array.slice()
  assert(pane.material instanceof ShaderMaterial)
  assert(pane.material.transparent && pane.material.depthTest && !pane.material.depthWrite)
  for (const { geometry } of trim)
    assert(geometry.drawRange.start > 0 && geometry.drawRange.start < geometry.index!.count)

  const ray = new Raycaster()
  function hit(x: number, y: number, target: Object3D = root) {
    ray.set(new Vector3(), new Vector3(x, y, -1).normalize())
    return ray.intersectObject(target, true)[0]
  }
  assert.equal(hit(0, 0).object, pane)
  assert.equal(hit(0, -0.2).object.name, 'Steering wheel · leather')
  assert.equal(hit(0.7, 0.52).object.name, 'Convex mirror glass')
  assert.equal(hit(-0.81, -0.2, pane), undefined) // left door mirror

  // Reconstruct exactly the crossing time interpolated at a glass fragment.
  const wipe = pane.geometry.getAttribute('wipe')
  function sector(x: number, y: number, channel: number) {
    const { face, barycoord, distance } = hit(x, y, pane)
    assert(face && barycoord)
    const read = (c: number) =>
      new Vector3(wipe.getComponent(face.a, c), wipe.getComponent(face.b, c), wipe.getComponent(face.c, c)).dot(
        barycoord,
      )
    return { outward: read(channel), edge: read(channel + 1), distance }
  }
  const { travel, seconds, wind, night, detail } = pane.material.uniforms
  const samples = [
    [0, driver, 0],
    [0.68, passenger, 2],
  ] as const
  for (const [x, arm, c] of samples) {
    const { outward, edge, distance } = sector(x, 0, c)
    assert(edge > 0)
    assert(sector(x, 0.41, c).edge < 0)
    const start = 10 + c
    weather(false, start, 0, false, 0)
    weather(true, start, 0, false, 4)
    for (const crossing of [outward, travel.value - outward]) {
      weather(true, start + crossing - 0.07, 0, false, 4)
      assert.equal(hit(x, 0, arm), undefined)
      weather(true, start + crossing, 0, false, 4)
      assert(Math.abs(hit(x, 0, arm).distance - distance) < 0.001)
    }
  }

  weather(false, 15, 0, false, 0)
  assert.equal(pane.parent!.visible, false)
  for (const { geometry } of trim) assert.equal(geometry.drawRange.start, 0)
  weather(true, 16, -36, true, 0)
  assert.equal(mesh('Windscreen · rain'), pane)
  assert.equal(root.children.length, dryCount + 1)
  assert.deepEqual(driver.geometry.getAttribute('position').array, parked)
  assert.deepEqual([seconds.value, wind.value, night.value, detail.value], [0, 1, 1, 0])
  weather(true, 16.4, 0, false, 4)
  assert.notDeepEqual(driver.geometry.getAttribute('position').array, parked)
  weather(true, 0, 0, false, 4)
  assert.deepEqual(driver.geometry.getAttribute('position').array, parked)
  assert.equal(seconds.value, 0)
})
