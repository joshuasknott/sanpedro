import * as THREE from 'three'
import { waterEdges } from '../game/water.ts'

// A 31 cm grid covers the last two bends and the gravel fan. Store the
// same continuous distance on both sides of the waterline. The triangle
// material tells us which side is wet. This keeps fades off tile seams
// and follows the little inlet where the spit nearly closes the channel.
const west = -1584,
  north = 2010,
  resolution = 3.2,
  span = 5
const width = 320,
  height = 640

export const bankDistance = `
  uniform sampler2D shoreBand;
  float bankDistance(vec2 p) {
    vec2 q=(p-vec2(${west}.,${north}.))/vec2(${width / resolution}.,${height / resolution}.);
    return texture2D(shoreBand,q).r*${span}.;
  }
`

export function shoreTexture(fairways: ArrayBuffer) {
  const values = new Uint8Array(width * height).fill(255)
  const shore = waterEdges(fairways)
  const r = span * resolution
  for (let i = 0; i < shore.length; i += 4) {
    if (shore[i + 1] < north - span && shore[i + 3] < north - span) continue
    const a = (shore[i] - west) * resolution - 0.5,
      b = (shore[i + 1] - north) * resolution - 0.5
    const c = (shore[i + 2] - west) * resolution - 0.5,
      d = (shore[i + 3] - north) * resolution - 0.5
    const left = Math.max(0, Math.ceil(Math.min(a, c) - r)),
      right = Math.min(width - 1, Math.floor(Math.max(a, c) + r))
    const top = Math.max(0, Math.ceil(Math.min(b, d) - r)),
      bottom = Math.min(height - 1, Math.floor(Math.max(b, d) + r))
    if (left > right || top > bottom) continue
    const dx = c - a,
      dz = d - b
    const inv = 1 / (dx * dx + dz * dz || 1)
    for (let y = top; y <= bottom; y++) {
      let j = y * width + left
      for (let x = left; x <= right; x++, j++) {
        const u = x - a,
          v = y - b
        const t = Math.min(1, Math.max(0, (u * dx + v * dz) * inv))
        const h = u - t * dx,
          k = v - t * dz
        const distance = Math.round(Math.sqrt(h * h + k * k) * (255 / r))
        if (distance < values[j]) values[j] = distance
      }
    }
  }
  const texture = new THREE.DataTexture(values, width, height, THREE.RedFormat)
  texture.name = 'Río Guadalmina · márgenes'
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}
