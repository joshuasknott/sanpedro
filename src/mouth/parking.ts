import type { Car } from '../traffic/vehicles.ts'

// Sample of the informal parking visible on IGN PNOA MA, east bank.
// Obra derivada de PNOA Máxima Actualidad, CC BY 4.0 scne.es.
// https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad
// Keep the centre free for walkers, turning cars and the track to the sand.
// Colours, body types and directions are illustrative.
function parked(x: number, z: number, dx: number, dz: number, kind: number, paint: number): Car {
  const d = Math.hypot(dx, dz)
  return { pose: { x, z, dx: dx / d, dz: dz / d }, kind, paint, taxi: false }
}

export const clearingCars = [
  // Parallel to the riverbank at the neck and the downstream bend.
  parked(-1531.6, 2056.1, -0.5, 0.87, 2, 0x334862),
  parked(-1520.9, 2083.3, 0.42, 0.91, 0, 0x39444c),
  // Loose row along the fence south of the green.
  parked(-1499.4, 2089.1, 0.24, -0.97, 0, 0x98383a),
  parked(-1490.7, 2091.1, 0.21, -0.98, 2, 0x56616b),
  parked(-1487.9, 2091.9, -0.18, 0.98, 0, 0xb5bfc4),
  parked(-1482.7, 2094.3, 0.34, -0.94, 1, 0xe6e5df),
  parked(-1479.3, 2094.6, 0.29, -0.96, 0, 0x793a34),
]
