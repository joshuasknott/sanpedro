// DGC INSPIRE BU outbuildings and IGN PNOA MA, July 2025 (CC BY 4.0
// scne.es). Retain the displaced tree species with smaller crowns fitted
// to the visible planting strips. Individual centres are estimates.
export const casetaGardens = [
  // Calle 3. Turn the hedge behind the clay roof, leaving the two bays open.
  ['fan', -807.68, 842.62, 0.54, 0.74, 1.78, 0.29],
  ['hedge', -808.97, 843.95, 0.71, 1.36, 3.61, 0.31],
  ['hedge', -803.39, 847.77, 0.72, 1.53, 3.48, 0.17],
  ['hedge', -802.75, 849.78, 0.69, 1.69, 4.43, 0.24],
  ['hedge', -802.42, 851.18, 0.72, 1.55, 2.11, 0.33],

  // Calle 5 at Calle 8. The date sits on the garden side of the white roof.
  ['date', -1065.1, 1176.24, 0.67, 0.73, 2.78, 0.31],
  ['hedge', -1067.07, 1176.78, 0.72, 1.46, 3.89, 0.25],
  ['hedge', -1065.83, 1177.91, 0.77, 1.69, 1.25, 0.28],

  // Calle 8. Keep the pine in the group east of the court and leave
  // the paved return between the store and the recessed gate clear.
  ['pine', -1582.57, 1105.82, 0.59, 0.81, 2.56, 0.25],
  ['hedge', -1592.79, 1105.98, 0.51, 1.39, 1.24, 0.36],
  ['bougainvillea', -1583.13, 1108.3, 0.83, 0.87, 3.95, 0.23],

  // Calle 3, beside 605. Keep the pine east of the pale garden path.
  ['pine', -871.95, 753.95, 0.59, 0.78, 1.64, 0.26],

  // 604. The palm sits across the drive from the small gatehouse bed.
  ['date', -965.37, 675.17, 0.64, 0.81, 1.07, 0.36],
  ['carob', -954.18, 684.45, 0.51, 0.62, 2.21, 0.28],
  ['bougainvillea', -955.58, 685.52, 0.61, 0.72, 2.59, 0.4],

  // 563. Two groups in the dark western bed, leaving the wall hedge
  // and gum between them and the trellis and formal lawn open.
  ['oleander', -1068.28, 1238.43, 0.89, 1.14, 5.42, 0.59],
  ['oleander', -1068.58, 1240.28, 0.92, 1.22, 5.02, 0.5],
  ['hedge', -1068.96, 1242.08, 0.84, 1.52, 2.14, 0.57],
  ['oleander', -1069.6, 1250.43, 0.96, 1.18, 4.43, 0.8],
  ['oleander', -1069.58, 1252.54, 0.89, 1.07, 3.8, 0.52],
] as const

// Retire the exact scattered plants after spacing and growth draws. The
// former trunks must also come out of the collision list.
const displaced = [
  [-806.441, 850.535],
  [-808.291, 843.548],
  [-807.429, 844.955],
  [-806.567, 846.362],
  [-805.705, 847.769],
  [-803.119, 851.989],
  [-1067.051, 1179.905],
  [-1592.474, 1106.339],
  [-1587.203, 1108.849],
  [-1587.726, 1106.668],
  [-1589.912, 1105.893],
  [-875.393, 756.124],
  [-963.788, 679.348],
  [-956.198, 685.495],
  [-959.576, 683.755],
  [-1064.56, 1236.067],
  [-1064.905, 1238.422],
  [-1067.108, 1239.145],
  [-1065.32, 1240.885],
  [-1065.307, 1242.764],
] as const

export function inCasetaBed(x: number, z: number) {
  if (
    !(x > -810 && x < -803 && z > 843 && z < 853) &&
    !(x > -876 && x < -875 && z > 755 && z < 757) &&
    !(x > -965 && x < -955 && z > 678 && z < 687) &&
    !(x > -1068 && x < -1066 && z > 1179 && z < 1181) &&
    !(x > -1068 && x < -1064 && z > 1235 && z < 1243) &&
    !(x > -1593 && x < -1587 && z > 1105 && z < 1110)
  )
    return false
  return displaced.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < 0.1 ** 2)
}
