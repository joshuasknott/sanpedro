// Guadalmina Baja, OSM way 1307421468 © OpenStreetMap contributors (ODbL).
// Local +X follows the park south towards the chapel, +Z faces the footpath
// to the west. The long edges are slightly skewed relative to the short ones.
export const east = -1367.4
export const south = 772.7
export const benches = [-2.55, 4.75]

export function parkFootprint(x: number, z: number, pad = 0) {
  const u = z - south,
    v = east - x
  if (u < -7 - pad || u > 10 + pad || v < -5.8 - pad || v > 9.4 + pad) return false
  // Rubber, hedge and the flared approach from the south.
  if (v <= 6.1 + pad && u + 0.12 * v >= -6.5 - pad && v >= -5.4 - 0.04 * u - pad) return true
  // Only reserve the two paved pockets across the walk. Keep the mature
  // gums behind them and the open lawn through the middle of the park.
  return v >= 6.7 - pad && benches.some((seat) => Math.abs(u - seat) <= 1.4 + pad)
}
