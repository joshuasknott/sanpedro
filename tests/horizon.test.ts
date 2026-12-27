import assert from 'node:assert/strict'
import test from 'node:test'
import { Camera, Scene, Vector3 } from 'three'
import type { Assets } from '../src/world/assets.ts'
import { Horizon } from '../src/world/horizon.ts'
import { data, town } from './fixture.ts'

test('walking and driving keep fixed scenery on the same shadow texel phase', () => {
  const scene = new Scene()
  const streets = town([])
  streets.terrain.set(new Int16Array(Uint8Array.from(data('altitude.bin')).buffer))
  const sky = new Horizon(scene, {
    streets,
    region: new Uint16Array(297 * 277),
    sierra: new Uint16Array(46 * 450),
    textures: {},
  } as Assets)
  const camera = new Camera()
  const { sun } = sky
  const { shadow } = sun
  const wall = new Vector3(-1404, streets.height(-1404, 991) + 2, 991)
  for (const mode of ['day', 'evening', 'night'] as const) {
    for (const wet of [false, true]) {
      sky.setLight(mode, wet)
      for (const size of [1024, 1536, 2048, 3072]) {
        shadow.mapSize.setScalar(size)
        let first: Vector3 | undefined
        for (const step of [0, 0.035, 0.13, 1.7, 8.4]) {
          const x = -1404.256 + step
          const z = 991.326 + step * 0.73
          const ground = new Vector3(x, streets.height(x, z), z)
          camera.position.set(x, ground.y + 1.7, z)
          sky.update(camera, 0, 594, false)
          sun.updateMatrixWorld()
          sun.target.updateMatrixWorld()
          shadow.updateMatrices(sun)
          const pixel = wall.clone().applyMatrix4(shadow.matrix).multiplyScalar(size)
          first ??= pixel.clone()
          pixel.sub(first)
          for (const shift of [pixel.x, pixel.y]) {
            assert.ok(Math.abs(shift - Math.round(shift)) < 1e-7, `${mode} ${size} shifted by ${shift} texels`)
          }
          const texel = (shadow.camera.right - shadow.camera.left) / size
          assert.ok(sun.target.position.distanceTo(ground) <= texel)
        }
      }
    }
  }
})
