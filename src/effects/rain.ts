import * as THREE from 'three'
import { random } from '../math.ts'
import type { Streets } from '../world/town.ts'

const density = [2800, 4400, 6200, 8200, 10400]
const contacts = [80, 128, 192, 256, 336]

// One quad per drop. The last part of the fall over paving and the
// expanding ripple share a quad, so they meet at exactly the same point.
const vertexShader = `
  #ifdef PAVING
    attribute vec4 landing;
    attribute vec3 slopeSize;
  #else
    attribute vec4 seed;
  #endif
  uniform float time, clearance, pixel;
  uniform vec2 drift, wind, travel;
  varying vec2 local;
  varying float alpha, ring;

  void main() {
    #ifdef PAVING
      float size = slopeSize.z;
      float phase = size*67.;
    #else
      float size = seed.w;
      float phase = seed.x*67. + seed.z*31.;
    #endif
    float speed = 6.2 + 3.3 * size;
    float drag = 1.14 - .32 * size;
    vec3 fall = vec3(wind.x * drag, -speed, wind.y * drag);
    local = position.xy;
    ring = 0.;
    #ifdef PAVING
      float age = time - landing.w;
      vec3 offset = landing.xyz - cameraPosition + fall * min(age, 0.);
      float fade = smoothstep(-.24, -.14, age) * (1. - smoothstep(6., 10., length(offset)));
    #else
      // Wrap in world space, well outside the fade, even when turning.
      vec3 span = vec3(30., 22., 30.);
      vec3 delta = vec3(drift.x * drag, -speed * time, drift.y * drag);
      vec3 offset = mod(seed.xyz * span + delta - cameraPosition + span*.5, span) - span*.5;
      float fade = 1. - smoothstep(7., 15., length(offset * vec3(1., 1.36, 1.)));
    #endif
    vec3 view = mat3(viewMatrix) * offset;
    float depth = -view.z;
    if (fade <= 0. || depth <= clearance) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    fade *= smoothstep(clearance, clearance + 1.15, depth);
    #ifdef PAVING
      if (age >= 0.) {
        float t = age / .16;
        vec2 patchXZ = vec2(local.x, -local.y) * (.024 + (.052 + .039*size) * t);
        view += mat3(viewMatrix) * vec3(patchXZ.x, dot(slopeSize.xy, patchXZ) + .002, patchXZ.y);
        ring = 1.;
        alpha = fade * (.26 + .21*size) * (1. - smoothstep(.08, 1., t));
        gl_Position = projectionMatrix * vec4(view, 1.);
        return;
      }
    #endif
    // Project the relative velocity too. Moving into the rain fans the
    // streaks out from the vanishing point without dragging the field.
    vec3 velocity = mat3(viewMatrix) * (fall - vec3(travel.x, 0., travel.y));
    vec2 flow = velocity.xy + view.xy * (velocity.z / depth);
    float rate = length(flow);
    vec2 axis = flow / max(rate, .001);
    float width = max(.0017 + .0014*size, pixel * depth);
    float trail = min(.17*depth, rate * (.012 + .009*size));
    view.xy += axis * (local.y - 1.) * .5 * (trail + width)
             + vec2(axis.y, -axis.x) * local.x * width;
    float shine = smoothstep(.84, 1., sin(time*5.6 + phase));
    alpha = fade * (.095 + .19*size*size + .12*shine) * (1. - .52*smoothstep(2., 14., depth));
    gl_Position = projectionMatrix * vec4(view, 1.);
  }`

