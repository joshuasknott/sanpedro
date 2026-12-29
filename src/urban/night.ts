import * as THREE from 'three'
import { ease, Grid, random } from '../math.ts'
import type { Streets } from '../world/town.ts'
import type { Site } from './layout.ts'
import type { Model } from './model.ts'

// World-fixed, south-positive. Includes a dark border beyond the outermost
// footprints so ClampToEdge also works for buildings outside the town.
const width = 2048,
  height = 1760,
  pitch = 2.2
const west = -3180,
  north = -1540
const fields = new WeakMap<Streets, { tStreet: THREE.Uniform<THREE.DataTexture | null> }>()

// Keep the actual bulb positions alongside the broad light pools. Each car
// can then see a highlight travel across the roof as it goes under a lamp.
const fixtures = new WeakMap<Streets, Grid<THREE.Vector4>>()
const reach = 18

export class PassingLights {
  readonly value = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0))
  private near: THREE.Vector4[] = []
  private distances = new Float64Array(5)

  update(streets: Streets, x: number, z: number, brightness: number) {
    const { value, near, distances: d } = this
    for (const p of value) p.w = 0
    if (!brightness) return
    const candidates = fixtures.get(streets)?.at(x, z)
    if (!candidates?.length) return
    d.fill(reach * reach)
    for (const p of candidates) {
      const r = (x - p.x) ** 2 + (z - p.z) ** 2
      let i = value.length
      if (r >= d[i]) continue
      while (i > 0 && r < d[i - 1]) {
        d[i] = d[i - 1]
        near[i] = near[i - 1]
        i--
      }
      d[i] = r
      near[i] = p
    }
    // Fade the fourth light through an exchange with the fifth, including
    // a stationary car straddling two cells. The sign selects the lamp tint.
    for (let i = 0; i < value.length && d[i] < reach * reach; i++) {
      const power = ease((reach * reach - d[i]) / 198) * ease((d[value.length] - d[i]) / 24)
      value[i].copy(near[i])
      value[i].w *= brightness * power
    }
  }
}

// Ground and facade materials can be created before the urban models.
export function streetUniforms(streets: Streets) {
  let field = fields.get(streets)
  if (!field) {
    field = { tStreet: new THREE.Uniform<THREE.DataTexture | null>(null) }
    fields.set(streets, field)
  }
  return field
}

