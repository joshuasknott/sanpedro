import { TILE } from './surface.ts'

export const surfaceFile = 'surface-1.bin'
export const surfaceMagic = 0x31465253 // SRF1, little endian

export function checkSurfaceTile(x: number, z: number, vertices: number, faces: number) {
  if (x % TILE || z % TILE || vertices < 1 || faces < 1) throw Error('Invalid surface tile')
}

// SRF1: magic, tile count, original four-short tile headers, then contiguous
// streams of kinds, cell deltas, local xy pairs, index codes and rare literals.
export function decodeSurface(buffer: ArrayBuffer) {
  const data = new DataView(buffer)
  if (buffer.byteLength < 8 || data.getUint32(0, true) !== surfaceMagic) throw Error('Unknown surface format')
  const tiles = data.getUint32(4, true)
  const kinds = 8 + tiles * 8
  if (!tiles || kinds > buffer.byteLength) throw Error('Invalid surface header')
  const headers = new Int16Array(buffer, 8, tiles * 4)
  let vertices = 0,
    indices = 0
  for (let h = 0; h < headers.length; h += 4) {
    checkSurfaceTile(headers[h], headers[h + 1], headers[h + 2], headers[h + 3])
    vertices += headers[h + 2]
    indices += headers[h + 3] * 3
  }

  const cells = kinds + vertices
  let xy = cells + vertices,
    code = xy + vertices * 2,
    literal = code + indices
  if (literal > buffer.byteLength) throw Error('Invalid surface length')
  const bytes = new Uint8Array(buffer)
  const ground = new Int16Array(headers.length + vertices * 3 + indices)
  let out = 0,
    v = 0
  for (let h = 0; h < headers.length; h += 4) {
    const count = headers[h + 2]
    ground.set(headers.subarray(h, h + 4), out)
    out += 4
    // 16 x 16 cells per tile, 200 units per cell. The far edge belongs
    // to the last cell at offset 200, so no coordinate is rounded.
    let cell = 0
    for (let i = 0; i < count; i++, v++) {
      cell = (cell + bytes[cells + v]) & 255
      const x = bytes[xy++],
        z = bytes[xy++],
        kind = bytes[kinds + v]
      if (x > 200 || z > 200 || kind > 12) throw Error('Invalid surface vertex')
      ground[out++] = (cell & 15) * 200 + x
      ground[out++] = (cell >> 4) * 200 + z
      ground[out++] = kind
    }

    // Vertices appear roughly in order of first use. A winding swap can
    // introduce the next two in reverse order, hence the one-code bias.
    let next = 0
    const end = code + headers[h + 3] * 3
    while (code < end) {
      const delta = bytes[code++]
      let index = next + 1 - delta
      if (delta === 255) {
        if (literal + 2 > bytes.length) throw Error('Invalid surface literal')
        index = data.getUint16(literal, true)
        literal += 2
      }
      if (index < 0 || index >= count) throw Error('Invalid surface index')
      ground[out++] = index
      next = Math.max(next, index + 1)
    }
  }
  if (literal !== bytes.length) throw Error('Invalid surface length')
  return ground
}
