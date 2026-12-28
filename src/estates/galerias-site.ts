import { inside } from '../math.ts'

// Lot 563. DGC INSPIRE BU one-storey outlines, each starting at the NE
// corner. Keep the few centimetres of skew between opposite façades.
export const casitas = [
  [-1061.864, 1237.138, -1066.241, 1236.818, -1066.587, 1241.803, -1062.201, 1242.092],
  [-1063.108, 1255.76, -1067.504, 1255.491, -1067.831, 1260.425, -1063.435, 1260.714],
]

// IGN PNOA MA, July 2025 (CC BY 4.0 scne.es). The two end walls line
// up with the short sides of the lawn. u runs east and v south.
export const sine = 0.06678,
  cosine = Math.sqrt(1 - sine * sine)
export const patioPoint = (u: number, v: number): [number, number] => [
  -1066.241 + cosine * u - sine * v,
  1236.818 + sine * u + cosine * v,
]

function rectangle(l: number, t: number, r: number, b: number) {
  return [...patioPoint(l, t), ...patioPoint(r, t), ...patioPoint(r, b), ...patioPoint(l, b)]
}

export const turf = rectangle(5.15, 6.4, 10.82, 16.05)
// Pale disks visible in the grass. Model as flush limestone, since the
// ortho cannot establish their use. Keep each one individually walkable.
export const stepping = [
  [6.12, 7.88, 0.52],
  [6.85, 9.34, 0.697],
  [7.89, 10.81, 0.753],
  [9.44, 11.95, 0.758],
  [8.69, 13.54, 0.71],
  [9.32, 7.56, 0.86],
  [8.24, 14.78, 0.59],
]
export const galleryBed = rectangle(-4.4, -0.46, 14.1, 24.08)
export const galleryGate = (x: number, z: number) => x === -1073.11 && z === 1272.06
export const turning = [
  ...patioPoint(-3.31, 32.66),
  ...patioPoint(0.48, 30),
  ...patioPoint(0.48, 23.52),
  ...patioPoint(13.66, 23.52),
  ...patioPoint(13.66, 35.51),
  ...patioPoint(7.53, 35.51),
  ...patioPoint(-3.31, 38.58),
]
// The same sections control the rendered court and where footsteps
// change from grass to stone. The first edge meets apronCourses at the sill.
export const gallerySections = [
  [-1.46, 31.5, 38.05],
  [0.48, 30, 37.5],
  [2.3, 27.67, 36.995],
  [4.2, 27.67, 36.45],
  [6.1, 27.67, 35.92],
  [7.53, 27.67, 35.51],
  [9.55, 27.67, 35.51],
  [11.6, 27.67, 35.51],
  [13.66, 27.67, 35.51],
] as const
export const galleryForecourt = [
  ...patioPoint(-3.307, 32.663),
  ...gallerySections.slice(0, 5).flatMap(([u, t]) => patioPoint(u, t)),
  ...patioPoint(6.1, 23.52),
  ...patioPoint(13.66, 23.52),
  ...[...gallerySections].reverse().flatMap(([u, , b]) => patioPoint(u, b)),
  ...patioPoint(-3.303, 38.579),
]
const court = rectangle(0.32, 0.14, 13.52, 23.52)
export const gardenCorners = [
  [5.1, 6.37],
  [10.79, 6.37],
  [10.79, 16.06],
  [5.1, 16.06],
]
export const dates = [
  [3.12, 24.7],
  [4.94, 26.49],
] as const
export function onGallery(x: number, z: number) {
  if (inside(x, z, turf))
    return stepping.some(([u, v, r]) => {
      const [a, b] = patioPoint(u, v)
      return (x - a) ** 2 + (z - b) ** 2 < r * r
    })
  return inside(x, z, court) || inside(x, z, galleryForecourt)
}
