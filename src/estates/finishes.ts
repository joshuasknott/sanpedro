import * as THREE from 'three'
import { clamp, mix, random } from '../math.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'

// Horizontal wrapping makes long runs of masonry independent of the number of
// panels. The first strip carries flat paint, a ceramic frieze and lantern glass.
export const finish = {
  lime: 1,
  stone: 2,
  timber: 3,
  louvre: 4,
  iron: 5,
  pavers: 6,
  privet: 7,
  screen: 8,
  ledge: 9,
  mesh: 10,
}
const size = 256,
  height = 128,
  strips = 11,
  rowsTotal = height * strips,
  maskRows = strips * 8

// Keep the same metre scale as the villa render. Atlas UVs are stretched
// over different size panels and cropped on low sills, so use them only to
// identify the surface, not to position the aggregate or rain streaks.
export const estateMap = `
  #include <map_fragment>
  float section = vMapUv.y * ${strips}.;
  float band = section - ${finish.privet}.;
  float strip = floor(section);
  vec2 gritSlope = vec2(0.);
  float film = 0.;
  vec2 dx = dFdx(vFinish), dy = dFdy(vFinish);
  if (band > 0. && band < 1.) {
    vec2 st = vec2(vMapUv.x * 1.54 + site.y * .073,
                   site.y * .547 + vMapUv.x * .213 + band * .23);
    vec3 leaves = texture2D(privet, st).rgb;
    diffuseColor.rgb = diffuseColor.rgb * .18 + leaves.g * vec3(.82,1.05,1.06)
                       + leaves * vec3(1.75,.95,1.6);
  } else if (strip == ${finish.lime}. || strip == ${finish.stone}. ||
             strip == ${finish.ledge}. || strip == ${finish.pavers}.) {
    bool lime = strip == ${finish.lime}.;
    bool brick = strip == ${finish.pavers}.;
    float reach = 1. - smoothstep(9., 34., vViewPosition.z);
    float soak = .55;
    if (reach > 0. && estateDetail) {
      vec2 st = vFinish * .64;
      vec2 gx = dx * .64, gy = dy * .64;
      float centre = textureGrad(grit, st, gx, gy).r;
      vec2 scale = vec2(.243,.069);
      float wash = textureGrad(grit, vFinish * scale, dx * scale, dy * scale).r - .27;
      float pores = centre - .27;
      soak += reach * clamp(-4.2 * wash - 1.7 * pores,-.41,.43);
      diffuseColor.rgb *= 1. + reach * clamp(wash * .85 + pores * 1.32,-.23,.14);
      // Keep the small relief just within arm's reach. Mip-filter both
      // neighbours with the centre footprint to avoid shimmer on a drive-by.
      if(vViewPosition.z < 8.) {
        vec2 stepUV = vec2(1./512.,0.);
        gritSlope = (vec2(textureGrad(grit,st+stepUV,gx,gy).r,
                          textureGrad(grit,st+stepUV.yx,gx,gy).r) - centre)
                    * (1. - smoothstep(2.,8.,vViewPosition.z)) * (lime ? 1.55 : 2.05);
      }
    }
    // Porous lime darkens gently, exposed paving holds more surface water.
    film = estateRain * (.48 + soak) * (brick ? 1. : lime ? .24 : .61);
    diffuseColor.rgb *= 1. - film * vec3(.37,.343,.31);
  }
`

export const estateNormal = `
  #include <normal_fragment_maps>
  if (dot(gritSlope,gritSlope) > 0.) {
    vec3 n = inverseTransformDirection(normal,viewMatrix) * faceDirection;
    vec3 slope = abs(n.y) > .55 ? vec3(gritSlope.x,0.,gritSlope.y)
       : vec3(n.z * gritSlope.x,gritSlope.y,-n.x * gritSlope.x);
    normal = normalize(normal - faceDirection * mat3(viewMatrix) * slope);
  }
`

