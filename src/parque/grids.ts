import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'
import { random } from '../math.ts'

// Pavicésped, 16 x 16 apertures per repeat. Keep the pocket floors opaque:
// the course sits over asphalt, so alpha holes would show blacktop through it.
// The bevel, deep reveal and mixed infill filter together in distant mips.
export function grassGrid() {
  const size = 256,
    data = new Uint8ClampedArray(size * size * 4)
  const rng = random(61027)
  const fill = Float32Array.from({ length: 256 }, rng)
  const slabs = Float32Array.from({ length: 32 }, rng)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x)
      const a = (x & 15) - 7.5,
        b = (y & 15) - 7.5
      const u = Math.abs(a),
        v = Math.abs(b)
      const grit = rng() - 0.5
      // A square void with chamfered corners and small chipped edges.
      const lip = Math.max(u, v, (u + v + 1.9) * 0.5) - 5.1 + grit * 0.88
      if (lip < 0) {
        const soil = fill[(x >> 4) + 16 * (y >> 4)]
        const shade = lip > -1.3 ? (b < 0 ? 0.48 : 0.73) : 1
        const moss = soil > 0.8 && rng() > 0.41
        const grain = 86 + 44 * soil + grit * 56
        data[i] = (moss ? grain * 0.68 : grain) * shade
        data[i + 1] = (moss ? grain * 0.84 : grain * 0.79) * shade
        data[i + 2] = grain * (moss ? 0.4 : 0.6) * shade
      } else {
        const slab = slabs[(x >> 6) + 4 * (y >> 5)]
        const seam = (x & 63) === 0 || (y & 31) === 0
        const edge = seam ? -43 : lip < 1.15 ? (b > 0 ? 21 : -23) : 0
        const concrete = 178 + slab * 22 + grit * 31 + edge
        data[i] = concrete + 6
        data[i + 1] = concrete
        data[i + 2] = concrete - 13
      }
      data[i + 3] = 255
    }
  }
  const map = new DataTexture(new Uint8Array(data.buffer), size, size)
  map.name = 'Pavicésped · Guadalmina'
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
