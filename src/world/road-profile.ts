import type { Streets } from './town.ts'
import { pavingOrigin, pavingStyle } from './pavers.ts'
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
  // The high nibble is a render-only finish. Keep the underlying surface
  // kind for rain, navigation and the shared physics mesh.
  // Cull only whole 160 m tiles so adjacent faces always agree on shared UVs.
  const local = position[0] > -1920 && position[0] < -200 && position[2] > 460 && position[2] < 2160
  const layers = local ? kind.slice() : kind
  let mapped: Uint8Array | undefined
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
      if (local) layers[i] |= pavingStyle(snap.segment) << 4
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
  function split(i: number, u: number, v: number, layer: number, nx: number, nz: number) {
    const index = kind.length + copies.length / 6
    copies.push(i, u, v, layer, nx, nz)
    return index
  }
  function join(i: number, u: number, v: number, nx: number, nz: number, layer: number) {
    const old = coords[2 * i]
    if (
      old !== -32768 &&
      (old !== u || layers[i] !== layer || normals[i * 3] * nx + normals[i * 3 + 2] * nz < 0.87)
    )
      return split(i, u, v, layer, nx, nz)
    if (old === -32768) {
      layers[i] = layer
      normals[i * 3] = nx
      normals[i * 3 + 1] = 0
      normals[i * 3 + 2] = nz
    }
    coords[2 * i] = u
    coords[2 * i + 1] = v
    return i
  }
  for (let f = 0; f < elements.length; f += 3) {
    const a = elements[f]
    const k = kind[a]
    if (k !== 11 && (!local || (k !== 2 && k !== 5))) continue
    const b = elements[f + 1],
      d = elements[f + 2]
    // Choose one tangent per triangle, even when the three vertices would
    // snap to different roads at a junction. Project without clamping at nodes.
    const x = (position[3 * a] + position[3 * b] + position[3 * d]) / 3
    const z = (position[3 * a + 2] + position[3 * b + 2] + position[3 * d + 2]) / 3
    const snap = local ? streets.nearest(x, z) : undefined
    const s = snap && snap.edge < 2.6 ? snap.segment : undefined
    const style = s ? pavingStyle(s) : 0
    const layer = k | (style << 4)
    const side = snap && snap.offset < 0 ? -1 : 1
    // Stagger opposite pavements so repairs and kerb joints don't mirror.
    const origin = s && style ? pavingOrigin(s) + side * 7.24 : 0
    if (k !== 11) {
      mapped ??= new Uint8Array(kind.length)
      // Use one signed normal, including across the centre line on end caps.
      const edge = snap ? snap.edge - Math.abs(snap.offset) : 0
      for (let j = f; j < f + 3; j++) {
        const i = elements[j]
        let u = coords[2 * i],
          v = coords[2 * i + 1]
        if (s && style) {
          const px = position[3 * i] - s.x,
            pz = position[3 * i + 2] - s.z
          u = Math.round(64 * (origin + px * s.dx + pz * s.dz))
          v = Math.round(64 * (edge + side * (pz * s.dx - px * s.dz)))
        } else if (layers[i] !== k) {
          const original = k === 2 ? streets.nearest(position[3 * i], position[3 * i + 2]) : undefined
          u = original ? Math.round((original.along % 360) * 64) : 0
          v = original ? Math.round(original.edge * 64) : 0
        }
        if (!mapped[i]) {
          mapped[i] = 1
          layers[i] = layer
          coords[2 * i] = u
          coords[2 * i + 1] = v
        } else if (layers[i] !== layer || coords[2 * i] !== u || coords[2 * i + 1] !== v) {
          elements[j] = split(i, u, v, layer, normals[3 * i], normals[3 * i + 2])
        }
      }
      continue
    }
    // Compiler emits (a,b,d), (a,d,c). Walk each riser from bottom left
    // to bottom right, reusing a neighbour’s texture coordinate when possible.
    const c = elements[f + 5]
    const dx = position[b * 3] - position[a * 3],
      dz = position[b * 3 + 2] - position[a * 3 + 2]
    const m = Math.hypot(dx, dz)
    const distance = Math.round(64 * m)
    const begin = coords[a * 2],
      end = coords[b * 2]
    let u = begin !== -32768 ? begin : end !== -32768 ? end - distance : 0
    if (u + distance > 32767 || u <= -32768) u = 0
    let finish = u + distance
    if (s && style) {
      const start = origin + (position[3 * a] - s.x) * s.dx + (position[3 * a + 2] - s.z) * s.dz
      u = Math.round(64 * start)
      finish = Math.round(64 * (start + dx * s.dx + dz * s.dz))
    }
    const nx = -dz / m,
      nz = dx / m
    elements[f] = elements[f + 3] = join(a, u, 0, nx, nz, layer)
    elements[f + 1] = join(b, finish, 0, nx, nz, layer)
    elements[f + 2] = elements[f + 4] = join(d, finish, 64, nx, nz, layer)
    elements[f + 5] = join(c, u, 64, nx, nz, layer)
    f += 3
  }
  if (copies.length) {
    const size = kind.length + copies.length / 6
    const xyz = new Float32Array(size * 3),
      n = new Float32Array(size * 3)
    const layer = new Uint8Array(size),
      uv = new Int16Array(size * 2)
    xyz.set(position)
    n.set(normals)
    layer.set(layers)
    uv.set(coords)
    for (let i = 0, j = kind.length; i < copies.length; i += 6, j++) {
      const start = 3 * copies[i]
      xyz[3 * j] = position[start]
      xyz[3 * j + 1] = position[start + 1]
      xyz[3 * j + 2] = position[start + 2]
      layer[j] = copies[i + 3]
      uv[2 * j] = copies[i + 1]
      uv[2 * j + 1] = copies[i + 2]
      n[3 * j] = copies[i + 4]
      n[3 * j + 1] = normals[start + 1]
      n[3 * j + 2] = copies[i + 5]
    }
    return { position: xyz, normals: n, kind: layer, coords: uv, elements }
  }
  return { position, normals, kind: layers, coords, elements }
}
