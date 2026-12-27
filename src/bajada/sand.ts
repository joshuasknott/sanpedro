import { clamp } from '../math.ts'
import type { streetProfile } from '../world/road-profile.ts'
import { TILE } from '../world/surface.ts'
import type { Streets } from '../world/town.ts'

// IGN PNOA shows a short landing at Calle 6A and loose beach beyond it.
// Only the diagonal footway and the through trail have kind 5 in this box.
// Use the midpoint of the blended landing for footfalls too.
export function calle6aSand(x: number, z: number) {
  return x > -562 && x < -541 && z >= 1398 && z < 1418
}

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
    const distance = Math.sqrt(best)
    // The shader covers 1.17 m per unit of weight before feathering out.
    // Widen only the loose sand. Keep the signed offset across the shared
    // fork triangles so the compacted through tread never turns inland.
    // The next vertex row at z=1400 blends back to the hard apron at ~1398.
    const width = distance > 1.17 && calle6aSand(x, z) ? distance * 1.5 : 1
    coords[2 * i] = Math.round(64 * side * distance)
    coords[2 * i + 1] = Math.round(64 * width * fade * clamp((edge - 1.7) / 1.5))
  }
}
