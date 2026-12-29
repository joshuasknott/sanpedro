import * as THREE from 'three'
import { additiveLight } from '../view/additive.ts'
import { ease, mix, random } from '../math.ts'

// Two fractal density fields in one small texture. Blending between them
// over the life of a puff changes its silhouette as the eddies disperse.
function turbulence() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4)
  const rand = random(441)
  for (let channel = 0; channel < 2; channel++) {
    for (let size = 4; size <= 64; size *= 2) {
      const stride = size + 1,
        noise = Float32Array.from({ length: stride * stride }, rand)
      for (let y = 0; y < n; y++) {
        const v = (y * size) / n,
          j = Math.floor(v),
          fy = ease(v - j)
        for (let x = 0; x < n; x++) {
          const u = (x * size) / n,
            i = Math.floor(u),
            fx = ease(u - i),
            k = i + j * stride
          pixels[(y * n + x) * 4 + channel] +=
            (512 / size) *
            mix(mix(noise[k], noise[k + 1], fx), mix(noise[k + stride], noise[k + stride + 1], fx), fy)
        }
      }
    }
  }
  // Separate glints in the unused blue channel. Filtering the same mip
  // chain keeps individual drops from sparkling at long range.
  for (let k = 2; k < pixels.length; k += 4) {
    const r = rand()
    pixels[k] = r > 0.915 ? (r - 0.915) * 3000 : 0
  }
  const map = new THREE.DataTexture(pixels, n, n)
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export function billboards(limit: number, flare = false) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  function field(name: string, size: number) {
    const buffer = new THREE.InstancedBufferAttribute(new Float32Array(limit * size), size)
    geo.setAttribute(name, buffer)
    return buffer.setUsage(THREE.DynamicDrawUsage)
  }
  const center = field('origin', 4),
    tint = field('tint', 4),
    motion = field('motion', 3)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    ...(flare ? additiveLight : {}),
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      cloud: { value: flare ? null : turbulence() },
    },
    defines: flare ? { FLARE: 1 } : {},
    vertexShader: `
      attribute vec4 origin, tint;
      attribute vec3 motion;
      varying vec4 shade;
      varying vec3 local;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(origin.xyz, 1.);
        mvPosition.xy += position.xy * origin.w;
        gl_Position = projectionMatrix * mvPosition;
        vec2 p = mat2(motion.x, motion.y, -motion.y, motion.x) * position.xy;
        local = vec3(p, motion.z);
        shade = tint;
        #ifndef FLARE
          shade.a *= smoothstep(.38, 1.8, -mvPosition.z);
          shade.rgb *= 1.0 + position.y * .42;
        #endif
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D cloud;
      varying vec4 shade;
      varying vec3 local;
      #include <fog_pars_fragment>
      void main() {
        float r = dot(local.xy, local.xy);
        if (r > 1.) discard;
        #ifdef FLARE
          gl_FragColor = vec4(shade.rgb, shade.a * (exp(-6. * r) - .00248));
        #else
          vec3 field = texture2D(cloud, local.xy * .5 + .5).rgb;
          // A negative phase marks water without another attribute or draw.
          bool water=local.z<0.;
          float swirl = mix(field.r, field.g, water ? -1.-local.z : local.z);
          float density = smoothstep(.0, .94, .38 + 1.26 * swirl - r * 1.18);
          if(water) {
            float flecks=field.b*(1.-r);
            density*=.38+.81*smoothstep(.36,.74,swirl)+2.6*flecks;
            swirl+=.96*flecks;
          }
          gl_FragColor = vec4(shade.rgb * (.64 + .78 * swirl),
                              shade.a * density * (1. - r));
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = flare ? 'Riviera · afterfire' : 'Riviera · wake'
  mesh.renderOrder = flare ? 4 : 5
  mesh.frustumCulled = mesh.visible = false
  let count = 0
  function add(
    x: number,
    y: number,
    z: number,
    radius: number,
    rgb: THREE.Color,
    alpha: number,
    angle = 0,
    phase = 0,
  ) {
    center.setXYZW(count, x, y, z, radius)
    tint.setXYZW(count, rgb.r, rgb.g, rgb.b, alpha)
    motion.setXYZ(count++, Math.cos(angle), Math.sin(angle), phase)
  }
  function flush() {
    geo.instanceCount = count
    mesh.visible = count > 0
    if (count) center.needsUpdate = tint.needsUpdate = motion.needsUpdate = true
    count = 0
  }
  return { mesh, add, flush }
}
