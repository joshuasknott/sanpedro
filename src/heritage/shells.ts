// Vertex means of the actual compiled shells. Keep the house in the crook
// of the hotel, the apartment blocks on its east side and the Atalaya outbuilding.
const shells: [number, number][] = [
  [-507.2, 1328.2],
  [-200.3, 893.8],
  [-1425.6, 875.6],
  [-1432.2, 1821.2],
  [-1432.4, 1811.8],
  [-1420.7, 1808.8],
  [-1395.1, 1787.1],
  [-1378.5, 1792.0],
  [-1378.9, 1807.9],
  [-1407.7, 1855.5],
  [-1389.5, 1877],
  [-1352.0, 1863.4],
  [-1354.4, 1895.9],
  [-1304.7, 1895.5],
  [-1306.1, 1912.0],
  [-1364.7, 1939.2],
  [-1376.8, 1916.8],
]

export function replacesBuilding(x: number, z: number): boolean {
  if (z < 870 || x > -198 || x < -1435 || z > 1942) return false
  return shells.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < 1.25 ** 2)
}
