import { clamp, random } from '../math.ts'

// Four by two 256 px cells. Positive V points up the street. Keep broad
// transparent gutters for the anisotropic footprint near the horizon.
const size = 256
const pitch = size * 4
const pixel = (slot: number, x: number, y: number) =>
  4 * ((Math.floor(slot / 4) * size + y) * pitch + (slot % 4) * size + x)
const repeat = (x: number, period: number) => Math.abs(x - Math.round(x / period) * period)
type Pixels = Uint8Array

// Reuse one period of the low-frequency staining across the castings and repairs.
const wave = Float32Array.from({ length: 1024 }, (_, i) => Math.sin((i * Math.PI) / 512))
const stain = (p: number) => wave[p & 1023]

// A small foundry stamp for the water company's access lid.
const agua = [
  '01110 01110 10001 01110',
  '10001 10000 10001 10001',
  '10001 10000 10001 10001',
  '11111 10111 10001 11111',
  '10001 10001 10001 10001',
  '10001 10001 10001 10001',
  '10001 01110 01110 10001',
]

function iron(data: Pixels, slot: number, rand: () => number) {
  const relief = new Float32Array(size * size)
  const drain = slot === 2,
    origin = pixel(slot, 0, 0)
  for (let y = 8; y < 248; y++)
    for (let x = 8; x < 248; x++) {
      const i = origin + 4 * (pitch * y + x)
      const a = x - 127.5,
        b = y - 127.5,
        u = Math.abs(a),
        v = Math.abs(b)
      const r = drain ? Math.max(u, v) : Math.sqrt(u * u + v * v)
      const grit = rand() - 0.5
      // Broken tar collar, exposed aggregate and damp halo at the joint.
      if (r > 103) {
        const d = r + grit * 4 + 1.1 * stain(a * 39 + b * 29)
        const rock = d > 107 && d < 112 ? 43 + 27 * grit : 25
        data[i] = rock + 4
        data[i + 1] = rock + 2
        data[i + 2] = rock
        data[i + 3] = 190 * clamp((118 - d) / 16)
        continue
      }
      let h = 2,
        grey = 54
      if (r > 100 || (r > 91 && r < 94)) {
        h = -1
        grey = 23
      } else if (r >= 94) {
        grey = 76
        h = 3
      } else if (drain) {
        // Black throat, shallow inner lip and two banks of round-ended
        // slots across the direction of travel, with a central spine.
        const dx = Math.max(0, Math.abs(u - 43) - 31)
        const dy = repeat(b, 13)
        const d = (dx * dx) / 3 + dy * dy
        if (d < 15) {
          grey = 11
          h = -2
        } else if (d < 21) {
          grey = 33
          h = 0
        } else {
          grey = 65
          h = 3
        }
        if ((u - 85) ** 2 + (v - 82) ** 2 < 14) {
          grey = 18
          h = 0
        }
      } else if ((u - 75) ** 2 + v * v * 0.43 < 19) {
        h = -2
        grey = 16
      } else if (Math.abs(r - 85) < 1.7 || Math.abs(r - 32) < 2) {
        h = 3.8
        grey = 80
      } else if (r < 30) {
        if (slot === 0) {
          const row = agua[Math.floor(3.5 - b / 2.5)]
          if (row?.[Math.floor(11.5 + a / 2.2)] === '1') {
            h = 4
            grey = 84
          }
        } else if (u < 20 && v < 15 && repeat(b + Math.sin(a * 0.22) * 2.6, 10) < 2) {
          h = 4
          grey = 84
        }
      } else if (r > 37 && r < 81) {
        // Two distinct anti-slip castings, staggered lozenges and studs.
        const q = repeat(a + (Math.round(b / 11) % 2) * 8, 16),
          w = repeat(b, 11)
        const raised = slot === 0 ? q * 0.65 + w < 4.2 : q * q + w * w < 12
        if (raised) {
          h = 4
          grey = 74
        }
      }
      relief[y * size + x] = h
      const oxide = clamp(0.45 * stain(a * 21 + b * 8) + 0.4 * stain(b * 34) + grit - 0.29)
      const c = grey + grit * (grey < 20 ? 7 : 22)
      data[i] = c + 20 * oxide
      data[i + 1] = c + 1
      data[i + 2] = c + 1 - oxide * 8
      data[i + 3] = 250
    }
  // Bake bevel light and occlusion into the albedo. Dynamic scene shadows
  // still cross the complete assembly, including the exposed edges.
  for (let y = 9; y < 247; y++)
    for (let x = 9; x < 247; x++) {
      const k = y * size + x,
        i = origin + 4 * (pitch * y + x)
      const slope = relief[k + 1] - relief[k - 1] + relief[k - size] - relief[k + size]
      const shade = clamp(slope * 10, -31, 49)
      if (relief[k] >= 1) {
        data[i] += shade
        data[i + 1] += shade
        data[i + 2] += shade
      }
    }
}

