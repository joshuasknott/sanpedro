import { random } from '../math.ts'
import type { Planting } from './planting.ts'
import pockets from '../estates/gardens.json' with { type: 'json' }

export interface WallPlant extends Planting {
  kind: 'hedge' | 'oleander' | 'bougainvillea'
  depth: number
  lift: number
  bloom: number
}

// Aerial colour identifies a bed and sometimes a flush of flowers. It
// doesn't identify species. Use the street's own shrubs in the same batches,
// trained across the wall instead of spreading into the pavement.
export function wallPlants(rows = pockets) {
  const plants: WallPlant[] = []
  for (const [x, z, xx, zz, wall, clear, back, form, colour] of rows) {
    const length = Math.hypot(xx - x, zz - z)
    if (length < 0.55 || clear < 0.53) continue
    const dx = (xx - x) / length,
      dz = (zz - z) / length
    const rand = random(Math.round(x * 9973) ^ Math.round(z * 3119))
    const high = form === 1
    const vine = form === 2
    const bloom = colour >= 3 ? colour : 0
    const screen = (back & 1) !== 0,
      clipped = (back & 2) !== 0
    const count = Math.max(1, Math.round(length / (high ? 2.4 : vine ? 1.32 : 1.72)))
    const step = length / count
    const leader = Math.floor(rand() * count)
    const exposure = colour === 0 ? 0.19 : colour === 1 ? 0.6 : 0.83
    const yaw = Math.atan2(-dz, dx)
    const top = wall + (clipped ? 0.46 : 0)
    for (let i = 0; i < count; i++) {
      const peak = i === leader
      // Keep the asymmetrical shoulder and the mirrored spray inside
      // the measured bed, including both LODs and the wind excursion.
      const u = (i + 0.5 + (rand() - 0.5) * 0.18) * step
      const radius = Math.min(u - 0.055, length - u - 0.055, step * (0.62 + rand() * 0.18))
      const width = radius / 1.2
      const half = Math.min(1.15 * width, (clear - 0.25) * (0.38 + 0.11 * rand()))
      const inward = 0.17 + half + rand() * Math.min(0.22, clear - 0.23 - 2 * half)
      const tone = Math.min(1, Math.max(0, exposure + (rand() - 0.5) * 0.39))
      const kind = bloom && (peak || rand() < 0.65) ? 'bougainvillea' : rand() < 0.17 ? 'oleander' : 'hedge'
      const reach = (high ? 0.78 : vine ? 0.17 : 0.26) + rand() * (high ? 0.94 : 0.48) + (peak ? 0.2 : 0)
      const lift = screen ? 0 : Math.max(0, top - (high ? 1.52 : vine ? 0.53 : 0.86) - 0.21 * rand())
      const height = (top + reach - lift) / (kind === 'hedge' ? 0.85 : kind === 'oleander' ? 1.65 : 2.43)
      plants.push({
        kind,
        x: x + u * dx + inward * dz,
        z: z + u * dz - inward * dx,
        width,
        height,
        depth: half / 1.15,
        lift,
        tone,
        bloom,
        yaw: yaw + (rand() < 0.5 ? Math.PI : 0),
      })
    }
  }
  return plants
}
