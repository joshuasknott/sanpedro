import { gzipSync } from 'node:zlib'
import { checkSurfaceTile, surfaceMagic } from '../../src/world/surface-codec.ts'

export function encodeSurface(ground: Int16Array) {
  const tiles: number[] = []
  let vertices = 0,
    indices = 0
  for (let h = 0; h < ground.length;) {
    if (h + 4 > ground.length) throw Error('Incomplete surface header')
    const count = ground[h + 2],
      faces = ground[h + 3]
    checkSurfaceTile(ground[h], ground[h + 1], count, faces)
    tiles.push(h)
    vertices += count
    indices += faces * 3
    h += 4 + (count + faces) * 3
    if (h > ground.length) throw Error('Incomplete surface tile')
  }
  if (!tiles.length) throw Error('Empty surface')

  const kinds = 8 + 8 * tiles.length
  const cells = kinds + vertices
  let xy = cells + vertices,
    code = xy + vertices * 2,
    literal = code + indices
  // Allow up to one literal per index. Only the used prefix is compressed.
  const bytes = Buffer.alloc(literal + indices * 2)
  bytes.writeUInt32LE(surfaceMagic)
  bytes.writeUInt32LE(tiles.length, 4)
  let header = 8,
    v = 0
  for (const h of tiles) {
    for (let i = h; i < h + 4; i++) header = bytes.writeInt16LE(ground[i], header)
    const count = ground[h + 2]
    let p = h + 4,
      previous = 0
    for (let i = 0; i < count; i++, v++) {
      const x = ground[p++],
        z = ground[p++],
        kind = ground[p++]
      if (x < 0 || x > 3200 || z < 0 || z > 3200 || kind < 0 || kind > 12) throw Error('Invalid surface vertex')
      const cx = Math.min(15, Math.floor(x / 200)),
        cz = Math.min(15, Math.floor(z / 200)),
        cell = cx + 16 * cz
      bytes[kinds + v] = kind
      bytes[cells + v] = cell - previous
      previous = cell
      bytes[xy++] = x - cx * 200
      bytes[xy++] = z - cz * 200
    }

    let next = 0
    const end = p + ground[h + 3] * 3
    while (p < end) {
      const index = ground[p++]
      if (index < 0 || index >= count) throw Error('Invalid surface index')
      const delta = next + 1 - index
      if (delta >= 0 && delta < 255) bytes[code++] = delta
      else {
        bytes[code++] = 255
        literal = bytes.writeUInt16LE(index, literal)
      }
      next = Math.max(next, index + 1)
    }
  }
  return gzipSync(bytes.subarray(0, literal), { level: 9 })
}
