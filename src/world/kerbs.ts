import { Grid, mix } from '../math.ts'
import type { streetProfile } from './road-profile.ts'
import mouths from './kerbs.json' with { type: 'json' }

// scripts/map/kerbs.ts fits these frames to the compiled asphalt edge.
// The lowest of three reductions gives a central ramp with two triangular
// returns. Leave an 18 mm lip and recover the full kerb 1.30 m inland.
export const kerbHeight = 0.135
const drop = kerbHeight - 0.018
const depth = 1.3
// A 6% return keeps a planted foot within 5 cm of the walker's
// centre even on Calle 16's steeper stretches.
export const kerbWing = 1.95

type Plane = { x: number; z: number; h: number }
type Cut = { left: Plane; right: Plane; back: Plane; bends?: { seam: Plane; back: Plane }[] }
const cuts = new Grid<Cut>(10)
const tiles = new Grid<Cut>(160)
for (const [x, z, dx, dz, half, ...wall] of mouths) {
  const plane = (a: number, b: number, c: number) => ({ x: a * drop, z: b * drop, h: (c - a * x - b * z) * drop })
  const cut: Cut = {
    left: plane(dx / kerbWing, dz / kerbWing, 1 + half / kerbWing),
    right: plane(-dx / kerbWing, -dz / kerbWing, 1 + half / kerbWing),
    back: plane(-dz / depth, dx / depth, 1),
  }
  if (wall.length) {
    // Adjacent ramp planes meet on the bisector of each corner. Their
    // reductions match along this line all the way back to full height.
    // Keep one pair of 6% end returns for the entire driveway.
    cut.bends = []
    let prevX = 0,
      prevZ = 0
    for (let i = 0; i + 3 < wall.length; i += 2) {
      const a = wall[i],
        b = wall[i + 1],
        vx = wall[i + 2] - a,
        vz = wall[i + 3] - b
      const length = Math.hypot(vx, vz),
        tx = vx / length,
        tz = vz / length
      const back = plane(-tz / depth, tx / depth, 1 + (tz * (a - x) - tx * (b - z)) / depth)
      if (i === 0) {
        cut.back = back
        cut.left = plane(tx / kerbWing, tz / kerbWing, 1 + (half * (dx * tx + dz * tz)) / kerbWing)
      } else {
        const nx = (prevX + tx) / 2,
          nz = (prevZ + tz) / 2
        const seam = plane(nx, nz, (x - a) * nx + (z - b) * nz)
        cut.bends.push({ seam, back })
      }
      if (i + 4 === wall.length)
        cut.right = plane(-tx / kerbWing, -tz / kerbWing, 1 + (half * (dx * tx + dz * tz)) / kerbWing)
      prevX = tx
      prevZ = tz
    }
  }
  const r = Math.hypot(half + kerbWing, depth)
  cuts.add(x, z, cut, r)
  tiles.add(x, z, cut, r)
}

function value(p: Plane, x: number, z: number) {
  return p.x * x + p.z * z + p.h
}

// Only cap and footway hits reach this function. Exclude the other side
// of the street, where extrapolating the back plane would cross the road.
export function kerbDrop(x: number, z: number) {
  for (const cut of cuts.at(x, z)) {
    const { left, right } = cut
    let back = cut.back
    if (cut.bends)
      for (const bend of cut.bends) {
        if (value(bend.seam, x, z) < 0) break
        back = bend.back
      }
    const h = value(back, x, z)
    if (h <= 0 || h > drop + 0.02) continue
    const d = Math.min(h, value(left, x, z), value(right, x, z))
    if (d > 0) return d
  }
  return 0
}

type Vertex = { x: number; y: number; z: number; nx: number; ny: number; nz: number; u: number; v: number }
type Face = Vertex[]

function split(face: Face, p: Plane, q?: Plane) {
  const inside: Face = [],
    outside: Face = []
  const side = (a: Vertex) => {
    const d = value(p, a.x, a.z) - (q ? value(q, a.x, a.z) : 0)
    // A return can end at a previous corner. Snap within 0.01 mm of
    // height to avoid slivers narrower than a Float32 map coordinate.
    return Math.abs(d) < 0.00001 ? 0 : d
  }
  let a = face[face.length - 1],
    da = side(a)
  for (const b of face) {
    const db = side(b)
    if (da * db < 0) {
      const t = da / (da - db)
      const v = {
        x: mix(a.x, b.x, t),
        y: mix(a.y, b.y, t),
        z: mix(a.z, b.z, t),
        nx: mix(a.nx, b.nx, t),
        ny: mix(a.ny, b.ny, t),
        nz: mix(a.nz, b.nz, t),
        u: mix(a.u, b.u, t),
        v: mix(a.v, b.v, t),
      }
      inside.push(v)
      outside.push(v)
    }
    if (db >= 0) inside.push(b)
    if (db <= 0) outside.push(b)
    a = b
    da = db
  }
  return [inside, outside]
}

