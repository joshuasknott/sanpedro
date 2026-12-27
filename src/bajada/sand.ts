import { clamp } from '../math.ts'
import type { streetProfile } from '../world/road-profile.ts'
import { TILE } from '../world/surface.ts'
import type { Streets } from '../world/town.ts'

// Playa de Guadalmina, OSM 614282766 (surface=sand). The town file strips
// way IDs but retains the ordered footway, including its two endpoints.
// Project the existing vertices on load, never the pixels or the walker.
export function sandTrail(streets: Streets, east: number, south: number, tile: ReturnType<typeof streetProfile>) {
  if (east > 80 || east + TILE < -1630 || south > 2270 || south + TILE < 850) return
  const line = streets.data.paths.find(
    (p) => p[0] === 0 && p[1] === -1610.52 && p[2] === 2251 && p.at(-2) === 53.15 && p.at(-1) === 873.71,
  )
  if (!line) return

  // The surface compiler clips triangles to 10 m squares. Include the far
  // vertex of a connecting path even when it is outside the 2.2 m trail.
  const reach = 16
  const legs = []
  for (let i = 1; i + 3 < line.length; i += 2) {
    const x = line[i],
      z = line[i + 1],
      x1 = line[i + 2],
      z1 = line[i + 3]
    if (
      Math.max(x, x1) < east - reach ||
      Math.min(x, x1) > east + TILE + reach ||
      Math.max(z, z1) < south - reach ||
      Math.min(z, z1) > south + TILE + reach
    )
      continue
    const dx = x1 - x,
      dz = z1 - z
    const length2 = dx * dx + dz * dz
    if (length2) legs.push({ x, z, dx, dz, length2 })
  }
  if (!legs.length) return

  const { position, kind, coords } = tile
  for (let i = 0; i < kind.length; i++) {
    // Plain footways alone have both UVs free. Styled pavements, kerbs,
    // asphalt, pedestrian plazas and separate timber decks keep their finish.
    if (kind[i] !== 5) continue
    const x = position[3 * i],
      z = position[3 * i + 2]
    let best = reach * reach,
      side = 0
    for (const leg of legs) {
      const u = x - leg.x,
        v = z - leg.z
      const t = clamp((u * leg.dx + v * leg.dz) / leg.length2)
      const d2 = (u - t * leg.dx) ** 2 + (v - t * leg.dz) ** 2
      if (d2 >= best) continue
      best = d2
      side = leg.dx * v < leg.dz * u ? -1 : 1
    }
    if (!side) continue
    // Ease in from the adjoining western path. Leave the hard apron
    // at the service road and taper into the eastern promenade.
    const fade = clamp((x - line[1]) / 4) * clamp((z - line[line.length - 1]) / 6)
    const edge = streets.nearest(x, z)?.edge ?? Infinity
    coords[2 * i] = Math.round(64 * side * Math.sqrt(best))
    coords[2 * i + 1] = Math.round(64 * fade * clamp((edge - 1.7) / 1.5))
  }
}
