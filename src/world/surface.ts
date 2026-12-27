import { clamp } from '../math.ts'
import { kerbDrop, kerbHeight } from './kerbs.ts'

export const TILE = 160
export const CELLS = TILE / 10
const key = (x: number, z: number) => x * 256 + z

type Layer = {
  start: number
  lookup?: Uint32Array
}

/** Each tile stores a table of cell boundaries followed by triples of
 * absolute vertex offsets. Keep the original triangle order within each
 * cell, since the first matching face wins at kerbs and shared edges. */
export class FaceIndex {
  private layers = new Map<number, Layer>()
  private data: Int16Array
  private roadsOnly: boolean
  constructor(data: Int16Array, roadsOnly = false) {
    this.data = data
    this.roadsOnly = roadsOnly
    for (let i = 0; i < data.length;) {
      this.layers.set(key(data[i] / TILE, data[i + 1] / TILE), { start: i })
      i += 4 + (data[i + 2] + data[i + 3]) * 3
    }
  }

  at(x: number, z: number) {
    const tile = this.layers.get(key(x, z))
    if (!tile) return
    return (tile.lookup ??= this.prepare(tile.start))
  }

  private prepare(o: number) {
    const data = this.data,
      v = o + 4,
      t = v + data[o + 2] * 3,
      count = data[o + 3]
    const cells = new Int16Array(count)
    const cursor = new Uint32Array(CELLS * CELLS)
    for (let f = 0, i = t; f < count; f++, i += 3) {
      const a = v + data[i] * 3,
        kind = data[a + 2]
      if (this.roadsOnly ? kind !== 1 && kind !== 3 : kind >= 11) {
        cells[f] = -1
        continue
      }
      const b = v + data[i + 1] * 3,
        c = v + data[i + 2] * 3
      const x = Math.floor((data[a] + data[b] + data[c]) / 600)
      const z = Math.floor((data[a + 1] + data[b + 1] + data[c + 1]) / 600)
      const cell = z * CELLS + x
      cells[f] = cell
      cursor[cell] += 3
    }
    // Convert counts to write positions before scattering the triangles.
    let length = cursor.length + 1
    for (let i = 0; i < cursor.length; i++) {
      const size = cursor[i]
      cursor[i] = length
      length += size
    }
    const ids = new Uint32Array(length)
    ids.set(cursor)
    ids[cursor.length] = length
    for (let f = 0, i = t; f < count; f++, i += 3) {
      const cell = cells[f]
      if (cell < 0 || cell >= cursor.length) continue
      const j = cursor[cell]
      ids[j] = v + data[i] * 3
      ids[j + 1] = v + data[i + 1] * 3
      ids[j + 2] = v + data[i + 2] * 3
      cursor[cell] += 3
    }
    return ids
  }
}

export function kerb(kind: number) {
  return kind === 1 || kind === 11 ? 0 : kerbHeight
}

// The gravel apron covers the rounded end of the Calle 9A spur. Its
// 1.6 m run meets the earliest point of the lip across the 4.75 m entry.
// Keep the road classification and all kerb cuts outside the cap intact.
export const spurStart = 2049.2,
  spurEnd = 2050.8
export function spurRise(x: number, z: number) {
  if (z <= spurStart || z >= 2052 || x <= -1530 || x >= -1522) return 0
  return kerbHeight * Math.min(1, (z - spurStart) / (spurEnd - spurStart))
}

/** The survey is an 8 m grid. To keep contact with the road within a centimetre
 * we sample the *rendered triangle* under each wheel, instead of treating the
 * survey grid as if it were the final mesh. Build a local index on demand. */
export class SurfaceIndex {
  private data: Int16Array
  private faces: FaceIndex
  private height: (x: number, z: number) => number
  constructor(data: Int16Array, height: (x: number, z: number) => number) {
    this.data = data
    this.faces = new FaceIndex(data)
    this.height = height
  }

  sample(x: number, z: number, hit?: { kind: number }) {
    if (hit) hit.kind = 0
    const i = Math.floor(x / TILE),
      j = Math.floor(z / TILE)
    const ids = this.faces.at(i, j)
    if (!ids) return this.height(x, z)
    const xs = x - i * TILE,
      zs = z - j * TILE
    const cell = clamp(Math.floor(zs / 10), 0, CELLS - 1) * CELLS + clamp(Math.floor(xs / 10), 0, CELLS - 1)
    const p = this.data
    for (let m = ids[cell], end = ids[cell + 1]; m < end; m += 3) {
      const a = ids[m],
        b = ids[m + 1],
        c = ids[m + 2]
      const dx = p[b] - p[a],
        dz = p[b + 1] - p[a + 1]
      const ex = p[c] - p[a],
        ez = p[c + 1] - p[a + 1]
      const det = dx * ez - dz * ex
      if (det === 0) continue
      const px = xs * 20 - p[a],
        pz = zs * 20 - p[a + 1]
      const u = (px * ez - pz * ex) / det,
        v = (pz * dx - px * dz) / det
      if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue
      const x0 = i * TILE + p[a] / 20,
        z0 = j * TILE + p[a + 1] / 20
      const kind = p[a + 2]
      if (hit) hit.kind = kind
      // The gravel and dropped kerb meshes split these facets at the same planes.
      const lift = kind === 1 ? spurRise(x, z) : kind === 2 || kind === 5 ? kerbHeight - kerbDrop(x, z) : kerb(kind)
      return (
        lift +
        this.height(x0, z0) * (1 - u - v) +
        this.height(x0 + dx / 20, z0 + dz / 20) * u +
        this.height(x0 + ex / 20, z0 + ez / 20) * v
      )
    }
    return this.height(x, z)
  }
}
