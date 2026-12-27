import { distance, mix, random } from '../math.ts'
import type { Point } from '../math.ts'
import { paint } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import type { Work } from './finishes.ts'
import type { Palette } from './layout.ts'

export interface Section extends Point {
  y: number
  nx: number
  nz: number
}

// Follow the same mitres and grade as the masonry, stopping short of the
// terminal piers. Only the shoulders tuck in further at the ends of a run.
export function hedge(m: Work, path: Section[], style: Palette, sill: number, fine: boolean) {
  // Bespoke planting already covers these beds in gardenTrim.
  if (fine && style.frontage && style.frontage !== 'fluted' && style.frontage !== 'planter') return
  const first = path[0],
    last = path[path.length - 1]
  const west = style.frontage === 'ochre' && last.x < first.x
  const tall = west && first.z < 911
  const leaf = west ? 0x778e49 : style.hedge
  const base =
    style.frontage === 'ochre' ? 2.9 : style.frontage === 'planter' ? 2.42 : Math.max(style.height + 0.48, 2.05)
  const seed = Math.round(first.x * 11771) ^ Math.round(first.z * 3163)
  const rand = random(seed)
  const cutAt = (i: number, j: number) => Math.min(0.34, distance(path[i], path[j]) * 0.25)
  const startCut = cutAt(0, 1),
    endCut = cutAt(path.length - 1, path.length - 2)
  let length = 0
  const line = path.map((p, i) => {
    const cut = p === first ? startCut : p === last ? endCut : 0
    const sign = p === first ? 1 : -1
    const x = p.x + sign * cut * p.nz,
      z = p.z - sign * cut * p.nx
    if (i > 0) length += distance(p, path[i - 1]) - cut - (i === 1 ? startCut : 0)
    const top = base + 0.08 * Math.sin(x * 0.61 + z * 0.28) + (rand() - 0.5) * 0.094
    const shoulder = -0.224 - 0.043 * rand()
    const sun = 0.86 + 0.32 * rand()
    const face = 1 + 0.14 * Math.sin(0.34 * x - 0.51 * z)
    function point(h: number, d: number, tuck = 0): V {
      const u = sign * Math.min(cut * 0.53, tuck)
      return [x + d * p.nx + u * p.nz, p.y + h, z + d * p.nz - u * p.nx]
    }
    return { point, top, shoulder, sun, face, u: length }
  })

  if (fine) {
    const spacing = style.frontage ? 5.4 : 0.83
    let index = 1
    for (let u = 0.47 + rand() * 0.29; u < length - 0.46; u += spacing * (0.69 + 0.67 * rand())) {
      while (line[index].u < u) index++
      const a = line[index - 1],
        b = line[index]
      const t = (u - a.u) / (b.u - a.u)
      const h = mix(a.top, b.top, t)
      // A few flexible stems droop across the face. The rest emerge on
      // either side of the ridge, catching different amounts of sky light.
      const side = !style.frontage && h - style.height > 0.64 && rand() < 0.32
      const droop = side && rand() < 0.54
      const inward = !side && rand() < 0.34
      const reach = side ? 0.23 + 0.17 * rand() : 0.28 + 0.2 * rand()
      const root = side ? mix(style.height + 0.04, h - 0.44, rand()) : h - 0.185
      const rootDepth = side || inward ? -0.32 : -0.44
      const tipDepth = side ? -0.105 : inward ? -0.51 : -0.19
      const width = Math.min(0.25 + 0.2 * rand(), u - 0.11, length - u - 0.11)
      const lean = (rand() - 0.5) * 0.2
      const twist = (rand() - 0.5) * 0.19
      // Interpolate across the actual bend when a fan straddles a joint.
      function shoot(s: number, tip: boolean): V {
        const along = u + s * width + (tip ? lean : 0)
        let k = index
        while (k > 1 && along < line[k - 1].u) k--
        while (k < line.length - 1 && along > line[k].u) k++
        const l = line[k - 1],
          r = line[k]
        const d = tip ? tipDepth + twist * s : rootDepth
        const rise = tip !== droop ? reach : 0
        const at = (q: typeof a) => q.point(root + q.top - h + rise, d)
        const p = at(l),
          q = at(r)
        const f = (along - l.u) / (r.u - l.u)
        return [mix(p[0], q[0], f), mix(p[1], q[1], f), mix(p[2], q[2], f)]
      }
      const tint = rand() < 0.42 ? leaf : rand() < 0.68 ? 0x87994f : 0xa5ad5d
      m.spray(shoot(-1, false), shoot(1, false), shoot(1, true), shoot(-1, true), tint, rand() < 0.5 ? 0 : 1)
    }
    return
  }

  // Share vertices along and around the crown. Smooth normals span the
  // shoulder and both pitches without adding subdivisions along the street.
  const phase = rand()
  const foliage = paint(leaf)
  const tip = foliage.clone().lerp(paint(0xa6af58), 0.2).getHex()
  // Recover some reflected light on deep green privet without bleaching
  // the lighter cultivars. The ridge catches sky independently of the face.
  const bounce = Math.max(1, Math.min(1.38, 0.093 / foliage.g))
  // Crop the strip above high sills. On the taller ochre frontage give
  // the face more rows and a wider repeat to avoid stretching the leaves.
  const high = base - sill > 1.65 && !tall
  const repeat = high ? 3.85 : 2.8
  const faceRow = high ? 106 : Math.min(92, 6 + (base - sill + 0.11) * 92)
  let previous: number[] = []
  for (const { point, top, shoulder, sun, face, u } of line) {
    const front = point(top - 0.15, shoulder, 0.05)
    const crest = point(top, -0.437, 0.17)
    const rear = point(top - 0.092, -0.705, 0.1)
    const back = point(-0.22, -0.77)
    const lit = face * bounce
    const vertex = (p: V, row: number, light: number, tint = leaf) =>
      m.privet(p, tint, phase + u / repeat, row, light)
    const row = [vertex(point(sill - 0.26, -0.21), 6, 0.64 * lit)]
    if (tall) row.push(vertex(point(top * 0.49, -0.225), 122, 1.12 * lit))
    row.push(
      vertex(front, tall ? 42 : faceRow, 1.58 * lit),
      vertex(crest, tall ? 23 : (faceRow + 122) / 2, 1.4 * sun, tip),
      vertex(rear, tall ? 6 : 122, 1.28 * sun),
      vertex(back, tall ? 122 : 6, 0.46 * face),
    )
    for (let i = 1; i < previous.length; i++) {
      m.triangle(previous[i - 1], row[i - 1], row[i])
      m.triangle(previous[i - 1], row[i], previous[i])
    }
    previous = row
    if (u === 0 || u === length) {
      const foot = m.privet(point(-0.16, -0.21), leaf, 0, 6, 0.42)
      const join = m.privet(point(sill - 0.26, -0.21), leaf, 0, 26, 0.55)
      const end = m.privet(back, leaf, 0.23, 6, 0.39)
      const l = m.privet(front, leaf, 0.02, 104, 1.29 * lit)
      const mid = m.privet(crest, tip, 0.095, 122, sun * 1.18)
      const r = m.privet(rear, leaf, 0.21, 113, sun)
      m.triangle(foot, join, end)
      if (tall) {
        const halfway = m.privet(point(top * 0.49, -0.225), leaf, 0.01, 62, 0.85)
        m.triangle(join, halfway, end)
        m.triangle(halfway, l, end)
      } else m.triangle(join, l, end)
      m.triangle(l, mid, end)
      m.triangle(mid, r, end)
    }
  }
}
