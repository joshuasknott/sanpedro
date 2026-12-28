import type { Car } from '../traffic/vehicles.ts'

// Las Adelfas, north court. Obra derivada de IGN PNOA MA, July 2025,
// CC BY 4.0 scne.es. A subset of the occupied bays, fitted to the painted
// separators and hedge in game. Models and reversing directions are estimates.
function parked(x: number, z: number, u: number, v: number, kind: number, paint: number): Car {
  const d = Math.hypot(u, v)
  return { pose: { x, z, dx: u / d, dz: v / d }, kind, paint, taxi: false }
}

export const adelfasCars = [
  // West of the palm island.
  parked(-1489.68, 772.33, -3.41, -2.72, 0, 0xf0f1ee),
  parked(-1487.02, 771.07, 3.41, 2.72, 2, 0x242c36),
  // Middle bank. Leave the five eastern bays and the lane to Calle 17 open.
  parked(-1475.35, 765.9, -3.33, -2.44, 1, 0x797f83),
  parked(-1470.18, 763.92, -3.33, -2.44, 0, 0x812939),
  parked(-1459.77, 760.01, 3.33, 2.44, 1, 0x202325),
  parked(-1454.67, 757.99, -3.33, -2.44, 0, 0xf8f7ee),
]
