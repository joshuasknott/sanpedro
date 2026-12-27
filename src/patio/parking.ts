import type { Car } from '../traffic/vehicles.ts'

// IGN PNOA MA shows two cars backed up to the garden verge on Calle 5,
// and two parallel to the house fronts on Calle 7C. The body types and
// exact bearing are estimates. Keep the street ends of both drives open.
function resident(x: number, z: number, u: number, v: number, kind: number, paint: number): Car {
  const length = Math.hypot(u, v)
  return { pose: { x, z, dx: u / length, dz: v / length }, kind, paint, taxi: false }
}

export const residents = [
  resident(-1329.64, 926.07, 0.67, -0.74, 0, 0xaa2934),
  resident(-1327.07, 928.54, -0.64, 0.77, 2, 0xf2efe7),
  resident(-1298.18, 908.68, 0.695, -0.72, 0, 0xbe3d39),
  resident(-1280.22, 889.68, -0.635, 0.77, 1, 0xc2c7ca),
]
