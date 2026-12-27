import * as THREE from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { Splash, Water } from './types.ts'

const limit = 16
const lifetime = 1.5
const steps = 8
const vertices = (steps + 1) ** 2
const drops = 48

function dynamic(geometry: THREE.BufferGeometry, name: string, size: number) {
  const instance = geometry instanceof THREE.InstancedBufferGeometry
  const Attribute = instance ? THREE.InstancedBufferAttribute : THREE.BufferAttribute
  const data = new Attribute(new Float32Array(limit * (instance ? drops : vertices) * size), size)
  geometry.setAttribute(name, data.setUsage(THREE.DynamicDrawUsage))
  return data
}

function layer(geometry: THREE.BufferGeometry, vertexShader: string, fragmentShader: string) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), night: { value: false } },
    vertexShader,
    fragmentShader,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = mesh.visible = false
  return mesh
}

export function createSpray(water: Water) {
  const root = new THREE.Group()
  // Each patch follows the live wave. Its local coordinates are metres
  // across and along the throw, so the wake stays aligned through turns.
  const patches = new THREE.BufferGeometry()
  const position = dynamic(patches, 'position', 3)
  const impact = dynamic(patches, 'impact', 4)
  const indices = []
  for (let i = 0; i < limit; i++) {
    for (let row = 0; row < steps; row++) {
      for (let col = 0; col < steps; col++) {
        const a = i * vertices + row * (steps + 1) + col
        const b = a + steps + 1
        indices.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  patches.setIndex(indices)
  const foam = layer(
    patches,
    `
    #include <fog_pars_vertex>
    attribute vec4 impact;
    varying vec4 v;
    void main() {
      v = impact;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
    `
    #include <fog_pars_fragment>
    uniform bool night;
    varying vec4 v;
    // Conserve the coverage of a thin crest at grazing camera angles.
    float line(float d, float width, float aa) {
      float w = width + aa;
      return (1. - smoothstep(0., w, abs(d))) * sqrt(width / w);
    }
    void main() {
      vec2 p = v.xy;
      float t = v.z, power = v.w;
      float grain = sin(37.*p.x + 24.*p.y + t*3.) * sin(41.*p.y - 19.*p.x);
      float r = length(p) + .007*grain;
      float aa = min(.09, .65*fwidth(r));
      float front = .04 + (.83 + .48*power)*t/(1. + .47*t);
      float d = r - front;
      float echo = .11 + .05*t;
      float rim = line(d, .033, aa)
                + .63*line(d + echo, .024, aa)*smoothstep(.13, .29, front)
                + .32*line(d + 2.*echo, .018, aa)*smoothstep(.29, .5, front);
      float trough = line(d + .054, .04, aa);
      float fade = 1. - smoothstep(.12, ${lifetime}, t);
      float lengthwise = (.16 + (.45 + .48*power)*(1. - exp(-7.*t)));
      float u = p.y / lengthwise;
      float spread = .035 + (.09 + .19*t)*(1. - clamp(u, 0., 1.));
      float wake = line(abs(p.x) - spread + .013*grain, .045, aa)
                 + .74*line(p.x, spread, aa);
      wake *= smoothstep(-.17, .12, u)*(1. - smoothstep(.66, 1., u))
              * (1. - smoothstep(.06, .6, t));
      float froth = (1. - smoothstep(.01, .16 + .06*power, r))*(1. - smoothstep(.02, .4, t));
      float white = (rim*fade + wake + froth)*(.8 + .2*grain);
      float shadow = trough*.32*fade;
      vec3 tint = night ? vec3(.19,.33,.54) : vec3(.88,.98,1.);
      vec3 color = mix(vec3(.004,.03,.047), tint, white/(white + shadow + .001));
      gl_FragColor = vec4(color, min(.94, (white + shadow)*(.69 + .31*power)));
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
  )

  const quads = new THREE.InstancedBufferGeometry()
  quads.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  quads.setIndex([0, 1, 2, 2, 1, 3])
  const center = dynamic(quads, 'centerSize', 4)
  const motion = dynamic(quads, 'motion', 4)
  const spray = layer(
    quads,
    `
    #include <fog_pars_vertex>
    attribute vec4 centerSize, motion;
    varying vec2 uvDrop;
    varying float shine;
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(centerSize.xyz, 1.);
      vec2 speed = (mat3(modelViewMatrix) * motion.xyz).xy;
      vec2 axis = normalize(speed + vec2(.0001, 0.));
      float radius = max(centerSize.w, -.00165*mvPosition.z);
      mvPosition.xy += axis*position.x*(radius + .006*length(speed))
                     + vec2(-axis.y,axis.x)*position.y*radius;
      uvDrop = position.xy;
      shine = motion.w;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
    `
    #include <fog_pars_fragment>
    uniform bool night;
    varying vec2 uvDrop;
    varying float shine;
    void main() {
      float r = dot(uvDrop, uvDrop);
      float core = 1. - smoothstep(.01, .36, r);
      vec3 tint = night ? vec3(.25,.47,.8) : vec3(.79,.95,1.);
      gl_FragColor = vec4(tint + core*shine*.45, shine*(1. - smoothstep(.04, 1., r)));
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
  )
  spray.renderOrder = 1
  root.add(foam, spray)

  const rng = random(821)
  const flecks = Array.from({ length: drops * 4 }, (_, i) => ({
    side: (i % 2 ? 1 : -1) * (0.24 + rng() * 1.66),
    forward: -0.54 + rng() * 3.48,
    up: 0.67 + rng() * 1.98,
    radius: 0.009 + rng() ** 2 * 0.022,
    phase: rng() * TAU,
  }))

  function update(clock: number, hits: readonly Splash[], night: boolean) {
    let count = 0,
      n = 0
    for (let i = hits.length - 1; i >= 0 && count < limit; i--) {
      const hit = hits[i]
      const age = clock - hit.at
      if (age >= lifetime) break
      if (age < 0) continue
      const c = Math.cos(hit.yaw),
        s = Math.sin(hit.yaw)
      const power = clamp(hit.strength)
      const extent = Math.min(1.36, 0.27 + 5 * age)
      let k = count++ * vertices
      for (let row = 0; row <= steps; row++) {
        const along = ((2 * row) / steps - 1) * extent
        for (let col = 0; col <= steps; col++) {
          const across = ((2 * col) / steps - 1) * extent
          const x = hit.x + c * across - s * along
          const z = hit.z - s * across - c * along
          position.setXYZ(k, x, water(x, z, clock) + 0.014, z)
          impact.setXYZW(k++, across, along, age, power)
        }
      }
      if (age > 0.65) continue
      const seed = Math.abs(Math.floor(hit.at * 1000)) % flecks.length
      const scale = 0.53 + 0.47 * power
      for (let j = 0; j < Math.round(drops * scale); j++) {
        const f = flecks[(seed + j) % flecks.length]
        const side = f.side * scale,
          forward = f.forward * scale * (hit.last ? 0.42 : 1)
        const vx = c * side - s * forward,
          vz = -s * side - c * forward
        const vy = f.up * scale
        const x = hit.x + vx * (age + 0.017),
          z = hit.z + vz * (age + 0.017)
        const y = hit.y + 0.021 + age * (vy - 4.905 * age)
        const clearance = y - water(x, z, clock)
        if (clearance <= 0) continue
        const shine = (0.78 + 0.21 * Math.sin(f.phase + age * 32)) * clamp(clearance / 0.038)
        center.setXYZW(n, x, y, z, f.radius)
        motion.setXYZW(n++, vx, vy - 9.81 * age, vz, shine)
      }
    }
    foam.visible = count > 0
    spray.visible = n > 0
    patches.setDrawRange(0, count * steps * steps * 6)
    quads.instanceCount = n
    if (count) position.needsUpdate = impact.needsUpdate = true
    if (n) center.needsUpdate = motion.needsUpdate = true
    foam.material.uniforms.night.value = spray.material.uniforms.night.value = night
  }
  return { root, update }
}