export function bakeStreetLights(streets: Streets, sites: Site[], bulbs: (s: Site) => Model['bulbs'] | undefined) {
  const sampler = streetUniforms(streets).tStreet
  if (sampler.value) return
  const bulbsNear = new Grid<THREE.Vector4>(20)
  fixtures.set(streets, bulbsNear)
  const pixels = new Uint8Array(width * height * 4)
  for (const s of sites) {
    const heads = bulbs(s)
    if (!heads?.length) continue
    const rand = random(Math.imul(Math.round(s.x * 10), 73856093) ^ Math.round(s.z * 10))
    const lantern = s.kind === 'villa'
    for (const [u, h, v] of heads) {
      // Same basis and lens offsets as the instanced mesh. Negative arms
      // throw a separate, lower lobe back onto the pedestrian pavement.
      const x = s.x + s.ux * u - s.uz * v
      const z = s.z + s.uz * u + s.ux * v
      const sign = v < 0 ? -1 : 1
      const throwM = lantern ? 0 : sign * h * (0.26 + 0.12 * rand())
      const along = h * (lantern ? 1.2 : 1.54) * (0.94 + 0.12 * rand())
      const across = h * (lantern ? 1.12 : 0.96) * (0.93 + 0.14 * rand())
      const peak = (lantern ? 0.68 : v < 0 ? 0.42 : s.kind === 'trunk' ? 0.96 : 0.84) * (0.89 + 0.22 * rand())
      const white = lantern ? 0.16 * rand() : (v < 0 ? 0.57 : 0.81) + 0.18 * rand()
      bulbsNear.add(x, z, new THREE.Vector4(x, s.y + h, z, lantern ? -peak : peak), reach)
      const cx = x - s.uz * throwM,
        cz = z + s.ux * throwM
      // Bound the rotated ellipse and advance in lamp space along each row.
      const rx = Math.sqrt(10 * ((s.ux * along) ** 2 + (s.uz * across) ** 2))
      const rz = Math.sqrt(10 * ((s.uz * along) ** 2 + (s.ux * across) ** 2))
      const i0 = Math.max(0, Math.floor((cx - rx - west) / pitch))
      const i1 = Math.min(width - 1, Math.floor((cx + rx - west) / pitch))
      const j0 = Math.max(0, Math.floor((cz - rz - north) / pitch))
      const j1 = Math.min(height - 1, Math.floor((cz + rz - north) / pitch))
      const dx = west + (i0 + 0.5) * pitch - cx
      const da = (pitch * s.ux) / along,
        db = (-pitch * s.uz) / across
      const tint = white * 255,
        altitude = (s.y + h) * 2
      for (let j = j0; j <= j1; j++) {
        const dz = north + (j + 0.5) * pitch - cz
        let a = (dx * s.ux + dz * s.uz) / along
        let b = (dz * s.ux - dx * s.uz) / across
        for (let i = i0; i <= i1; i++, a += da, b += db) {
          const q = a * a + b * b
          if (q >= 10) continue
          // Inverse square times cosine incidence, shaped by the reflector.
          // Feather the grazing tail and baffle the back of the road heads.
          const hood = lantern ? 1 : 1 - 0.78 * ease(-sign * b - 0.28)
          const flux = (peak * hood * ease((10 - q) / 6)) / ((1 + q) * Math.sqrt(1 + q))
          if (flux < 0.0001) continue
          const k = 4 * (j * width + i)
          // Accumulate directly in RGBA8. Square root preserves dim tails.
          // G is the warm-white fraction, B the mean source altitude at
          // half-metre resolution, A coverage for filtering at field edges.
          if (!pixels[k]) {
            pixels[k] = Math.round(170 * Math.sqrt(flux))
            pixels[k + 1] = Math.round(tint)
            pixels[k + 2] = Math.round(altitude)
            pixels[k + 3] = 255
          } else {
            const total = (pixels[k] / 170) ** 2 + flux
            const weight = flux / total
            pixels[k] = Math.min(255, Math.round(170 * Math.sqrt(total)))
            pixels[k + 1] = Math.round(pixels[k + 1] * (1 - weight) + tint * weight)
            pixels[k + 2] = Math.round(pixels[k + 2] * (1 - weight) + altitude * weight)
          }
        }
      }
    }
  }
  const map = new THREE.DataTexture(pixels, width, height)
  map.name = 'Alumbrado de San Pedro'
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  sampler.value = map
}

// Call inside the shared lowSun branch, in linear light before tone mapping.
// On walls the directional derivative estimates incidence from the lit side.
// A little indirect bounce remains below the luminaires on sheltered faces.
export const streetShader = `
  uniform sampler2D tStreet;
  vec2 streetUV(vec2 p) {
    return (p - vec2(${west}., ${north}.)) / vec2(${(width * pitch).toFixed(1)}, ${(height * pitch).toFixed(1)});
  }
  vec3 streetTint(vec4 f) {
    float white = f.g / max(.001, f.a);
    return 2.25 * f.r * f.r * mix(vec3(1., .385, .105), vec3(1., .79, .59), white);
  }
  vec3 streetGround(vec2 p) {
    return streetTint(texture2D(tStreet, streetUV(p)));
  }
  vec3 streetWall(vec3 world, vec3 n) {
    vec2 uv = streetUV(world.xz);
    vec4 f = texture2D(tStreet, uv);
    vec2 stepUV = n.xz / vec2(${width}., ${height}.);
    float rise = texture2D(tStreet, uv + stepUV).r - texture2D(tStreet, uv - stepUV).r;
    float facing = smoothstep(-.035, .12, rise);
    float dy = world.y - 127.5 * f.b / max(.001, f.a);
    float cutoff = 1. - smoothstep(-1.6, 2.9, dy);
    return streetTint(f) * cutoff * (.065 + .65 * facing) * dot(n.xz, n.xz);
  }
`