const fragmentShader = `
  uniform bool night;
  varying vec2 local;
  varying float alpha, ring;
  void main() {
    vec3 tint = night ? vec3(.19,.28,.42) : vec3(.78,.89,1.);
    float coverage;
    #ifdef PAVING
      if (ring > .5) {
        float r = length(local);
        float w = .13 + min(.5, .52*fwidth(r));
        coverage = (1. - smoothstep(0., w, abs(r - .69))) * (.13/w) * (.7 + .3*local.y);
      } else
    #endif
    {
      coverage = (1. - smoothstep(.04, 1., abs(local.x))) * smoothstep(-1., .52, local.y)
                 * (1. - smoothstep(.77, 1., local.y));
    }
    gl_FragColor = vec4(tint, alpha * coverage);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function createRain(streets: Streets) {
  const root = new THREE.Group()
  root.name = 'Lluvia'
  const uniforms = {
    time: { value: 0 },
    clearance: { value: 0 },
    pixel: { value: 0 },
    night: { value: false },
    drift: { value: new THREE.Vector2() },
    wind: { value: new THREE.Vector2() },
    travel: { value: new THREE.Vector2() },
  }
  const rand = random(7934)
  const viewport = new THREE.Vector4()
  function layer(limit: number, paving: boolean) {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 2, 1, 3])
    if (!paving) {
      const seeds = Uint16Array.from({ length: limit * 4 }, () => rand() * 65536)
      geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4, true))
    }
    geometry.instanceCount = 0
    const material = new THREE.ShaderMaterial({
      uniforms,
      defines: paving ? { PAVING: 1 } : {},
      transparent: true,
      depthWrite: false,
      vertexShader,
      fragmentShader,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 6
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      const height = renderer.getCurrentViewport(viewport).w
      uniforms.pixel.value = 2.1 / (Math.max(1, height) * camera.projectionMatrix.elements[5])
    }
    root.add(mesh)
    return geometry
  }
  const field = layer(density[4], false)
  const limit = contacts[4]
  const pavement = layer(limit, true)
  const landing = new THREE.InstancedBufferAttribute(new Float32Array(4 * limit), 4)
  const slope = new THREE.InstancedBufferAttribute(new Float32Array(3 * limit), 3)
  pavement.setAttribute('landing', landing.setUsage(THREE.DynamicDrawUsage))
  pavement.setAttribute('slopeSize', slope.setUsage(THREE.DynamicDrawUsage))
  const eye = new THREE.Vector3()
  const hit = { kind: 0 }
  const slots = Array.from({ length: limit }, () => ({
    phase: rand(),
    size: rand(),
    cycle: NaN,
    x: NaN,
    z: NaN,
    y: NaN,
    dx: 0,
    dz: 0,
  }))

  function update(
    camera: THREE.PerspectiveCamera,
    clock: number,
    velocityX: number,
    velocityZ: number,
    night: boolean,
    quality: number,
    cockpit: boolean,
  ) {
    uniforms.time.value = clock
    uniforms.night.value = night
    uniforms.clearance.value = cockpit ? 2.25 : 0.55
    uniforms.travel.value.set(velocityX, velocityZ)
    // Integral of the sea breeze and its instantaneous velocity.
    uniforms.drift.value.set(1.8 * clock + 2 * Math.sin(0.47 * clock), -1.1 * clock + 1.4 * Math.sin(0.71 * clock))
    uniforms.wind.value.set(1.8 + 0.94 * Math.cos(0.47 * clock), -1.1 + 0.994 * Math.cos(0.71 * clock))
    field.instanceCount = density[quality]

    const index = streets.index
    if (!index) return
    camera.getWorldPosition(eye)
    let n = 0
    for (let i = 0; i < contacts[quality]; i++) {
      const s = slots[i]
      const cycle = Math.floor(clock / 0.4 + s.phase)
      // Re-sample only on a fresh drop or crossing the edge of the volume.
      // The same clock and location always produce the same impacts.
      if (s.cycle !== cycle || Math.abs(s.x - eye.x) > 11 || Math.abs(s.z - eye.z) > 11) {
        s.cycle = cycle
        const sample = random(Math.imul(cycle, 16777619) ^ Math.imul(i + 1, 2654435761))
        const u = sample(),
          v = sample()
        s.x = 22 * (u + Math.round(eye.x / 22 - u))
        s.z = 22 * (v + Math.round(eye.z / 22 - v))
        s.y = NaN
        if (s.z >= streets.shore(s.x) - 0.2) continue
        const y = index.sample(s.x, s.z, hit)
        if (hit.kind !== 1 && hit.kind !== 2 && hit.kind !== 6) continue
        s.dx = (index.sample(s.x + 0.08, s.z) - y) / 0.08
        s.dz = (index.sample(s.x, s.z + 0.08) - y) / 0.08
        if (Math.abs(s.dx) < 0.25 && Math.abs(s.dz) < 0.25) s.y = y
      }
      if (!Number.isFinite(s.y)) continue
      landing.setXYZW(n, s.x, s.y, s.z, (cycle - s.phase) * 0.4 + 0.24)
      slope.setXYZ(n++, s.dx, s.dz, s.size)
    }
    pavement.instanceCount = n
    if (n) landing.needsUpdate = slope.needsUpdate = true
  }
  return { root, update }
}
