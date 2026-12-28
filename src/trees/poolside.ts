// IGN PNOA MA, July 2025, CC BY 4.0 scne.es. Crown centres and
// approximate spreads from the 20 cm aerial. Species and heights inferred.
export const poolsideGardens = [
  // Calle 7C. Two small palm crowns follow the path into the north lawn.
  // Keep the low oleander under the broader canopy at the bend.
  ['fan', -1298.92, 790.35, 0.65, 0.74, 1.32, 0.41],
  ['fan', -1303.72, 784.46, 0.72, 0.86, 5.21, 0.55],
  ['carob', -1306.32, 779.45, 1.19, 1.08, 3.07, 0.32],
  ['orange', -1280.65, 784.25, 1.17, 0.98, 2.64, 0.48],
  ['hedge', -1276.85, 812.42, 0.84, 1.55, 4.61, 0.26],

  // Set the end of the tall hedge back 47 cm from its scattered
  // position, following the wider limestone turn at the smaller pool.
  ['hedge', -1282.72, 817.72, 1.081, 2.778, 4.909, 0.506],

  // Calle 15. Retain the existing date palm at (-1413.2, 1231.4).
  // The middle trunk sits between coping and wall. Its crown reaches
  // over the pool deck. The last palm is just beyond the cross wall.
  ['date', -1414.06, 1237.1, 0.66, 1.01, 2.54, 0.34],
  ['date', -1418.7, 1251.45, 0.81, 1.08, 2.44, 0.51],
] as const

// Filter only after scatter, together with the corresponding trunk discs.
export function inPoolside(x: number, z: number) {
  if (z > 814 && z < 817.5) {
    // Keep the lawn southwest of the smaller circle open and replace
    // the two automatic shrubs crowding the opposite bend.
    return (x > -1297 && x < -1293) || (x > -1286 && x < -1282.9)
  }
  if (x < -1440 || x > -1414 || z < 1213 || z > 1256) return false
  // Pavilion, seating and T pool apron, stopping before the retained palm.
  if (z < 1245) return x < -1415
  // Clear the broad crown and wall shrubs occupying the southern palm bed.
  return (x + 1418.7) ** 2 + (z - 1251.45) ** 2 < 4 ** 2
}
