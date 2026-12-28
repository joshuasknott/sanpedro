// Opposite 135B, Calle 16. IGN PNOA MA, July 2025 (CC BY 4.0 scne.es).
// Fitted to the 20 cm aerial and DGC parcels. Species, height and the
// centres of overlapping crowns are estimates.
export const bancalGardens = [
  // Lot 404. Close the breaks between the existing gums and the carob
  // along the long side of the house, on the villa side of lot 398.
  ['carob', -1388, 938.1, 0.95, 1.05, 2.74, 0.21],
  ['carob', -1393.9, 944.55, 1.1, 1.22, 1.58, 0.36],
  ['carob', -1397.4, 948.2, 1.08, 1.11, 5.04, 0.29],
  ['carob', -1404.6, 957.45, 0.96, 0.96, 4.39, 0.17],
  ['hedge', -1395.8, 946.3, 0.96, 2.14, 0.62, 0.21],
  ['hedge', -1398.9, 950.9, 0.89, 2.28, 2.26, 0.34],
  ['oleander', -1402.7, 955.6, 0.95, 0.96, 1.87, 0.23],

  // The two narrow beds either side of the walk. Leave the three low
  // shrubs in the raised centre bed, the landing and canopy feet alone.
  ['orange', -1374.6, 945.58, 0.64, 0.84, 0.69, 0.11],
  ['hedge', -1373.15, 946.55, 0.77, 1.49, 2.98, 0.37],
  ['orange', -1368.2, 951.45, 0.68, 0.94, 4.39, 0.24],
  ['hedge', -1369.65, 950, 0.75, 1.63, 4.1, 0.28],

  // Street planting turns along the edge of the pale apron.
  ['hedge', -1359.7, 953.25, 0.77, 1.83, 3.63, 0.25],
  ['oleander', -1358.15, 954.5, 0.75, 0.82, 1.18, 0.32],

  // Lot 403. Separate crowns flank the entrance. The small radial
  // crown behind the eastern cluster is represented by a fan palm.
  ['orange', -1347.2, 966.4, 0.86, 0.81, 0.41, 0.13],
  ['carob', -1343.61, 968.21, 0.7, 1.02, 2.85, 0.45],
  ['hedge', -1349.05, 964.03, 0.67, 1.5, 4.13, 0.36],
  ['oleander', -1345.2, 965.78, 0.84, 0.98, 5.3, 0.17],
  ['orange', -1338.4, 972.1, 0.89, 1.1, 2.41, 0.37],
  ['fan', -1335.9, 976.2, 0.81, 0.84, 3.77, 0.31],
  ['orange', -1333.73, 975.9, 0.79, 0.88, 4.81, 0.19],
  ['hedge', -1334.7, 979.12, 0.84, 1.56, 1.64, 0.24],

  // Pool-side canopy, then the narrow planted return between the
  // wing and the boundary. Retain the opening above the lawn.
  ['pine', -1370.8, 978.9, 0.92, 1.12, 3.33, 0.14],
  ['carob', -1367.2, 992.3, 1.04, 1.34, 0.62, 0.29],
  ['gum', -1354.3, 999.6, 0.81, 0.84, 5.2, 0.21],
  ['orange', -1346.86, 996.84, 1.06, 1.2, 2.01, 0.29],
  ['hedge', -1343.15, 993.15, 0.96, 2.32, 0.9, 0.27],
  ['hedge', -1341.51, 991.25, 0.9, 2.1, 0.61, 0.36],
  ['oleander', -1339.88, 989.53, 0.83, 1.17, 2.72, 0.18],

  // The broad dark crowns on the lower bend stand behind the wall.
  ['pine', -1366.5, 1014, 1.07, 1.18, 5.18, 0.26],
  ['carob', -1381.35, 1001.97, 0.94, 1.33, 3.75, 0.37],
  ['carob', -1377.56, 1007.6, 0.96, 1.4, 2.89, 0.22],
] as const

// Replace only the two seeded pines, one centred on the apron of 404,
// the other spanning several smaller crowns in the front garden of 403.
export function inBancalBed(x: number, z: number) {
  return (x + 1358.32) ** 2 + (z - 955.53) ** 2 < 0.15 ** 2 || (x + 1335.99) ** 2 + (z - 974.46) ** 2 < 0.15 ** 2
}
