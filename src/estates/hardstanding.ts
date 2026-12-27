import { mix } from '../math.ts'
import type { streetProfile } from '../world/road-profile.ts'
import type { Streets } from '../world/town.ts'

// The small cadastral annex beside the Calle 16 crossing opens directly
// onto the walk. The 46–53 cm apron is inferred from the garage opening.
// Split the one verge triangle at the existing back edge of the pavement.
// Its third corner lies inside the garage, giving both jambs a slight splay.
export function hardstanding(
  streets: Streets,
  east: number,
  south: number,
  tile: ReturnType<typeof streetProfile>,
) {
  if (east !== -1600 || south !== 800) return
  const wall = streets.lots
    .at(-1443.675, 922.725)
    .find(({ p }) => p[0] === -1445.35 && p[1] === 920.4 && p[2] === -1442 && p[3] === 925.05)
  if (!wall) return
  const { position: p, kind, coords, elements: e } = tile
  const [x, z, xx, zz] = wall.p
  const width = Math.hypot(xx - x, zz - z)
  const dx = (xx - x) / width,
    dz = (zz - z) / width
  const along = (i: number) => (p[3 * i] - x) * dx + (p[3 * i + 2] - z) * dz
  const out = (i: number) => (p[3 * i + 2] - z) * dx - (p[3 * i] - x) * dz

  for (let i = 0; i < e.length; i += 3) {
    if (kind[e[i]] !== 0) continue
    let a = e[i],
      b = e[i + 1],
      c = e[i + 2]
    // Identify the edge by its span across the full door, independent
    // of the order in which the compiler listed the triangle's corners.
    if (out(b) < 0) [a, b, c] = [b, c, a]
    else if (out(c) < 0) [a, b, c] = [c, a, b]
    if (
      out(a) > -4 ||
      along(a) < 0 ||
      along(a) > width ||
      along(b) > 0 ||
      along(c) < width ||
      out(b) < 0.4 ||
      out(b) > 0.6 ||
      out(c) < 0.4 ||
      out(c) > 0.6
    )
      continue
    const span = along(c) - along(b)
    const left = -along(b) / span,
      right = (width - along(b)) / span
    const n = kind.length
    // Keep both joins on the original plane. Duplicate just the three
    // paving corners for the material and UV seam, with no overlay mesh.
    function split(src: Float32Array) {
      const dest = new Float32Array(src.length + 15)
      dest.set(src)
      for (let j = 0; j < 3; j++) {
        const u = src[3 * b + j],
          v = src[3 * c + j]
        dest[3 * n + j] = dest[3 * (n + 3) + j] = mix(u, v, left)
        dest[3 * (n + 1) + j] = dest[3 * (n + 4) + j] = mix(u, v, right)
        dest[3 * (n + 2) + j] = src[3 * a + j]
      }
      return dest
    }
    tile.position = split(p)
    tile.normals = split(tile.normals)
    tile.kind = new Uint8Array(n + 5)
    tile.kind.set(kind)
    tile.kind.fill(5 | (3 << 4), n + 2) // Grey paving with its own joints and rain response.
    tile.coords = new Int16Array(coords.length + 10)
    tile.coords.set(coords)
    // Line the stone courses up with the footway and the centre door seam.
    const center = Math.round(32 * width)
    const depth = mix(out(b), out(c), (along(a) - along(b)) / span) - out(a)
    tile.coords.set(
      [
        coords[2 * b],
        0,
        coords[2 * c],
        0,
        Math.round(64 * along(a)) - center,
        Math.round(64 * (1 + depth)),
        -center,
        64,
        center,
        64,
      ],
      coords.length,
    )
    tile.elements = new Uint16Array(e.length + 6)
    tile.elements.set(e.subarray(0, i))
    tile.elements.set([a, b, n, n + 2, n + 3, n + 4, a, n + 1, c], i)
    tile.elements.set(e.subarray(i + 3), i + 9)
    return
  }
}
