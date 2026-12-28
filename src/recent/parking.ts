import type { Car } from '../traffic/vehicles.ts'

// Calle 9 golf parking. Obra derivada de IGN PNOA MA, July 2025,
// CC BY 4.0 scne.es. Open rows follow the photographed cars. Occupancy
// under the shelters, body styles and reversing directions are estimates.
function parked(x: number, z: number, dx: number, dz: number, kind: number, paint: number): Car {
  const length = Math.hypot(dx, dz)
  return { pose: { x, z, dx: dx / length, dz: dz / length }, kind, paint, taxi: false }
}

export const golfCars = [
  // Long shelter, then the ends of the short one. Keep the middle of
  // the return free for parking straight ahead from the gravel aisle.
  parked(-1463.34, 1711.36, -0.531, -0.847, 1, 0x9ba6ac),
  parked(-1458.99, 1708.63, 0.54, 0.84, 0, 0xefeee9),
  parked(-1456.81, 1707.27, -0.52, -0.85, 2, 0x344d63),
  parked(-1450.29, 1703.18, -0.531, -0.847, 0, 0xc7b69f),
  parked(-1466.6, 1721.15, 0.795, -0.606, 0, 0x434b52),
  parked(-1460.2, 1729.55, -0.795, 0.606, 1, 0xe9ecec),
  // Golf course side, beyond the last pair of posts.
  parked(-1446.4, 1702.9, -0.63, -0.777, 0, 0xeeeae3),
  parked(-1444.12, 1700.4, 0.68, 0.733, 1, 0xb9bec4),
  parked(-1441.7, 1697.5, -0.69, -0.724, 0, 0x222832),
  // Leave the turning area and two adjacent bays open on the villa side.
  parked(-1447.4, 1717, 0.63, 0.777, 0, 0xf5f6ef),
  parked(-1445.45, 1715.46, 0.605, 0.796, 1, 0xe0e5e7),
  parked(-1439.76, 1710.79, -0.646, -0.763, 2, 0xf2eee4),
  parked(-1437.78, 1709.16, 0.63, 0.777, 0, 0x252b34),
  parked(-1435.8, 1707.6, 0.621, 0.784, 1, 0x3e4853),
  // Short fan beside the bend, south of the single entrance.
  parked(-1432.62, 1704.52, -0.76, -0.65, 0, 0x385364),
  parked(-1430.28, 1698.52, 0.761, 0.648, 0, 0x943f3e),
  parked(-1428.8, 1695.6, 0.66, 0.75, 0, 0xe7e8ec),
]
