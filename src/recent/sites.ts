import corner from './triangulo.json' with { type: 'json' }
import seto from './seto.json' with { type: 'json' }
import works from './obras.json' with { type: 'json' }

// Compact DGC boundaries for sites with new roofs in July 2025 PNOA.
// The little tiled building at the inside of the bend has its own lot.
export const cornerPlot = [
  -1611.87, 1048.79, -1640.55, 1070.53, -1638.1, 1092.06, -1606.04, 1083.62, -1607.21, 1053.7, -1607.44, 1050.64,
  -1608.32, 1049.3, -1609.73, 1048.56,
]
export const golfPlot = [-1422.65, 1703.97, -1417.81, 1674.73, -1481.91, 1714.82, -1463.09, 1737.44]
export const southPlot = [-876.4, 1142.78, -898.57, 1109.98, -951.5, 1149.25, -929.24, 1184.78, -902.33, 1162.39]
export const northPlot = [
  -940.86, 1039, -926.34, 1055.6, -881.89, 1023.84, -903.35, 993.49, -946.66, 1023.11, -946.48, 1031.64,
]

const footprints = [corner.p, corner.kiosk, seto.p, works[0].p, works[1].p]
export function isRecent(b: number[]) {
  return footprints.some((p) => b[2] === p[0] && b[3] === p[1])
}
