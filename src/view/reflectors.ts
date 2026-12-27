import { clamp, Grid } from '../math.ts'
import type { Streets } from '../world/town.ts'
import type { Planting } from '../trees/planting.ts'

// A moving, world-aligned 80 m square covers all rays that can reach the
// car. No colour captures or additional scene renders. At each occupied
// half-metre cell we store the bottom and top of a reflector, plus its tint.
// The lower boundary is important: a tree crown lets the skyline pass below.
export const pixels = 160
const metres = pixels / 2
const shapes = {
  pine: [4.95, 7.9, 2.86],
  gum: [4.01, 9.82, 5.2],
  carob: [3.11, 4.76, 2.55],
  date: [4.2, 7.45, 2.4],
  fan: [2.84, 10.1, 2.2],
  orange: [1.94, 3.62, 1.78],
}
type Crown = keyof typeof shapes

export class Reflectors {
  readonly data = new Uint8Array(pixels * pixels * 4)
  x = Infinity
  z = Infinity
  bottom = 0
  private streets: Streets
  private grid = new Grid<Planting | number[]>(32)
  private seen = new Set<number[]>()
  private crossings: number[] = []

  constructor(streets: Streets, plants: readonly Planting[]) {
    this.streets = streets
    for (const p of plants) if (p.kind in shapes) this.grid.add(p.x, p.z, p, 0)
    for (const b of streets.data.buildings) {
      let x0 = b[2],
        z0 = b[3],
        x1 = x0,
        z1 = z0
      for (let i = 4; i < b.length; i += 2) {
        x0 = Math.min(x0, b[i])
        x1 = Math.max(x1, b[i])
        z0 = Math.min(z0, b[i + 1])
        z1 = Math.max(z1, b[i + 1])
      }
      this.grid.add(x0, z0, b, 0, x1, z1)
    }
  }

  // Use integer origins so a world sample has the same footprint through
  // each refresh. Refresh only after the car has moved at least ten metres on one axis.
  move(x: number, z: number) {
    if (Math.abs(this.x + metres / 2 - x) < 10 && Math.abs(this.z + metres / 2 - z) < 10) return false
    this.x = Math.round(x) - metres / 2
    this.z = Math.round(z) - metres / 2
    this.bottom = Math.floor(this.streets.height(x, z)) - 16
    this.data.fill(0)
    this.seen.clear()
    const step = this.grid.step
    for (let i = Math.floor((this.x - 10) / step); i * step <= this.x + metres + 10; i++)
      for (let j = Math.floor((this.z - 10) / step); j * step <= this.z + metres + 10; j++)
        for (const p of this.grid.at(i * step, j * step)) {
          if (Array.isArray(p)) {
            if (!this.seen.has(p)) this.seen.add(p)
          } else this.canopy(p)
        }
    for (const b of this.seen) this.building(b)
    return true
  }

  private building(b: number[]) {
    const hits = this.crossings
    let min = b[3],
      max = b[3]
    for (let i = 5; i < b.length; i += 2) {
      min = Math.min(min, b[i])
      max = Math.max(max, b[i])
    }
    const start = Math.max(0, Math.ceil((min - this.z) * 2 - 0.5)),
      end = Math.min(pixels, Math.ceil((max - this.z) * 2 - 0.5))
    const base = this.streets.height(b[2], b[3]) - this.bottom
    const low = clamp(Math.round(base * 4), 0, 254),
      high = clamp(Math.round((base + b[0] * 3.18 + 0.38) * 4), 1, 255)
    for (let row = start; row < end; row++) {
      const z = this.z + (row + 0.5) * 0.5
      hits.length = 0
      for (let i = 2, j = b.length - 2; i < b.length; j = i, i += 2) {
        if (b[i + 1] > z === b[j + 1] > z) continue
        const x = b[i] + ((b[j] - b[i]) * (z - b[i + 1])) / (b[j + 1] - b[i + 1])
        hits.push(Math.ceil((x - this.x) * 2 - 0.5))
      }
      if (hits.length > 2) hits.sort((a, b) => a - b)
      else if (hits.length === 2 && hits[0] > hits[1]) hits.reverse()
      for (let i = 1; i < hits.length; i += 2) {
        const stop = Math.min(pixels, hits[i])
        for (let x = Math.max(hits[i - 1], 0); x < stop; x++) {
          const k = (row * pixels + x) * 4
          this.data[k] = low
          this.data[k + 1] = high
          this.data[k + 2] = 42
          this.data[k + 3] = 255
        }
      }
    }
  }

  private canopy(p: Planting) {
    const [width, y, half] = shapes[p.kind as Crown]
    const r = width * p.width * 2
    const cx = (p.x - this.x) * 2 - 0.5,
      cz = (p.z - this.z) * 2 - 0.5
    if (cx + r < 0 || cx - r >= pixels || cz + r < 0 || cz - r >= pixels) return
    const centre = this.streets.height(p.x, p.z) + y * p.height - this.bottom
    const limit = Math.min(pixels - 1, Math.floor(cx + r))
    for (let j = Math.max(0, Math.ceil(cz - r)); j <= cz + r && j < pixels; j++) {
      const dz = (j - cz) / r
      for (let i = Math.max(0, Math.ceil(cx - r)); i <= limit; i++) {
        const dx = (i - cx) / r
        const q = 1 - dx * dx - dz * dz
        if (q <= 0) continue
        const k = (j * pixels + i) * 4
        const extent = Math.sqrt(q) * half * p.height
        const top = clamp(Math.round((centre + extent) * 4), 1, 255)
        if (this.data[k + 1] >= top) continue
        this.data[k] = clamp(Math.round((centre - extent) * 4), 0, 254)
        this.data[k + 1] = top
        this.data[k + 2] = Math.round(170 + 60 * q)
        this.data[k + 3] = 255
      }
    }
  }
}
