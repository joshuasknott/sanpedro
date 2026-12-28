import { random, TAU } from '../math.ts'
import type { Site } from '../heritage/site.ts'
import type { Batch, V } from '../world/batch.ts'
import { porch } from './roofs.ts'

// Two small swatches in the existing cutout atlas. The folded fans occupy
// 64 × 80 texels and the patterned glaze repeats around each planter below.
export function porchSwatches(pixels: Uint8ClampedArray) {
  const rand = random(7153)
  for (let y = 3; y < 77; y++) {
    for (let x = 2; x < 62; x++) {
      const r = y / 76
      const line = ((x - 2) / 60) * 23
      const rib = Math.floor(line)
      const tip = 0.94 - 0.23 * Math.abs(rib / 11 - 1) + 0.05 * Math.cos(1.73 * rib)
      const offset = (line % 1) - 0.5 + 0.085 * r * Math.sin(rib * 12)
      if (r > tip || Math.abs(offset) > 0.56 - 0.17 * r - 0.29 * Math.pow(r / tip, 5)) continue
      const fold = 1 - Math.abs(offset) * 0.63 + Math.sin(rib * 3.14 + 0.9) * 0.11
      const a = fold * (0.93 + rand() * 0.23) * (0.71 + 0.35 * r)
      pixels.set([157 * a, 169 * a, 101 * a, 255], ((y + 128) * 256 + 192 + x) * 4)
    }
  }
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

// A pair of glazed pots sits on the stone landing, separate from the date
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
