import { centroid, edges } from '../math.ts'
import { at, plan } from '../villas/plan.ts'
import type { Side, Villa } from '../villas/plan.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'

type Solid = { x: number; z: number; r: number }
type Point = (u: number, y: number, depth: number) => V

// Recover just the three rows lining the entrance from the spatial index.
// Use the buildings.ts base and the villa plan so trim stays registered to
// the atlas as ground levels change. All three outlines wind clockwise.
function row(streets: Streets, x: number, z: number) {
  const p = streets.lots.at(x, z).find((lot) => lot.p[0] === x && lot.p[1] === z)?.p
  if (!p) return
  let min = Infinity,
    max = -Infinity,
    area = 0
  edges(p, (a, b, c, d) => {
    const h = streets.height(a, b)
    min = Math.min(min, h)
    max = Math.max(max, h)
    area += (b * c - a * d) / 2
  })
  const base = min + (max - min) * 0.43 + 0.12
  return plan({ ...centroid(p), p, area, base, floors: 2, style: 0 }, streets)
}

// Side flights to a raised landing. Continuous iron handrail and fine
// vertical pickets share the same profile as the terracotta stair noses.
function stoop(batch: Batch, solids: Solid[], s: Side, pos: Point, y: number, half: number) {
  const iron = 0x393a39
  const tread = (u: number, width: number, height: number) => {
    const [x, , z] = pos(u, 0, 0.43)
    batch.box(x, y + height / 2 - 0.07, z, width, height + 0.14, 0.86, 0xefd9c3, s.ux, s.uz)
    batch.box(x, y + height + 0.021, z, width + 0.035, 0.042, 0.9, 0xba7656, s.ux, s.uz)
  }
  tread(0, half * 2, 0.45)
  for (const sign of [-1, 1]) {
    tread(sign * (half + 0.145), 0.29, 0.3)
    tread(sign * (half + 0.435), 0.29, 0.15)
  }
  const end = half + 0.58
  const rail = (u: number, v: number, h: number, k: number) => {
    const n = Math.ceil((v - u) / 0.14)
    for (let i = 0; i < n; i++) {
      const a = u + ((v - u) * i) / n
      const top = h + ((k - h) * i) / n + y + 0.91
      const [x, , z] = pos(a, top, 0.824)
      batch.box(x, top - 0.51, z, 0.027, 1.02, 0.027, iron, s.ux, s.uz)
    }
    const line = (a: number, b: number, d: number) => pos(a, b + y + 0.91, d)
    for (const d of [0.8, 0.848]) {
      batch.quad(line(u, h, d), line(v, k, d), line(v, k + 0.047, d), line(u, h + 0.047, d), iron)
    }
    batch.quad(
      line(u, h + 0.047, 0.8),
      line(v, k + 0.047, 0.8),
      line(v, k + 0.047, 0.848),
      line(u, h + 0.047, 0.848),
      iron,
    )
  }
  rail(-end, -half, 0.15, 0.45)
  rail(-half, half, 0.45, 0.45)
  rail(half, end, 0.45, 0.15)
  const [x, , z] = pos(end, 0, 0.824)
  batch.box(x, y + 0.58, z, 0.033, 0.96, 0.033, iron, s.ux, s.uz)
  const count = Math.ceil((2 * end - 0.4) / 0.4)
  for (let i = 0; i <= count; i++) {
    const [a, , b] = pos((end - 0.2) * ((2 * i) / count - 1), 0, 0.46)
    solids.push({ x: a, z: b, r: 0.42 })
  }
}

function blind(batch: Batch, s: Side, pos: Point, half: number, top: number, drop: number) {
  const foot = top - drop
  const count = Math.ceil(drop / 0.064)
  for (let i = 0; i < count; i++) {
    const y = foot + (drop * i) / count,
      h = y + drop / count
    batch.quad(
      pos(-half, y, 0.056),
      pos(half, y, 0.056),
      pos(half, h, 0.056),
      pos(-half, h, 0.056),
      i % 3 ? 0xc69857 : 0xbd8d50,
      1,
      1,
      0,
      0,
      0.53,
      1,
    )
  }
  // A faceted roll under the woven sheet, pinched by dark webbing.
  const ring = (side: number, i: number) => {
    const angle = (i * Math.PI) / 4
    return pos(side * (half + 0.02), foot + 0.066 * Math.sin(angle), 0.09 + 0.066 * Math.cos(angle))
  }
  for (let i = 0; i < 8; i++) {
    batch.quad(ring(-1, i), ring(1, i), ring(1, i + 1), ring(-1, i + 1), 0xc29254)
    for (const side of [-1, 1]) {
      batch.triangle(
        batch.vertex(pos(side * (half + 0.02), foot, 0.09), 0x704728),
        batch.vertex(ring(side, i), 0x986739),
        batch.vertex(ring(side, i + 1), 0x986739),
      )
    }
  }
  for (const u of [-half * 0.69, half * 0.69]) {
    const [a, , b] = pos(u, foot, 0.092)
    batch.box(a, foot, b, 0.038, 0.14, 0.143, 0x68482f, s.ux, s.uz, true)
    batch.quad(
      pos(u, foot, 0.064),
      pos(u + 0.018, foot, 0.064),
      pos(u + 0.018, top, 0.064),
      pos(u, top, 0.064),
      0x654730,
    )
  }
}

