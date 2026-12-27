// Centres at 45 m intervals from the upper reach to the shingle bar.
// The final pair of numbers is the X/Z slope and perpendicular distance
// from the centre to the first wall or tall planting on either bank.
// The camera heights follow Streets.surface in scripts/map/reflections.mjs.
export const riverProbes = [
  { x: -1615.2, z: 1866, slope: 1.18, radius: 10.8 },
  { x: -1582.7, z: 1911, slope: 0.28, radius: 9.3 },
  { x: -1574.45, z: 1956, slope: 0.08, radius: 10.3 },
  { x: -1570.74, z: 2001, slope: 0.18, radius: 10.6 },
  { x: -1557.26, z: 2046, slope: 0.28, radius: 13.5 },
  { x: -1539.1, z: 2091, slope: 0.37, radius: 18.4 },
  { x: -1526, z: 2136, slope: 0.3, radius: 14.6 },
  { x: -1520.29, z: 2181, slope: 0.1, radius: 19.8 },
] as const
