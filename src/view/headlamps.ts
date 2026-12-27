import * as THREE from 'three'
import type { Light } from '../world/horizon.ts'
import { clamp, ease } from '../math.ts'

// A dipped beam shares one projector. Its asymmetric cutoff rises towards
// the right-hand verge without putting the hotspot in oncoming drivers' eyes.
function distribution() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (2 * (i + 0.5)) / n - 1,
        y = (2 * (j + 0.5)) / n - 1
      const line = 0.115 + 0.075 * ease(clamp(x * 4 + 0.5))
      const fall = ease(clamp((line - y) * 15)) * 0.96 + 0.013
      const left = Math.exp(-((x + 0.129) ** 2 * 23 + (y - 0.086) ** 2 * 83))
      const right = Math.exp(-((x - 0.129) ** 2 * 23 + (y - 0.102) ** 2 * 83))
      const scatter = 0.16 * Math.exp(-(x * x * 2.4 + y * y * 12))
      const shade = Math.min(255, Math.round(255 * fall * (scatter + 0.53 * (left + right))))
      const off = (j * n + i) * 4
      pixels[off] = pixels[off + 1] = pixels[off + 2] = shade
      pixels[off + 3] = 255
    }
  const lamp = new THREE.DataTexture(pixels, n, n)
  lamp.minFilter = lamp.magFilter = THREE.LinearFilter
  lamp.needsUpdate = true
  return lamp
}

export class Headlamps {
  readonly root = new THREE.Group()
  private beam = new THREE.SpotLight(0xfff0ce, 0, 76, 0.649, 0.36, 2)
  constructor() {
    const beam = this.beam
    beam.position.set(0, 0.635, -2.16)
    beam.target.position.set(0, -0.69, -15.2)
    beam.map = distribution()
    beam.shadow.camera.near = 0.48
    beam.shadow.camera.far = 76
    beam.shadow.mapSize.set(768, 768)
    beam.shadow.bias = -0.00016
    beam.shadow.normalBias = 0.024
    beam.shadow.radius = 1.19
    this.root.name = 'Faros'
    this.root.add(beam, beam.target)
  }
  update(car: THREE.Group, mode: Light, parked: boolean, quality: number) {
    this.root.position.copy(car.position)
    this.root.quaternion.copy(car.quaternion)
    // A zero intensity alone leaves the shadow camera rendering every frame.
    this.root.visible = mode === 'night' && !parked
    this.beam.castShadow = quality >= 2
    this.beam.intensity = parked ? 0 : 5900
  }
}
