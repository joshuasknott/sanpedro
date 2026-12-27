import type { Car } from '../traffic/vehicles.ts'
import { span } from './sites.ts'

// First leg of Calle 3, OSM 1382762082. Station increases towards the
// elbow. Positive depth goes north-east from the road into the court lot.
export const calle3 = span({ x: -500.11, z: 1182.18 }, { x: -443.32, z: 1247.93 })
export const frontage = (station: number, depth: number) => calle3.at(station, -depth)

// IGN PNOA MA shows nose-in parking between the junctions. The rendered
// pavement, carobs and lamps fix the gaps and setback here. Bay pitch,
// vehicle types and occupancy are estimates.
export const pitch = 2.55
export const pockets = [
  { start: 10.25, count: 3 },
  { start: 21.25, count: 10 },
  { start: 49.75, count: 8 },
]
function parked(
  row: number,
  bay: number,
  kind: number,
  paint: number,
  turn: number,
  depth: number,
  reverse = false,
): Car {
  const u = pockets[row].start + (bay + 0.5) * pitch
  const { ux, uz } = calle3
  const f = (reverse ? -1 : 1) / Math.hypot(1, turn)
  return {
    pose: { ...frontage(u, depth), dx: (uz + ux * turn) * f, dz: (-ux + uz * turn) * f },
    kind,
    paint,
    taxi: false,
  }
}
export const courtCars = [
  parked(0, 1, 2, 0x414646, -0.022, 7.75),
  parked(0, 2, 0, 0xe6e5df, 0.053, 7.83, true),
  parked(1, 0, 0, 0xb5bfc3, 0.037, 7.65),
  parked(1, 2, 1, 0xece9de, -0.019, 7.77),
  parked(1, 3, 2, 0xf3f2ef, 0.024, 7.74, true),
  parked(1, 5, 0, 0x444949, -0.033, 7.81),
  parked(1, 6, 1, 0xa93433, 0.008, 7.76, true),
  parked(1, 8, 0, 0xd8d9d5, -0.052, 7.66),
  parked(2, 0, 1, 0x525a62, 0.015, 7.76),
  parked(2, 1, 0, 0xf7f6f0, -0.031, 7.91, true),
  parked(2, 4, 2, 0x313743, 0.044, 7.78),
  parked(2, 6, 0, 0xe7ebec, -0.02, 7.71),
]
