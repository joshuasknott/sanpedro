import * as THREE from 'three'
import { ease, random, TAU } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { sampleSea } from '../world/waves.ts'
import { covered } from './decks.ts'

// At a sprint the shoes land about 255 ms apart.
const lifetime = 0.46,
  segments = 24,
  drops = 12
type Contact = { at: number; x: number; y: number; z: number; sn: number; cs: number; power: number }

export function swash(streets: Streets, tracks: THREE.Mesh) {
  const sea = sampleSea(streets)
  const hit = { kind: 0 }
  const contacts: Contact[] = []
  const geometry = new THREE.BufferGeometry()
  const capacity = 2 * ((segments + 1) * 2 + drops * 4)
  const position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3)
  const detail = new THREE.BufferAttribute(new Float32Array(capacity * 4), 4)
  const faces = new THREE.BufferAttribute(new Uint16Array(2 * (segments + drops) * 6), 1)
  geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('detail', detail.setUsage(THREE.DynamicDrawUsage))
  geometry.setIndex(faces.setUsage(THREE.DynamicDrawUsage))
  geometry.setDrawRange(0, 0)
  // One transparent pass. Zero radius denotes a strip lying on the sea,
  // positive radius a bead in metres, facing the lens.
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { night: { value: false } },
    vertexShader: `
      attribute vec4 detail;
      varying vec4 v;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        v = detail;
        v.w *= 1. - smoothstep(5., 9., length(p.xyz));
        p.xy += detail.xy * detail.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform bool night;
      varying vec4 v;
      void main() {
        vec3 sky = night ? vec3(.045,.095,.18) : vec3(.83,.94,1.);
        if (v.z > 0.) {
          float r = dot(v.xy,v.xy);
          gl_FragColor = vec4(sky, v.w * (1. - smoothstep(.05,1.,r)));
        } else {
          float rim = 1. - smoothstep(.02,.66,abs(v.x-.25));
          float hollow = .52 * (1. - smoothstep(.0,.55,abs(v.x+.44)));
          gl_FragColor = vec4(mix(vec3(.008,.025,.033),sky,rim), v.w*(rim+hollow));
        }
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Guadalmina · swash'
  mesh.frustumCulled = mesh.visible = false
  tracks.add(mesh)

  function plant(at: number, x: number, z: number, sn: number, cs: number, strength: number) {
    if (
      !streets.index ||
      Math.abs(streets.shore(x) - z) > 6 ||
      streets.district({ x, z }) !== 'Playa de Guadalmina'
    )
      return
    const floor = streets.index.sample(x, z, hit)
    if (hit.kind !== 9 || covered(tracks.parent, x, z)) return
    const y = sea(x, z, at)
    const power = strength * ease((y - floor - 0.009) / 0.062)
    if (power < 0.035) return
    if (contacts.length === 2) contacts.shift()
    contacts.push({ at, x, y, z, sn, cs, power })
  }

  let count = 0,
    indices = 0,
    lastTime = -1
  function quad() {
    const i = count - 4
    faces.setXYZ(indices, i, i + 1, i + 2)
    faces.setXYZ(indices + 3, i + 2, i + 1, i + 3)
    indices += 6
  }

  function update(time: number, reset: boolean, night: boolean) {
    if (reset || time < lastTime) contacts.length = 0
    material.uniforms.night.value = night
    if (!contacts.length && !mesh.visible) return
    if (!reset && time === lastTime) return
    lastTime = time
    count = indices = 0
    let live = 0
    for (const contact of contacts) {
      const { at, x, y, z, sn, cs, power } = contact
      const age = time - at
      if (age < 0 || age >= lifetime) continue
      const fade = (1 - ease(age / lifetime)) * power
      const radius = (age * (0.58 + 0.32 * power)) / (1 + 0.85 * age)
      let previousWet = false
      const start = indices
      // A broken elliptical crest starts at the sole perimeter. Resample
      // both edges so the retreating sheet can uncover the sand mid-step.
      for (let i = 0; i <= segments; i++) {
        const angle = (i * TAU) / segments
        const a = Math.cos(angle),
          b = Math.sin(angle)
        const grain = Math.sin(5 * angle + at * 13) * Math.sin(3 * angle - at * 8)
        let currentWet = false
        for (let edge = 1; edge >= -1; edge -= 2) {
          const r = radius + 0.023 * edge + 0.009 * grain
          const across = a * (0.057 + r),
            along = b * (0.133 + r)
          const px = x + cs * across + sn * along,
            pz = z - sn * across + cs * along
          const level = sea(px, pz, time)
          const wet = ease((level - streets.surface(px, pz) - 0.003) / 0.024)
          currentWet ||= wet > 0
          position.setXYZ(count, px, level + 0.003, pz)
          detail.setXYZW(count++, edge, 0, 0, wet * fade * (0.46 + 0.4 * grain))
        }
        if (i && (currentWet || previousWet)) quad()
        previousWet = currentWet
      }
      if (indices === start) continue
      contacts[live++] = contact
      // Ballistic flight from the two sides of the shoe. Keep launch
      // height fixed even as the moving wash rises to catch each drop.
      if (age >= 0.32) continue
      const rng = random(Math.floor(at * 1000))
      for (let i = 0; i < Math.round(drops * power); i++) {
        const sign = i % 2 ? 1 : -1
        const across = sign * (0.055 + age * (0.32 + 0.83 * rng()) * power)
        const along = (rng() - 0.5) * (0.2 + age) - age * 0.24
        const px = x + cs * across + sn * along,
          pz = z - sn * across + cs * along
        const up = (0.78 + 0.71 * rng()) * Math.sqrt(power)
        const py = y + 0.008 + age * (up - 4.905 * age)
        const size = 0.004 + 0.006 * rng()
        const shine = Math.sqrt(power) * ease((py - Math.max(sea(px, pz, time), streets.surface(px, pz))) / 0.021)
        if (!shine) continue
        for (let j = 0; j < 4; j++) {
          position.setXYZ(count, px, py, pz)
          detail.setXYZW(count++, (j % 2) * 2 - 1, j < 2 ? -1 : 1, size, shine)
        }
        quad()
      }
    }
    contacts.length = live
    mesh.visible = indices > 0
    geometry.setDrawRange(0, indices)
    if (indices) position.needsUpdate = detail.needsUpdate = faces.needsUpdate = true
  }
  return { mesh, plant, update }
}
