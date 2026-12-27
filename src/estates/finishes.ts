import * as THREE from 'three'
import { mix, random } from '../math.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'

// Horizontal wrapping makes long runs of masonry independent of the number of
// panels. The first strip carries flat paint, a ceramic frieze and lantern glass.
export const finish = { lime: 1, stone: 2, timber: 3, louvre: 4, iron: 5, pavers: 6, privet: 7 }
const size = 256,
  height = 128

function atlas() {
  const data = new Uint8ClampedArray(size * height * 8 * 4)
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

      const cloud = washField(x, y, 32),
        fleck = washField(x, y, 8)
      const joint = (x + 16) >> 5,
        dx = Math.abs(((x + 16) % 32) - 16 + fleck - 0.5)
      const trail = grain(joint % 8, 42)
      const drip = Math.max(0, 1 - dx / (1.6 + 3 * trail)) * Math.max(0, 1 - (122 - y) / (9 + 29 * trail))
      const lip = Math.max(0, (y - 115) / 7)
      const splash = Math.max(0, 1 - (y - 19) / (14 + 15 * cloud + 7 * fleck))
      const stain = (15 + 16 * fleck) * splash ** 2 + (8 + 23 * trail) * drip ** 2
      const wash = 235 + dust * 0.59 + cloud * 15 + fleck * 7 - lip * 34 - stain
      pixel(finish.lime, x, y, wash, wash - stain * 0.09, wash - stain * 0.23 - 2)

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
      pixel(finish.privet, x, y, 83 + 85 * cloud + 34 * fleck + dust)
    }
  }
  // Stipple the clipped crown with short overlapping leaves, lit on one edge.
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(rnd() * size),
      y = Math.floor(rnd() * (height - 2))
    const a = rnd() > 0.5 ? 1 : -1
    const leaf = 133 + 108 * rnd()
    pixel(finish.privet, x, y, leaf * 0.75)
    pixel(finish.privet, x + a, y, leaf)
    pixel(finish.privet, x + a, y + 1, leaf, leaf + 5, leaf - 18)
    pixel(finish.privet, x + a * 2, y + 1, leaf * 1.08)
  }

  // Two small privet sprays in the unused margin below the ceramic strip.
  // Stems root in the solid crown, with paired leaves fanning out from them.
  for (let y = 0; y < 42; y++) {
    for (let x = 32; x < 224; x++) pixel(0, x, y, 186, 198, 163, 0)
  }
  for (const start of [32, 128]) {
    for (let i = 0; i < 15; i++) {
      const lean = (i - 7) / 7
      const reach = Math.floor((21 + 13 * rnd()) * (1 - 0.48 * Math.abs(lean)))
      const stem = (y: number) => start + 48 + Math.round(lean * (23 + y * 0.75))
      for (let y = 0; y <= reach; y++) {
        pixel(0, stem(y), y, 146, 150, 93)
        if (y % 4) continue
        for (const side of [-1, 1]) {
          const light = 147 + rnd() * 69 + y
          const tilt = rnd() * 0.95
          for (let k = 0; k < 6; k++) {
            const x = stem(y) + k * side,
              h = y + Math.round(tilt * k)
            pixel(0, x, h, light * 0.77)
            pixel(0, x, h + 1, light, light + 9, light - 23)
            if (k > 0 && k < 5) pixel(0, x, h + 2, light, light + 9, light - 23)
          }
        }
      }
    }
  }

  const t = new THREE.DataTexture(new Uint8Array(data.buffer), size, height * 8)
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

export function finishes() {
  // One tiny mask lets the dusk toggle light only the frosted glass, without
  // separate per-gate materials, draw calls, point lights or shader patches.
  const glow = new Uint8Array(64 * 4)
  glow.fill(255, 7 * 4, 8 * 4)
  const mask = new THREE.DataTexture(glow, 1, 64)
  mask.needsUpdate = true
  return new THREE.MeshLambertMaterial({
    name: 'Guadalmina · muros y cancelas',
    vertexColors: true,
    side: THREE.DoubleSide,
    map: atlas(),
    alphaTest: 0.35,
    emissiveMap: mask,
    emissive: 0xffc070,
    emissiveIntensity: 0,
  })
}

export class Work extends Batch {
  // Keep Batch.box and Batch.cylinder confined to the untextured strip.
  override quad(a: V, b: V, c: V, d: V, color: number) {
    super.quad(a, b, c, d, color, 0, 0, 0, 0.02)
  }

  face(a: V, b: V, c: V, d: V, color: number, strip: number, across: number, offset = 0, low = 1, high = 1) {
    super.quad(a, b, c, d, color, across, 0.113, offset, strip / 8 + 0.006, low, high)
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
    super.quad(a, b, c, d, color, across, rows / 1024, offset, strip / 8 + start / 1024, low)
  }

  spray(a: V, b: V, c: V, d: V, color: number, variant: number) {
    super.quad(a, b, c, d, color, 94 / 256, 38 / 1024, (33 + variant * 96) / 256, 1 / 1024, 0.69, 1.36)
  }

  tile(a: V, b: V, c: V, d: V, repeats: number) {
    super.quad(a, b, c, d, 0xffffff, repeats, 32 / 1024, 0, 49 / 1024)
  }

  glass(a: V, b: V, c: V, d: V) {
    super.quad(a, b, c, d, 0xeee4c9, 0, 0, 0, 7.5 / 64)
  }
}
