// Waterlines traced in local metres from IGN PNOA Máxima Actualidad,
// July 2025 flight, accessed 27 December 2026. Obra derivada de PNOA MA,
// CC BY 4.0 scne.es · https://www.ign.es/wms-inspire/pnoa-ma
// No matching pool rings in the DGC or OSM extracts. The narrow stone
// surrounds are fitted estimates. Preserve the original map and its order.
const villa = {
  // Calle 4C. Follow the main rectangle beneath the palm shadows.
  p: [-1636.38, 1192.67, -1631.23, 1205.78, -1624.14, 1202.99, -1629.29, 1189.88],
  width: 0.58,
}

// Calle 3, west to east. The eastern basin has a rounded end step.
const apartments = [
  { p: [-640.9, 1103.81, -641.74, 1106.71, -636.76, 1108.15, -635.92, 1105.25], width: 0.34 },
  { p: [-617.82, 1106.89, -620.37, 1115.65, -617.08, 1116.61, -614.53, 1107.85], width: 0.39 },
  {
    p: [
      -609.71, 1106.92, -611.71, 1113.79, -607.94, 1114.88, -605.94, 1108.02, -606.88, 1107.74, -606.9, 1107.35,
      -607.13, 1106.99, -607.62, 1106.74, -608.17, 1106.69, -608.55, 1106.87, -608.78, 1107.19,
    ],
    width: 0.58,
  },
]

// Calle 7C. A six-cornered cadastral footprint covers the former pool
// and deck (blue in the 2016 flight). From 2019 onwards the narrower
// rectangle lies further north. Keep the separate villa to its NE.
export function formerPool(b: number[]) {
  return b.length === 14 && b[2] === -1002.15 && b[3] === 1039.75 && b[4] === -1000.45 && b[5] === 1038.2
}

export const calle7c = {
  p: [-1009.49, 1039.12, -1005.95, 1035.87, -994.13, 1048.78, -997.67, 1052.02],
  width: 0.85,
}

export const aerialPools = [villa, ...apartments, calle7c]
export const aerialWidths = aerialPools.map(({ p, width }) => [p[0], p[1], width])

// Key each garden to its host footprint. Streets can also receive a
// partial map or data from an already constructed Streets instance.
export function withAerialPools(pools: number[][], buildings: number[][]) {
  const additions: number[][] = []
  const add = (p: number[]) => {
    if (!pools.some(([x, z]) => x === p[0] && z === p[1])) additions.push(p)
  }
  if (buildings.some((b) => b[2] === -1634.25 && b[3] === 1183.15)) add(villa.p)
  if (buildings.some((b) => b[2] === -660.19 && b[3] === 1063.82)) {
    for (const { p } of apartments) add(p)
  }
  if (buildings.some((b) => b[2] === -1015.89 && b[3] === 1039.14)) add(calle7c.p)
  return additions.length ? [...pools, ...additions] : pools
}
