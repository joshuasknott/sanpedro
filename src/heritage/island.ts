// July 2025 PNOA ring, fitted inside the smaller Calle 4/5 splitter and clear of its lamp.
export const island = { x: -1408.72, z: 892.75, radius: 1.8 } as const

export function islandBed(x: number, z: number, r = 0) {
  const reach = island.radius + r
  const dx = x - island.x
  return Math.abs(dx) <= reach && dx * dx + (z - island.z) ** 2 <= reach * reach
}