export function houses(streets: Streets, batch: Batch, solids: Solid[]) {
  const sage = 0x859584,
    ochre = 0xc08a3c,
    cream = 0xffedcf,
    blush = 0xf4c8b5
  function front(v: Villa | undefined, id: number, color: number, surround: number, stairs = false) {
    const s = v?.sides.find((side) => side.id === id)
    if (!v || !s) return
    const levels = v.pueblo?.get(s)
    const span = s.w / s.bays
    const upper = v.base + v.floor
    for (let i = 0; i < s.bays; i++) {
      const ground = levels?.[i] ?? v.base
      const key = v.seed + 13 * s.id + 7 * i
      const door =
        (s === v.entry || (levels && s.bays >= 4)) &&
        i % 3 === Math.floor((s.bays - 1) / 2) % 3 &&
        upper - ground >= 2.65
      const balcony = !door && span > 2.8 && key % 3 !== 1
      const pos: Point = (u, y, d) => at(s, (i + 0.5) * span + u, y, d)
      const panel = (a: number, b: number, y: number, h: number, d: number, tint: number, low = 1, high = 1) =>
        batch.quad(pos(a, y, d), pos(b, y, d), pos(b, h, d), pos(a, h, d), tint, 1, 1, 0, 0, low, high)

      // Leave the glass and night lighting exposed. Atlas shutters and
      // projecting balcony slabs are already supplied by villas/facades.
      for (const upstairs of [false, true]) {
        const entry = !upstairs && door
        const french = upstairs && balcony
        const y = upstairs ? upper : ground
        const height = upstairs ? v.floor : upper - ground
        const half = span * (entry ? 0.235 : french ? 0.278 : 0.183)
        const sill = y + height * (entry ? 0 : french ? 0.144 : 0.353)
        const top = y + height * (entry ? 0.77 : 0.82)
        const wash = i < 2 ? color : 0xfff9ec
        const trim = i < 2 ? surround : i === 2 ? 0xb77d60 : sage
        const start = upstairs ? upper : ground - 0.11
        const end = y + height
        for (const sign of [-1, 1]) {
          const a = sign * half,
            b = sign * (span / 2)
          panel(Math.min(a, b), Math.max(a, b), start, end, 0.009, wash, upstairs ? 1 : 0.68, upstairs ? 0.84 : 1)
        }
        if (!entry) panel(-half, half, start, sill, 0.009, wash, upstairs ? 1 : 0.68, upstairs ? 0.98 : 0.8)
        panel(-half, half, top, end, 0.009, wash, upstairs ? 0.87 : 0.95, upstairs ? 0.84 : 1)
        if (entry) {
          if (stairs) stoop(batch, solids, s, pos, ground + 0.075, half + 0.12)
          else if (s.bays === 4) {
            // Soft grey-green arch over the court entrance. The
            // existing stone capitals and timber leaves stand proud.
            const spring = ground + height * 0.791 + 0.07
            const arch = (j: number, rim: number) => {
              const t = (Math.PI * j) / 12
              return pos((half + rim) * Math.cos(t), spring + (height * 0.11 + rim) * Math.sin(t), 0.068)
            }
            for (let j = 0; j < 12; j++) {
              batch.quad(arch(j, 0), arch(j + 1, 0), arch(j + 1, 0.142), arch(j, 0.142), sage)
            }
            panel(-half - 0.145, -half, ground, top, 0.133, sage)
            panel(half, half + 0.145, ground, top, 0.133, sage)
          }
          continue
        }
        // Keep the painted frame behind the timber leaves and iron bars.
        const lip = french ? 0.115 : 0.082
        panel(-half - lip, -half, sill, top, 0.025, trim)
        panel(half, half + lip, sill, top, 0.025, trim)
        panel(-half - lip, half + lip, top, top + lip, 0.025, trim)
        if (upstairs && (key % 4 === 0 || (french && i === 1))) {
          blind(batch, s, pos, half - 0.028, top, height * (key % 2 ? 0.23 : 0.41))
        }
      }
    }
  }
  const east = row(streets, -1333.41, 1586.76)
  const west = row(streets, -1349.11, 1597.26)
  const court = row(streets, -1340.39, 1611.18)
  front(east, 2, cream, sage)
  front(east, 4, 0xfffdf6, sage, true)
  front(east, 6, cream, ochre)
  front(west, 0, blush, 0x934e47)
  front(west, 2, blush, ochre)
  front(court, 0, cream, ochre)
  front(court, 14, 0xfffdf6, sage)
}
