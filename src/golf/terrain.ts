import { unzlibSync } from 'three/addons/libs/fflate.module.js'

type Tile = [x: number, z: number, count: number, bytes: Uint8Array]

// LE headers followed by independent zlib frames. Reading subarrays keeps
// the compressed bytes out of both the JS parser and the managed heap.
function frames(buffer: ArrayBuffer) {
  const data = new DataView(buffer)
  const tiles: Tile[] = []
  for (let i = 0; i < buffer.byteLength;) {
    const x = data.getInt16(i, true),
      z = data.getInt16(i + 2, true)
    const n = data.getUint16(i + 4, true),
      bytes = data.getUint32(i + 6, true)
    tiles.push([x, z, n, new Uint8Array(buffer, i + 10, bytes)])
    i += 10 + bytes
  }
  return tiles
}

// Inverse of encode() in scripts/map/golf.py.
function decode([x0, z0, n, packed]: Tile) {
  const data = unzlibSync(packed)
  const position = new Float32Array(n * 3)
  const site = new Uint8Array(n * 3)
  const indices = new Uint16Array((data.length - n * 9) / 2)
  let u = 0,
    v = 0,
    level = 0
  for (let i = 0; i < n; i++) {
    u = (u + data[i] + 256 * data[i + n * 3]) & 65535
    v = (v + data[i + n] + 256 * data[i + n * 4]) & 65535
    level = (level + data[i + n * 2] + 256 * data[i + n * 5]) & 65535
    const x = x0 + u * 0.01,
      z = z0 + v * 0.01
    const k = data[i + n * 6],
      tone = data[i + n * 8]
    const lift = k === 5 || k === 6 ? 0.135 * (1 - tone / 255) : 0
    position[i * 3] = x
    position[i * 3 + 1] = level * 0.002 - 8 + 0.012 + lift
    position[i * 3 + 2] = z
    site[i * 3] = k
    site[i * 3 + 1] = data[i + n * 7]
    site[i * 3 + 2] = tone
  }
  let next = 0
  for (let i = 0; i < indices.length; i++) {
    const j = n * 9 + i
    const back = data[j] + 256 * data[j + indices.length]
    indices[i] = next - back
    if (back === 0) next++
  }
  return { x: x0, z: z0, position, site, indices }
}

export type TerrainTile = ReturnType<typeof decode>

// Keep one set of vertex and index buffers per survey. The renderer wraps
// these arrays directly, and a golf session can read them without reinflating.
const cache = new WeakMap<ArrayBuffer, TerrainTile[]>()

export function terrainTiles(fairways: ArrayBuffer) {
  let tiles = cache.get(fairways)
  if (!tiles) {
    tiles = frames(fairways).map(decode)
    cache.set(fairways, tiles)
  }
  return tiles
}
