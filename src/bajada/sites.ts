import { span } from '../pasaje/sites.ts'

// IGN PNOA / scne.es and Calle 6A, OSM way 66496549. Local distances
// increase towards the sea and to the right (west) of the road centre.
export const access = span({ x: -537.76, z: 1393.34 }, { x: -453.76, z: 1510.64 })
export const parapet = span(access.at(-0.94, 14.6), access.at(-1.38, 6.22))
export const wall = span(access.at(-1.67, 76), access.at(-1.67, 14.6))
export const returns = [
  span(access.at(-24, 6.4), access.at(-1.38, 6.4)),
  span(access.at(-16, -6.16), access.at(-0.94, -6.16)),
  // Recess this return to keep the diagonal walk to the baths outside.
  span(access.at(-0.94, -6.16), access.at(-0.94, -17.6)),
]

// Inside the garden walls, within the general shore planting setback.
// Each tuple gives the setback, side offset and crown scale.
export const palms = [
  [-5.6, 9.7, 0.94],
  [-6.3, 24, 0.78],
  [-4.7, 37, 0.89],
  [-7, 42.2, 1.09],
  [-4.9, 49.1, 0.81],
  [-6.5, 65, 0.95],
  [-3.9, -10.6, 0.8],
  [-3.4, -17, 1.06],
]