export const estateLight = `
  if(lampScale > 0.)
    outgoingLight += diffuseColor.rgb * streetWall(site,inverseTransformDirection(normal,viewMatrix)) * lampScale;
  if (film > 0.) {
    float fresnel = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    vec3 sky = mix(vec3(.29,.34,.4),vec3(.013,.018,.031),estateDusk);
    outgoingLight += sky * film * (.035 + .55 * fresnel * fresnel * fresnel);
  }
  #include <opaque_fragment>
`

function atlas() {
  const data = new Uint8ClampedArray(size * rowsTotal * 4)
  const rnd = random(52833)
  const noise = Uint8Array.from({ length: 4096 }, () => rnd() * 256)
  const grain = (x: number, y: number) => noise[(y & 63) * 64 + (x & 63)] / 255
  function pixel(row: number, x: number, y: number, r: number, g = r, b = r, a = 255) {
    const i = ((row * height + y) * size + (x & 255)) * 4
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = a
  }

  // Soft limewash clouds wrap across the seam. The narrow runs begin at
  // coping joints (one slab every 32 texels), with different drying lengths.
  const washField = (x: number, y: number, step: number) => {
    const i = Math.floor(x / step),
      j = Math.floor(y / step),
      u = x / step - i
    const row = (v: number) => mix(grain(i, v), grain((i + 1) % (size / step), v), u)
    return mix(row(j), row(j + 1), y / step - j)
  }
  // A dry foot can clear the skirting altogether. Let neighbouring damp
  // patches wick higher through porous lime and the bottom stone courses.
  const splash = (y: number, cloud: number, fleck: number) => {
    const wet = clamp(1 - (y - 17) / (10 + 26 * (1 - cloud) + 13 * (1 - fleck)))
    return wet * (9 + 25 * (1 - fleck) + 21 * wet)
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < size; x++) {
      const dust = rnd() * 17 - 9
      // Little cobalt and ochre diamonds laid into the splayed entry walls.
      const u = Math.abs((x % 32) - 16),
        v = Math.abs(y - 65)
      if (v > 18) pixel(0, x, y, 255)
      else if (v > 15 || u + v < 4) pixel(0, x, y, 205, 139, 62)
      else if (u + v < 10 || u + v > 22) pixel(0, x, y, 44, 94, 126)
      else pixel(0, x, y, 241 + dust, 230 + dust, 202 + dust)

      // Curved clay covers over darker pan tiles, in the gap above the azulejos.
      if (y >= 88 && y < 111) {
        const barrel = Math.cos(((x + 0.5) * Math.PI) / 8)
        const sun = 196 + barrel * 44 + grain(x >> 4, 27) * 14 + dust * 0.6
        pixel(0, x, y, sun, sun - 9, sun - 16)
      }

      const cloud = washField(x, y, 32),
        fleck = washField(x, y, 8)
      // Fine trowel marks interrupt the broad mineral patches. Keep the
      // midtones below white so the sun-facing render retains its relief.
      const lime = washField((x + 8 * fleck) % size, y + 5 * cloud + 73, 16)
      const wash = 209 + dust * 0.55 + cloud * 19 + lime * 22 + fleck * 20

      // The courtyard drip edge covers the last nine rows of the wall.
      // Narrow runoff and its softer fringe extend below that return.
      const joint = (x + 16) >> 5,
        trail = grain(joint % 8, 42)
      const dx = Math.abs(((x + 16) % 32) - 16 + 2 * fleck - 1)
      const fall = clamp(1 - (122 - y) / (12 + 35 * trail))
      const drip = fall * (clamp(1 - dx / (1.4 + 2 * trail)) + 0.46 * clamp(1 - dx / 7))
      const lip = clamp((y - 108 - 6 * lime) / 12)
      const stain = splash(y, cloud, fleck) + (8 + 24 * trail) * drip
      const tone = wash - 37 * lip - stain
      pixel(finish.lime, x, y, tone, tone - stain * 0.09, tone - stain * 0.23 - 2)

      // Ashlar with staggered courses, stepped edges, shaded joints and a lit arris.
      const cy = Math.floor((y + 0.9 * grain(x >> 3, y >> 4)) / 17)
      const sx = x + (cy % 2) * 17 + cy * 5 + 1.5 * grain(x >> 4, y >> 2)
      const sy = (y + 1.5 * grain(x >> 3, cy)) % 17
      const stone = 184 + grain(sx >> 5, cy) * 62 + dust + grain(x >> 2, y >> 2) * 12
      const join = Math.min(sx % 32, sy)
      const light = join < 1.1 ? 0.62 : join < 2.2 ? 1.13 : 1
      pixel(finish.stone, x, y, stone * light, (stone - 5) * light, (stone - 14) * light)

      const fibre = grain(x + Math.round(Math.sin(y * 0.048 + (x >> 4))), y >> 5)
      const board = 197 + 38 * grain(x >> 4, 0) + fibre * 24 + dust * 0.6
      pixel(finish.timber, x, y, x % 16 === 0 ? 92 : x % 16 === 1 ? 254 : board)
      pixel(finish.louvre, x, y, y % 9 === 0 ? 67 : y % 9 === 1 ? 255 : 174 + (y % 9) * 8 + dust * 0.35)
      // Genuine openings between stiles, including their shadows at midday.
      const bar = x % 16,
        rail = y < 27 || (y > 100 && y < 104) || (y > 30 && y < 34)
      const opening = !rail && bar > 2 && !(y > 105 && Math.abs(bar - 1) < (125 - y) * 0.19)
      pixel(
        finish.iron,
        x,
        y,
        bar === 1 || (y % 10 === 1 && rail) ? 252 : 182,
        undefined,
        undefined,
        opening ? 0 : 255,
      )

      const brick = x + 16 * ((y >> 4) % 2)
      const base = 209 + 36 * grain(brick >> 5, y >> 4) + dust
      pixel(finish.pavers, x, y, (brick & 31) === 0 || (y & 15) === 0 ? 133 : base)
      const shade = 73 + 57 * cloud + 46 * fleck + dust
      pixel(finish.privet, x, y, shade - 14, shade, shade + 4)
      // Green-coated diamond wire on the orchard and fallow plots.
      // One texel to either side of the diagonal softens the distant mip.
      const wire = Math.min((x + y) & 7, (x - y) & 7)
      const strand = wire === 0 || y === 11 || y === 117
      pixel(finish.mesh, x, y, 195 + grain(x, y) * 60, undefined, undefined, strand ? 255 : 0)

      // Three courses of pierced concrete blocks. Four lobes meet around
      // each opening, with a shaded upper reveal and a sunlit lower edge.
      if (y < 80) {
        const dx = Math.abs((x % 32) - 15.5) * 0.75,
          dy = ((y + 20) % 24) - 11.5
        const edge = Math.hypot(Math.max(dx, Math.abs(dy)) - 4.05, Math.min(dx, Math.abs(dy))) - 4.25
        const joint = dx > 11.5 || Math.abs(dy) > 11
        const lime = edge < 1.9 ? 185 - dy * 8 : joint ? 209 : 246 + dust * 0.6
        pixel(finish.screen, x, y, lime, lime, lime - 3, edge < 0 ? 0 : 255)
      } else {
        const blade = (y + 6) % 10
        const tint = blade === 7 ? 255 : 150 + blade * 12
        pixel(finish.screen, x, y, tint, tint, tint, blade > 7 ? 0 : 255)
      }
    }
  }

  // Split-face limestone. Vary the bed heights and slab lengths independently
  // and wrap the last block back to the first texel of its course.
  const cut = random(7651)
  for (let bottom = 0; bottom < height;) {
    const rows = 7 + Math.floor(cut() * 9)
    const shift = Math.floor(cut() * size)
    for (let start = 0; start < size;) {
      let width = 13 + Math.floor(cut() * 38)
      if (size - start - width < 12) width = size - start
      const tone = 191 + 50 * cut(),
        warmth = cut() * 17
      for (let i = 0; i < width; i++) {
        const x = (start + i + shift) % size
        for (let j = 0; j < rows && bottom + j < height; j++) {
          const y = bottom + j
          const edge = j === 0 || i === 0 ? -54 : j === rows - 1 ? 16 : 0
          const damp = y < 66 ? splash(y, washField(x, y, 32), washField(x, y, 8)) : 0
          const value = tone + edge + washField(x, y, 4) * 22 + grain(x, y) * 21 - 21 - damp * 0.48
          pixel(finish.ledge, x, y, value, value - warmth * 0.42, value - warmth - damp * 0.1)
        }
      }
      start += width
    }
    bottom += rows
  }
  // Stamp tapered leaves in small lit and shaded groups. One darker half
  // suggests the fold along the midrib. Wrap X so the solid bed tiles.
  function leaf(strip: number, x: number, y: number, dx: number, dy: number, light: number) {
    const length = Math.hypot(dx, dy)
    const extent = Math.ceil(length * 0.5)
    const cx = Math.round(x + dx / 2),
      cy = Math.round(y + dy / 2)
    for (let j = -extent; j <= extent; j++)
      for (let i = -extent; i <= extent; i++) {
        const along = (i * dx + j * dy) / (length * length)
        const across = (j * dx - i * dy) / length
        const edge = length * 0.24 * (1 - 4 * along * along) - Math.abs(across)
        if (strip === finish.privet) {
          if (edge < -0.95 || cy + j < 0 || cy + j >= height) continue
          // A narrow occluded edge separates overlapping blades. Blend
          // fractional texels here, leaving the cutout sprays binary.
          const p = ((strip * height + cy + j) * size + ((cx + i) & 255)) * 4
          const cover = clamp(edge + 0.54)
          const under = 1 - 0.32 * clamp(edge + 0.95)
          const tip = along + 0.5
          const tone = light + tip * 61 + (across > 0 ? 22 : -18)
          data[p] = mix(data[p] * under, tone - 18 + tip * 44, cover)
          data[p + 1] = mix(data[p + 1] * under, tone + 7, cover)
          data[p + 2] = mix(data[p + 2] * under, tone - tip * 44, cover)
        } else {
          if (Math.abs(across) > length * 0.26 * (1 - 4 * along * along)) continue
          const tone = light + along * 27 + (across > 0 ? 19 : -13)
          pixel(strip, cx + i, cy + j, tone, tone + 5, tone - 17)
        }
      }
  }
  // Opposite pairs emerge from each twig. Lay down dark broad leaves
  // first, then shorter sprigs with a common direction and light level.
  for (let i = 0; i < 750; i++) {
    const x = rnd() * size,
      y = rnd() * height
    const outer = i >= 430
    const sun = (outer ? 109 : 76) + 83 * washField(x, y, 32) + 21 * washField(x, y, 8) + rnd() * 29
    const angle = -0.28 + rnd() * 3.7
    for (let k = 0; k < 4; k++) {
      const tip = k >= 2
      const a = angle + (k % 2 ? 1 : -1) * ((tip ? 0.32 : 0.88) + rnd() * 0.58)
      const reach = (outer ? 5.8 : 8.5) + rnd() * 4.1 - (tip ? 1.2 : 0)
      const offset = tip ? reach * 0.63 : 0
      leaf(
        finish.privet,
        x + Math.cos(angle) * offset,
        y + Math.sin(angle) * offset,
        Math.cos(a) * reach,
        Math.sin(a) * reach,
        sun + rnd() * 38 - (tip ? 6 : 25),
      )
    }
  }

  // Two cutout sprays beneath the ceramic strip. The thin branching stems
  // start in the bed and carry successively lighter pairs of leaves.
  for (let y = 0; y < 42; y++) {
    for (let x = 32; x < 224; x++) pixel(0, x, y, 186, 198, 163, 0)
  }
  for (const start of [32, 128]) {
    for (let i = 0; i < 15; i++) {
      const lean = (i - 7) / 7
      const reach = Math.floor((21 + 12 * rnd()) * (1 - 0.48 * Math.abs(lean)))
      const stem = (y: number) => start + 48 + Math.round(lean * (23 + y * 0.75))
      for (let y = 0; y <= reach; y++) {
        pixel(0, stem(y), y, 146, 150, 93)
        if (y < 3 || (reach - y) % 5) continue
        for (const sign of [-1, 1]) {
          const light = 132 + rnd() * 68 + y * 1.76
          leaf(0, stem(y), y, (3 + 2.9 * rnd()) * sign, 1.1 + 3.3 * rnd(), light)
        }
      }
    }
  }

  const t = new THREE.DataTexture(new Uint8Array(data.buffer), size, rowsTotal)
  t.name = 'Guadalmina · acabados'
  t.wrapS = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.anisotropy = 1
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function finishMaps() {
  // One tiny mask lets the dusk toggle light only the frosted glass, without
  // separate per-gate materials, draw calls, point lights or shader patches.
  const glow = new Uint8Array(maskRows * 4)
  glow.fill(255, 7 * 4, 8 * 4)
  const mask = new THREE.DataTexture(glow, 1, maskRows)
  mask.needsUpdate = true
  return { map: atlas(), emissiveMap: mask }
}

