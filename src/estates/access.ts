import { fronts } from './fronts.ts'

/** Keep tree trunks, shrubs and street furniture out of recessed villa entrances.
 * Draw a short chain of discs along each splayed entry and the narrower drive. */
export function reserveEntrances(reserve: (x: number, z: number, radius: number) => void) {
  for (const row of fronts) {
    if (row[0] < 0) continue
    const i = 2 + row[0] * 2
    const dx = row[i + 2] - row[i],
      dz = row[i + 3] - row[i + 1]
    const x = row[i] + dx * 0.5,
      z = row[i + 1] + dz * 0.5
    const width = Math.hypot(dx, dz)
    for (let d = 0; d < row[1]; d += 2) {
      reserve(x + (dz / width) * d, z - (dx / width) * d, d === 0 ? width * 0.49 : 2.15)
    }
  }
}
