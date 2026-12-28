// Rotated from the long Catastro wall, metres east and south in the town grid.
export const east = -1423.25
export const south = 973.494
export const angle = Math.atan2(-5.301, 7.351)
export const cos = Math.cos(angle)
export const sin = Math.sin(angle)
export const level = 25.1

// The low branches are modelled separately from the instanced crowns.
// Keep their roots on the same two trunks either side of the entrance.
export const entryOrange = [-0.24, -1] as const
export const entryCarob = [-4.5, -9.66] as const

// The plot corner and first free-standing pier on the next stretch of Calle 16.
export const northCorner = { x: -1426.53, z: 963.43 }
export const northPier = { x: 3.187, z: -13.916 }

export function world(u: number, v: number) {
  return { x: east + u * cos - v * sin, z: south + u * sin + v * cos }
}

export function local(x: number, z: number) {
  return { x: (x - east) * cos + (z - south) * sin, z: (z - south) * cos - (x - east) * sin }
}

export function isAzahar(b: number[]) {
  return b[2] === -1456.3 && b[3] === 992.25
}

// Catastro's footprint includes both open porticos. The inset walls are
// solid, the individual pillars are separate, and the verandas are walkable.
export const walls: [number, number][] = [
  [-37.86, 1.82],
  [-25.14, 1.82],
  [-25.14, 4.96],
  [-33.39, 4.96],
  [-33.4, 10.96],
  [-28.07, 10.96],
  [-28.07, 10.3],
  [-20.24, 10.28],
  [-20.24, 9.67],
  [-15.73, 9.67],
  [-15.73, 9.78],
  [-7.68, 9.89],
  [-7.68, 21.06],
  [-0.03, 21.07],
  [0, 0],
  [-9.06, 0],
  [-11.52, -2.94],
  [-11.52, -3.93],
  [-12.55, -4.98],
  [-16, -4.97],
  [-16.97, -4],
  [-16.97, -0.77],
  [-18.79, 1.04],
  [-19.66, 0.15],
  [-19.66, -4.11],
  [-37.76, -4.11],
]

// The little triangular return belongs only to the lower storey.
// Keep the numbered elevation bays intact, but trace both exposed edges
// for the players, the walking planner and the actual wall mesh.
export const returnEdge: [number, number][] = [[-7.63, 0], [-8.24, -0.73], walls[15]]
const outline = [...walls.slice(0, 15), ...returnEdge, ...walls.slice(16)].flatMap(([u, v]) => {
  const { x, z } = world(u, v)
  return [x, z]
})

export function occupiedOutline(b: number[]) {
  return isAzahar(b) ? outline : b.slice(2)
}

// The public pavement takes a metre from the mapped eastern boundary.
export function gardenPlot(x: number, z: number) {
  if (x < -1464 || x > -1400 || z < 962 || z > 1026) return false
  const p = local(x, z)
  return (
    p.z > -10.21 + 0.017 * p.x && p.z < 31.19 - p.x * 0.006 && p.x < 3.28 + p.z * 0.01 && p.x > -41.95 - 0.087 * p.z
  )
}

// Feather a level lawn into the survey behind the retaining walls. Keep the
// native surface and junction grades on both streets and the neighbouring lots.
export function lawn(x: number, z: number, height: number) {
  if (x < -1464 || x > -1400 || z < 962 || z > 1026) return height
  const p = local(x, z)
  // The original crossfall through the portico breached the uphill basin
  // and left a high step at the other end. Ease both sides onto one landing
  // inside the court. The approach and both streets keep their survey grade.
  const landing = Math.max(0, Math.min(1, (p.x + 18.4) / 3.1, (-p.x - 0.4) / 2.9, (0.3 - p.z) / 2.95))
  const apron = landing * landing * (3 - 2 * landing)
  const run = (p.z + 7.9 + 2.12 * apron) / (5 - 3.1 * apron)
  const fade = Math.min(1, (p.x + 40.6) / 5, run, (3.05 - p.x) / 2.3, (31.05 - p.z) / 2.1)
  if (fade <= 0) return height
  // The town mesh raises this block by one 135 mm kerb.
  const grade = level - 0.135 - 0.123 + 0.066 * apron
  return height + (grade - height) * fade * fade * (3 - 2 * fade)
}