// WorldView constructs all four districts synchronously. Drop our references
// before the next load so only the materials own the textures after setup.
let sharedMaps: ReturnType<typeof finishMaps> | undefined
export function finishes() {
  if (!sharedMaps) {
    sharedMaps = finishMaps()
    queueMicrotask(() => {
      sharedMaps = undefined
    })
  }
  return new THREE.MeshLambertMaterial({
    name: 'Guadalmina · muros y cancelas',
    vertexColors: true,
    side: THREE.DoubleSide,
    ...sharedMaps,
    alphaTest: 0.35,
    emissive: 0xffc070,
    emissiveIntensity: 0,
  })
}

export class Work extends Batch {
  // Keep Batch.box and Batch.cylinder confined to the untextured strip.
  override quad(a: V, b: V, c: V, d: V, color: number) {
    super.quad(a, b, c, d, color, 0, 0, 0, 20 / rowsTotal)
  }

  face(a: V, b: V, c: V, d: V, color: number, strip: number, across: number, offset = 0, low = 1, high = 1) {
    super.quad(a, b, c, d, color, across, 116 / rowsTotal, offset, (strip * height + 6) / rowsTotal, low, high)
  }

  // Crop courses in texels instead of squeezing the whole strip into a low sill.
  course(
    a: V,
    b: V,
    c: V,
    d: V,
    color: number,
    strip: number,
    across: number,
    offset: number,
    start: number,
    rows: number,
    low = 1,
  ) {
    super.quad(a, b, c, d, color, across, rows / rowsTotal, offset, (strip * height + start) / rowsTotal, low)
  }

  privet(p: V, color: number, u: number, row: number, light: number) {
    return this.vertex(p, color, u, (finish.privet * height + row) / rowsTotal, light)
  }

  spray(a: V, b: V, c: V, d: V, color: number, variant: number) {
    super.quad(a, b, c, d, color, 94 / 256, 38 / rowsTotal, (33 + variant * 96) / 256, 1 / rowsTotal, 0.69, 1.36)
  }

  tile(a: V, b: V, c: V, d: V, repeats: number) {
    super.quad(a, b, c, d, 0xffffff, repeats, 32 / rowsTotal, 0, 49 / rowsTotal)
  }

  glass(a: V, b: V, c: V, d: V) {
    super.quad(a, b, c, d, 0xeee4c9, 0, 0, 0, 7.5 / maskRows)
  }
}
