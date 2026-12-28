import type { Batch, V } from '../world/batch.ts'

type Rand = () => number

// A palmately divided leaf in the 64 × 128 strip between the feathers
// and porch pots. The first 18 rows are the narrow stem. The lobes have
// their widest part past the middle, then turn down to short pointed tips.
export function leafSwatch(pixels: Uint8ClampedArray, rand: Rand) {
  const paint = (x: number, y: number, r: number, g: number, b: number) => {
    pixels.set([r, g, b, 255], ((128 + y) * 256 + 128 + x) * 4)
  }
  for (let y = 2; y <= 24; y++) {
    paint(31, y, 72, 79, 38)
    paint(32, y, 118, 121, 62)
  }
  // Paint the two short back leaflets first. A curved ridge and a soft
  // streak on one shoulder give each blade its own waxy reflection.
  for (const j of [-3, 3, -2, 2, -1, 1, 0]) {
    const reach = 103 - 4.6 * j * j - rand() * 9
    const spread = 8.55 * j + (rand() - 0.5) * 1.6
    const bend = (rand() - 0.5) * 4
    const tone = 0.87 + rand() * 0.29
    for (let y = 18; y < 18 + reach; y++) {
      const t = (y - 18) / reach
      const ridge = 31.5 + spread * (1 - (1 - t) ** 2.7) + bend * Math.sin(t * Math.PI)
      const width = 0.39 + (4.45 - 0.28 * Math.abs(j)) * Math.sin(Math.PI * t ** 1.32) ** 0.61
      for (let x = Math.ceil(ridge - width); x <= ridge + width; x++) {
        const u = (x - ridge) / width
        const cross = Math.abs(u)
        const vein = Math.max(0, 1 - Math.abs(x - ridge) * 1.64) * (1 - t)
        const ribs = Math.sin(t * 70 - 5.8 * cross)
        const across = u - 0.36 + 0.19 * Math.sin(t * 8 + j)
        const along = t - 0.53 - 0.12 * Math.sin(2.2 * j)
        const gleam = Math.exp(-10 * across * across - 17 * along * along)
        const shade = tone * (0.83 + 0.17 * u + 0.22 * cross + 0.055 * ribs + 0.11 * t)
        paint(
          x,
          y,
          58 * shade + 47 * vein + 62 * gleam,
          90 * shade + 52 * vein + 66 * gleam,
          47 * shade + 84 * gleam,
        )
      }
    }
  }
}

// Two sprays on each low fork. Spend the same 24 triangles on a pair of
// supple stems and four cupped fans. Each pair uses nine random samples,
// preserving the sequence for all the other planting along the court.
export function leafCluster(batch: Batch, origin: V, turn: number, rand: Rand, height = 0) {
  const [x, y, z] = origin
  const roadside = z < -6
  for (const sign of [-1, 1]) {
    const outer = roadside && !height && sign === 1
    const angle = turn + sign * 1.38
    const reach = outer ? 0.82 + rand() * 0.31 : 0.18 + rand() * 0.34
    const dx = Math.cos(angle) * (outer ? 0.51 : reach)
    const dz = outer ? reach : Math.sin(angle) * reach * 0.63
    const rise = height ? height * (0.76 + rand() * 0.29) : 0.38 * rand() - 0.12
    const stem = 0.009 + 0.006 * rand()
    // Keep the backs of the sprays inside the garden wall. The low shoots
    // by the window turn in from the tips of the existing overhanging arms.
    const depth = roadside ? Math.max(-10.045, z + dz) : -0.42 + 0.36 * (z + 0.74 + dz)
    const base: V = [x + dx, y + rise, depth]
    const width = stem / Math.hypot(dx, depth - z)
    const side = (p: V, w: number): V => [p[0] + (depth - z) * width * w, p[1], p[2] - dx * width * w]
    // Sample the solid centre of the petiole, in the same cutout draw.
    batch.quad(
      side(origin, 1),
      side(origin, -1),
      side(base, -0.57),
      side(base, 0.57),
      0xd8b886,
      0,
      0,
      160.5 / 256,
      134.5 / 256,
      0.56,
      0.91,
    )
    for (const hand of [-1, 1]) {
      const a = (outer ? 1.66 + 0.51 * Math.cos(turn) : angle) + hand * 0.98
      const c = Math.cos(a),
        s = Math.sin(a)
      const size = (roadside && !height ? 0.56 : 0.4) + 0.22 * rand()
      const drop = 0.34 + 0.49 * rand()
      const value = 0.93 + 0.44 * rand()
      const vertex = (u: number, t: number, light: number) => {
        const w = size * u * 0.53
        const d = size * (t === 1 ? 0.78 : 1.08 * t)
        const h = t === 1 ? -drop : t * (0.34 - 0.21 * Math.abs(u))
        const twist = w * Math.sin(3.4 * a) * 0.36
        const offset = s * d + c * w
        const room = offset > 0 ? -depth - 0.09 : depth + (roadside ? 10.12 : 0.67)
        const p: V = [
          base[0] + c * d - s * w,
          base[1] + h * size + twist,
          depth + offset * Math.min(1, room / size),
        ]
        return batch.vertex(
          p,
          hand > 0 ? 0xe4f3ff : 0xfff9d7,
          (160 + 32 * hand * u) / 256,
          (128 + 128 * t) / 256,
          light * value,
        )
      }
      const root = vertex(0, 0, 0.51)
      const l = vertex(-1, 0.39, 0.9),
        ridge = vertex(0, 0.39, 1.19),
        r = vertex(1, 0.39, 1.01)
      const left = vertex(-1, 1, 0.78),
        right = vertex(1, 1, 0.86)
      batch.triangle(root, ridge, l)
      batch.triangle(root, r, ridge)
      batch.triangle(l, ridge, left)
      batch.triangle(left, ridge, right)
      batch.triangle(ridge, r, right)
    }
  }
}