function patch(data: Pixels, slot: number, rand: () => number) {
  // Narrow saw cuts, a stepped excavation and a skewed old reinstatement.
  const skew = slot === 5 ? 0.08 : 0.013
  for (let y = 8; y < 248; y++) {
    const origin = pixel(slot, 0, y)
    const left = (slot === 4 && y < 91 ? 61 : 30) + (y - 123) * skew + 1.5 * Math.sin(y * 0.082)
    const right = 224 + (y - 123) * skew + Math.sin(y * 0.21)
    for (let x = Math.floor(left - 13); x < right + 13; x++) {
      const grit = rand() - 0.5
      const edge = Math.min(x - left, right - x, 2 * (y - 24), 2 * (231 - y - x * 0.022))
      const d = edge + 5 * grit + stain((x + y) * 46)
      if (d < -9) continue
      const i = origin + x * 4
      const joint = Math.abs(d) < 2.8
      const mottling = stain(x * 15 + y * 10) + stain(y * 31 - x * 5)
      const c = (joint ? 19 : 36 + mottling * 2) + grit * (joint ? 13 : 37)
      data[i] = c
      data[i + 1] = c + 1
      data[i + 2] = c + 2
      data[i + 3] = joint ? 145 + 35 * grit : d < 0 ? (9 + d) * 7 : 84 + 29 * grit + 8 * mottling
    }
  }
}

function seam(data: Pixels, slot: number, rand: () => number) {
  // The tar line wanders on two scales and feathers out at each end.
  function trace(x: number, y: number, n: number, dir: number) {
    let drift = 0
    for (let t = 0; t < n; t++) {
      if (!(t % 7)) drift = (rand() - 0.5) * 2.5
      x += drift + dir + (rand() - 0.5) * 3
      if (x < 18 || x > 237) break
      if (!dir && (t === 81 || t === 146)) trace(x, y + t, 37, t < 100 ? 1.4 : -1.7)
      const taper = clamp(Math.min(dir ? 1 : t / 32, (n - t) / 28))
      for (let k = -5; k <= 5; k++) {
        const i = pixel(slot, Math.round(x) + k, y + t)
        const width = dir ? 0.83 : 1.62
        const weight = clamp(width + 0.6 - Math.abs(k + Math.round(x) - x))
        const alpha = taper * (18 + weight * (110 + 52 * rand()))
        if (alpha <= data[i + 3]) continue
        data[i] = 23
        data[i + 1] = 23
        data[i + 2] = 24
        data[i + 3] = alpha
      }
    }
  }
  trace(slot === 6 ? 115 : 142, 12, 231, 0)
}

// Offline bake, from the project root with Node 24 and Pillow:
// node --input-type=module -e "import { atlas } from './src/roadwear/atlas.ts'; process.stdout.write(atlas())" | \
// python -c "from PIL import Image; import sys; Image.frombytes('RGBA',(1024,512),sys.stdin.buffer.read()).save('public/art/castings.webp', quality=92)"
export function atlas() {
  const data = new Uint8Array(pitch * size * 2 * 4)
  for (let slot = 0; slot < 8; slot++) {
    const rand = random(7103 + slot * 9881)
    if (slot < 3) iron(data, slot, rand)
    else if (slot < 6) patch(data, slot, rand)
    else seam(data, slot, rand)
  }
  return data
}