function lower(face: Face, cut: Cut, wall: boolean): Face[] {
  let back = cut.back
  if (!cut.bends) return lowerSection(face, cut, wall, back)
  if (face.every((v) => value(cut.left, v.x, v.z) <= 0) || face.every((v) => value(cut.right, v.x, v.z) <= 0))
    return [face]
  const parts: Face[] = []
  let remaining = face
  for (const bend of cut.bends) {
    const [next, here] = split(remaining, bend.seam)
    if (here.length >= 3) parts.push(...lowerSection(here, cut, wall, back))
    if (next.length < 3) return parts
    remaining = next
    back = bend.back
  }
  parts.push(...lowerSection(remaining, cut, wall, back))
  return parts
}

function lowerSection(face: Face, { left, right }: Cut, wall: boolean, back: Plane): Face[] {
  // The horizontal triangles and the upright strip share their edge.
  // Clip both in plan, retaining the bottom of the strip at road height.
  if (face.every((v) => value(back, v.x, v.z) > drop + 0.02)) return [face]
  const parts: Face[] = []
  let center = face
  for (const plane of [back, left, right]) {
    const [inside, outside] = split(center, plane)
    if (inside.length < 3) return [face]
    if (outside.length >= 3) parts.push(outside)
    center = inside
  }
  const slope = (points: Face, p: Plane) => {
    if (points.length < 3) return
    parts.push(
      points.map((v) => ({
        ...v,
        y: v.y - value(p, v.x, v.z) * (wall ? v.v / 64 : 1),
        nx: wall ? v.nx : v.nx + p.x,
        nz: wall ? v.nz : v.nz + p.z,
      })),
    )
  }
  for (const plane of [left, right]) {
    const [inside, outside] = split(center, plane, back)
    slope(outside, plane)
    center = inside
    if (!center.length) break
  }
  slope(center, back)
  return parts
}

// Split only when streaming an affected tile. Interpolate the original
// facets instead of re-sampling the survey or snapping new points to the
// compiler's 5 cm grid. All asphalt vertices and road triangles stay intact.
export function lowerKerbs(x: number, z: number, data: ReturnType<typeof streetProfile>) {
  if (!tiles.at(x, z).length) return data
  const { position: p, normals: n, kind: k, coords: uv, elements: e } = data
  const vertex = (i: number): Vertex => ({
    x: p[i * 3],
    y: p[i * 3 + 1],
    z: p[i * 3 + 2],
    nx: n[i * 3],
    ny: n[i * 3 + 1],
    nz: n[i * 3 + 2],
    u: uv[i * 2],
    v: uv[i * 2 + 1],
  })
  const positions: number[] = [],
    normals: number[] = [],
    coords: number[] = [],
    kinds: number[] = [],
    indices: number[] = []
  let start = 0
  for (let i = 0; i < e.length;) {
    const begin = i,
      a = e[i],
      kind = k[a] & 15
    const wall = kind === 11
    i += wall ? 6 : 3
    if (kind !== 2 && kind !== 5 && !wall) continue
    // The compiler clips every triangle to exactly one 10 m cell.
    const b = e[begin + 1],
      c = e[begin + 2]
    const nearby = cuts.at((p[3 * a] + p[3 * b] + p[3 * c]) / 3, (p[3 * a + 2] + p[3 * b + 2] + p[3 * c + 2]) / 3)
    if (!nearby.length) continue
    // streetProfile preserves the compiler's (a,b,d), (a,d,c)
    // wall pairs. Cut one quad, keeping the face and cap joints aligned.
    const source = [vertex(a), vertex(b), vertex(c)]
    if (wall) source.push(vertex(e[begin + 5]))
    let parts = lower(source, nearby[0], wall)
    for (let j = 1; j < nearby.length; j++) parts = parts.flatMap((face) => lower(face, nearby[j], wall))
    if (parts[0] === source) continue
    for (let j = start; j < begin; j++) indices.push(e[j])
    start = i
    for (const face of parts) {
      const base = k.length + kinds.length
      for (const v of face) {
        positions.push(v.x, v.y, v.z)
        normals.push(v.nx, v.ny, v.nz)
        coords.push(Math.round(v.u), Math.round(v.v))
        kinds.push(k[a])
      }
      for (let j = 2; j < face.length; j++) indices.push(base, base + j - 1, base + j)
    }
  }
  if (!start) return data
  for (let j = start; j < e.length; j++) indices.push(e[j])
  const size = k.length + kinds.length
  const position = new Float32Array(size * 3),
    normal = new Float32Array(size * 3)
  const coord = new Int16Array(size * 2),
    kind = new Uint8Array(size)
  position.set(p)
  position.set(positions, p.length)
  normal.set(n)
  normal.set(normals, n.length)
  coord.set(uv)
  coord.set(coords, uv.length)
  kind.set(k)
  kind.set(kinds, k.length)
  return { position, normals: normal, kind, coords: coord, elements: Uint16Array.from(indices) }
}
