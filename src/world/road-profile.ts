import type { Streets } from './town.ts'
import widths from './beach-widths.json' with { type: 'json' }

// The upper edge follows the same transects as scripts/map/paving.py.
// Distance is measured inland so drifting sand stops short of the promenade.
function fromSand(streets: Streets, x: number, z: number) {
  const depth = streets.shore(x) - z
  if (depth > 96) return 24
  let width = widths[0][1]
  for (let i = 1; i < widths.length; i++) {
    const [start, a] = widths[i - 1]
    if (x <= start) break
    const [end, b] = widths[i]
    width = a + (b - a) * Math.min((x - start) / (end - start), 1)
    if (x < end) break
  }
  return Math.max(0, Math.min(24, depth - width))
}

// Two short attributes per vertex. At the surface they describe the carriageway
// in metres. On its vertical edge they form an unwrapped strip of stone.
// The same streamed mesh still draws the entire tile in a single call.
export function streetProfile(
  streets: Streets,
  position: Float32Array,
  normals: Float32Array,
  kind: Uint8Array,
  source: Int16Array,
) {
  // Geometry indices must never mutate the navigation / physics source.
  const elements = new Uint16Array(source)
  const copies: number[] = []
  const coords = new Int16Array(kind.length * 2)
  for (let i = 0; i < kind.length; i++) {
    const k = kind[i]
    if (k === 0) {
      coords[2 * i] = Math.round(64 * fromSand(streets, position[i * 3], position[i * 3 + 2]))
      continue
    }
    if (k === 11) {
      // Unassigned until the edge walk below.
      coords[2 * i] = -32768
      continue
    }
    if (k !== 1 && k !== 2) continue
    const x = position[i * 3],
      z = position[i * 3 + 2]
    const snap = streets.nearest(x, z)
    if (!snap) continue
    const { road } = snap.segment
    if (k === 1) {
      // A single lane has one pair of wheel paths. On through streets each
      // direction has a pair. The sign of the half width distinguishes them.
      const lane = road.width < 5.35 || (road.one && road.width < 6.4)
      coords[i * 2] = Math.round(snap.offset * 64)
      coords[i * 2 + 1] = Math.round(road.width * (lane ? -32 : 32))
    } else {
      coords[i * 2] = Math.round((snap.along % 360) * 64)
      coords[i * 2 + 1] = Math.round(snap.edge * 64)
    }
  }
  // A corner can belong to two strips with different UV origins. Split
  // only those seams and hard turns. The physical surface stays welded.
  function join(i: number, u: number, v: number, nx: number, nz: number) {
    const old = coords[2 * i]
    if (old !== -32768 && (old !== u || normals[i * 3] * nx + normals[i * 3 + 2] * nz < 0.87)) {
      const index = kind.length + copies.length / 5
      copies.push(i, u, v, nx, nz)
      return index
    }
    if (old === -32768) {
      normals[i * 3] = nx
      normals[i * 3 + 1] = 0
      normals[i * 3 + 2] = nz
    }
    coords[2 * i] = u
    coords[2 * i + 1] = v
    return i
  }
  // Compiler emits (a,b,d), (a,d,c). Walk each riser from bottom left
  // to bottom right, reusing a neighbour’s texture coordinate when possible.
  for (let f = 0; f < elements.length; f += 3) {
    const a = elements[f]
    if (kind[a] !== 11) continue
    const b = elements[f + 1],
      d = elements[f + 2],
      c = elements[f + 5]
    const dx = position[b * 3] - position[a * 3],
      dz = position[b * 3 + 2] - position[a * 3 + 2]
    const m = Math.hypot(dx, dz)
    const distance = Math.round(64 * m)
    const begin = coords[a * 2],
      end = coords[b * 2]
    let u = begin !== -32768 ? begin : end !== -32768 ? end - distance : 0
    if (u + distance > 32767 || u <= -32768) u = 0
    const nx = -dz / m,
      nz = dx / m
    elements[f] = elements[f + 3] = join(a, u, 0, nx, nz)
    elements[f + 1] = join(b, u + distance, 0, nx, nz)
    elements[f + 2] = elements[f + 4] = join(d, u + distance, 64, nx, nz)
    elements[f + 5] = join(c, u, 64, nx, nz)
    f += 3
  }
  if (copies.length) {
    const size = kind.length + copies.length / 5
    const xyz = new Float32Array(size * 3),
      n = new Float32Array(size * 3)
    const layer = new Uint8Array(size),
      uv = new Int16Array(size * 2)
    xyz.set(position)
    n.set(normals)
    layer.set(kind)
    uv.set(coords)
    for (let i = 0, j = kind.length; i < copies.length; i += 5, j++) {
      const start = 3 * copies[i]
      xyz[3 * j] = position[start]
      xyz[3 * j + 1] = position[start + 1]
      xyz[3 * j + 2] = position[start + 2]
      layer[j] = 11
      uv[2 * j] = copies[i + 1]
      uv[2 * j + 1] = copies[i + 2]
      n[3 * j] = copies[i + 3]
      n[3 * j + 2] = copies[i + 4]
    }
    return { position: xyz, normals: n, kind: layer, coords: uv, elements }
  }
  return { position, normals, kind, coords, elements }
}
