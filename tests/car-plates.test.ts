import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, Mesh, Raycaster, Vector3 } from 'three'
import { createCar } from '../src/car/index.ts'

test('both plates show the correct fourth digit and the Spanish band on the left', () => {
  for (const rival of [false, true]) {
    const { root } = createCar(undefined, rival)
    for (const end of [-1, 1]) {
      const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -end))
      // Sample from a viewer facing the car, including the frame and fascia
      // so a reversed face or an occluded plate fails the same check.
      const sample = (x: number, y: number) => {
        ray.ray.origin.set(end * x, (end < 0 ? 0.434 : 0.464) + y, end * 4)
        const [hit] = ray.intersectObject(root)
        assert(hit && hit.object instanceof Mesh && hit.object.name === 'Interior' && hit.face)
        return new Color().fromBufferAttribute(hit.object.geometry.attributes.color, hit.face.a).getHex()
      }
      assert.equal(sample(-0.236, -0.044), 0x123682)
      // The fourth digit has a bottom bar on the 2 and a vertical stem on the 1.
      assert.equal(sample(0.032, -0.031), rival ? 0xeeeae0 : 0x101115)
      assert.equal(sample(0.018, 0.011), rival ? 0x101115 : 0xeeeae0)
    }
  }
})
