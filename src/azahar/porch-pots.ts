import { random, TAU } from '../math.ts'
import type { Site } from '../heritage/site.ts'
import type { Batch, V } from '../world/batch.ts'
import { porch } from './roofs.ts'

// Preserve the full width of the fan's narrow rays. Packing their long
// axis into 48 rows leaves a 64 × 32 strip for the two Washingtonias.
export function porchSwatches(pixels: Uint8ClampedArray) {
  const rand = random(7153)
  for (let y = 3; y < 77; y++) {
    const row = 130 + Math.round(((y - 2) * 44) / 76)
    for (let x = 2; x < 62; x++) {
      const r = y / 76
      const line = ((x - 2) / 60) * 23
      const rib = Math.floor(line)
      const tip = 0.94 - 0.23 * Math.abs(rib / 11 - 1) + 0.05 * Math.cos(1.73 * rib)
      const offset = (line % 1) - 0.5 + 0.085 * r * Math.sin(rib * 12)
      if (r > tip || Math.abs(offset) > 0.56 - 0.17 * r - 0.29 * Math.pow(r / tip, 5)) continue
      const fold = 1 - Math.abs(offset) * 0.63 + Math.sin(rib * 3.14 + 0.9) * 0.11
      const a = fold * (0.93 + rand() * 0.23) * (0.71 + 0.35 * r)
      pixels.set([157 * a, 169 * a, 101 * a, 255], (row * 256 + 192 + x) * 4)
    }
  }
  palmSkin(pixels)
  for (let j = 0; j < 48; j++) {
    for (let i = 0; i < 64; i++) {
      const u = (i - 2) / 60,
        v = (j - 2) / 44
      const x = u - 0.5,
        y = (v - 0.5) * 1.94
      const angle = Math.atan2(y, x)
      const radius = Math.hypot(x, y)
      const star = Math.abs(radius - 0.28 - 0.095 * Math.cos(8 * angle))
      const band = Math.abs(Math.abs(v - 0.5) - 0.354)
      const ink = star < 0.043 || radius < 0.11 || band < 0.023 || Math.abs(radius - 0.45) < 0.016
      const d = 0.88 + rand() * 0.18
      const paint = ink ? [63 * d, 95 * d, 137 * d] : [229 * d, 230 * d, 216 * d]
      pixels.set([...paint, 255], ((j + 208) * 256 + 192 + i) * 4)
    }
  }
}

// Weathered leaf bases wrap the stem. Crossed furrows separate the
// sheaths, with a pale cut lip and dark checking along the fibres.
function palmSkin(pixels: Uint8ClampedArray) {
  const rand = random(2231)
  const paint = (x: number, y: number, r: number, g: number, b: number) =>
    pixels.set([r, g, b, 255], ((176 + y) * 256 + 192 + x) * 4)
  // The stem runs across the atlas. The 28-pixel pattern wraps inside
  // the gutters. Leave four clear columns next to the glossy leaflets.
  for (let y = 0; y < 32; y++) {
    const u = ((y + 26) % 28) / 28
    const grain = rand()
    let fibre = 0
    for (let x = 4; x < 40; x++) {
      const v = ((x + 22) % 28) / 28
      const bias = 0.088 * Math.sin(TAU * u) + 0.077 * Math.sin(TAU * (2 * v - u))
      const a = 3 * v + u + bias
      const b = 3 * v - u + 0.19 * Math.sin(TAU * v + 0.32) + 0.5
      const seam = Math.min(a - Math.floor(a), b - Math.floor(b))
      fibre = fibre * 0.67 + rand() * 20 - 10
      const cut = seam < 0.11 ? -42 : seam < 0.22 ? 28 : seam < 0.31 ? 8 : 0
      const tone = cut + fibre + (grain - 0.5) * 21 + (rand() - 0.5) * 36
      paint(x, y, 102 + tone, 77 + tone * 0.85, 58 + tone * 0.73)
    }
  }
  // One ragged, split petiole. Thin strands outlast the broken edge.
  for (let x = 1; x < 23; x++) {
    const u = (x - 11.5) / 10
    const rim = 21 + 4 * Math.sin(u * 4.9) - 6 * Math.exp(-u * u * 26) + rand() * 4
    const strand = rand() * 34 - 17
    const end = Math.min(30, rim + rand() ** 4 * 10)
    for (let y = 1; y < end; y++) {
      const w = Math.abs(u + Math.sin(y * 0.25) * 0.07)
      if (w > 0.59 + 0.36 * Math.sin((Math.PI * y) / 30) + rand() * 0.12) continue
      const grain = strand + rand() * 23 - 12 + Math.cos(17 * u + 0.11 * y) * 13
      const lip = y > rim - 2 ? 38 : y > rim - 4 ? -21 : 0
      const tone = grain + lip + 1.45 * y - 24 * w
      paint(40 + x, y, 119 + tone, 85 + tone * 0.88, 56 + tone * 0.7)
    }
  }
}

// A pair of glazed pots sits on the stone landing, separate from the fan
// palms rooted in the circular planters out in the two reflecting basins.
export function porcelain(site: Site, batch: Batch, y: number, side: number): V {
  const [x, , z] = porch(1.66 * side, 0, 0.932)
  const lathe = [
    [0, 0.137],
    [0.069, 0.181],
    [0.249, 0.217],
    [0.294, 0.213],
    [0.321, 0.232],
    [0.324, 0.179],
  ]
  const at = (angle: number, [dy, r]: number[]): V => [x + r * Math.cos(angle), y + dy, z + r * Math.sin(angle)]
  const steps = 16
  for (let i = 0; i < steps; i++) {
    const a = (i * TAU) / steps,
      b = ((i + 1) * TAU) / steps
    for (let k = 1; k < lathe.length; k++) {
      const lo = lathe[k - 1],
        hi = lathe[k]
      const shade = 0.61 + 0.28 * (0.5 + 0.5 * Math.cos(a - 0.83))
      batch.quad(
        at(b, lo),
        at(a, lo),
        at(a, hi),
        at(b, hi),
        0xffffff,
        -30 / 256,
        ((hi[0] - lo[0]) * 44) / 0.324 / 256,
        (194 + 30 * ((i % 2) + 1)) / 256,
        (210 + (44 * lo[0]) / 0.324) / 256,
        shade * (0.56 + lo[0] * 1.28),
        shade * (0.56 + hi[0] * 1.28),
      )
    }
  }
  site.fine.cylinder(x, y + 0.272, z, 0.18, 0.184, 0.027, 12, 0x534130)
  return [x, y + 0.297, z]
}
