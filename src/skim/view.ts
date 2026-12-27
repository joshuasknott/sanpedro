import * as THREE from 'three'
import { clamp, ease, mix } from '../math.ts'
import { sampleSea } from '../world/waves.ts'
import type { Streets } from '../world/town.ts'
import type { Skimming } from './round.ts'
import { createThrower } from './thrower.ts'
import { createSpray } from './spray.ts'

// A water-worn limestone disc with a thin calcite band. Keep it to scale
// and follow the stone with the camera.
function pebble() {
  const geometry = new THREE.IcosahedronGeometry(1, 5)
  const p = geometry.getAttribute('position')
  const color = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3)
  const vein = new THREE.Color(0xf8f2db),
    base = new THREE.Color(0x9b8c79),
    shade = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const n = Math.sin(5 * x + 3 * y) * Math.cos(2 * z - 3 * x)
    const band = 1 - ease((Math.abs(x + z * 0.34 - 0.16 + n * 0.072) - 0.035) * 11)
    shade
      .copy(base)
      .lerp(vein, band)
      .multiplyScalar(0.92 + 0.25 * n)
    color.setXYZ(i, shade.r, shade.g, shade.b)
    p.setXYZ(i, 0.049 * (x + 0.05 * n), 0.013 * (y + 0.08 * n), 0.041 * (z + 0.09 * n))
  }
  geometry.computeVertexNormals()
  geometry.setAttribute('color', color)
  const stone = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.41, vertexColors: true }))
  stone.name = 'Canto rodado'
  stone.castShadow = true
  return stone
}

export function createShoreView(streets: Streets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · stone skipping'
  const person = createThrower(streets.surface)
  const spray = createSpray(sampleSea(streets))
  const stone = pebble()
  root.add(person.root, spray.root, stone)
  const hand = new THREE.Vector3()
  function update(game: Skimming, camera: THREE.PerspectiveCamera, clock: number, night: boolean) {
    const site = game.site
    const yaw = game.yaw
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const f = game.flight
    person.root.position.set(site.x, site.y, site.z)
    person.root.rotation.y = yaw
    person.update(game.power, game.swing, clock, hand)
    spray.update(clock, f?.hits ?? [], night)
    stone.visible = !f?.sunk
    if (f) stone.position.set(f.x, f.y, f.z)
    else stone.position.copy(hand)
    stone.rotation.set(f?.angle ?? 0.23, yaw, f?.sunk ? 1 : 0, 'YXZ')
    stone.rotateY(f?.rotation ?? game.power)
    stone.material.emissive.setScalar(night ? 0.095 : 0.022)

    // Start beside the right shoulder. Move with the horizontal component
    // of the throw, keeping the horizon level through successive rebounds.
    const range = f?.range ?? 0
    const track = ease(range / 9)
    const portrait = clamp((1.3 - camera.aspect) * 1.43)
    const side = mix(2.16 - 1.53 * portrait, 1.84 - 0.9 * portrait, track)
    const back = mix(3.05 + 0.97 * portrait, 3.96, track) - range
    const focusSide = mix(0.4 - 0.31 * portrait, 0.48, track)
    const forward = range + mix(3.1, 1.28, track)
    camera.position.set(
      site.x + sin * back + cos * side,
      mix(site.y + 1.48, 1.56 + 0.22 * portrait, track),
      site.z + cos * back - sin * side,
    )
    camera.lookAt(
      site.x - sin * forward + cos * focusSide,
      mix(site.y + 0.76, 0.63, track),
      site.z - cos * forward - sin * focusSide,
    )
    const fov = 48 + portrait * 10 - track * 8
    if (Math.abs(fov - camera.fov) > 0.002) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  }
  return { root, update }
}
