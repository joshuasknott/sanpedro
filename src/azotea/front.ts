import { type Model, windowBay } from '../arcada/model.ts'
import { face, moulding } from '../villas/neighbours.ts'
import { at, type Side } from '../villas/plan.ts'
import { across, doorDepth, doorWidth, type House, floor } from './plan.ts'
import { band } from './roof.ts'

const stone = 0xffedcf,
  timber = 0x624533,
  iron = 0x414139

// Rendered surrounds with a pale raised course above the head, roller
// blinds and dark grilles. Entrance joinery hidden behind the garden walls
// is inferred; no signs, addresses or identifiers from the street photo.
function entry(m: Model, s: Side, u: number, y: number, w: number, d: number) {
  face(m.shell, s, u, y, d, w, 2.44, 0x392f26)
  face(m.shell, s, u, y + 0.04, d + 0.022, w - 0.13, 2.31, timber)
  for (const x of [u - 0.235, u + 0.235]) {
    for (const [dy, h] of [
      [0.18, 0.58],
      [0.91, 1.28],
    ]) {
      face(m.fine, s, x, y + dy, d + 0.035, 0.399, h, 0x422e25)
      face(m.fine, s, x, y + dy + 0.043, d + 0.042, 0.33, h - 0.086, 0x785542)
    }
  }
  moulding(m.fine, s, u - 0.39, y + 1.06, d + 0.074, 0.059, 0.215, 0.074, 0xb59a62)
  moulding(m.shell, s, u, y + 2.531, 0.037, w + 0.38, 0.173, 0.157, stone)
  for (const x of [u - w / 2 - 0.064, u + w / 2 + 0.064]) face(m.shell, s, x, y, 0.022, 0.128, 2.45, stone, 0.84, 1)
  const lamp = u + w / 2 + 0.25
  moulding(m.fine, s, lamp, y + 1.86, 0.092, 0.145, 0.265, 0.17, iron)
  face(m.fine, s, lamp, y + 1.769, 0.183, 0.111, 0.182, 0xffe7b0)
}

function balcony(m: Model, s: Side, y: number, l = 0, r = s.w) {
  const u = (l + r) / 2,
    w = r - l
  face(m.shell, s, u, y, 0, w, 0.42, 0xe8cba7)
  face(m.shell, s, u, y, -0.116, w, 0.42, 0xccb291)
  m.shell.quad(
    at(s, l, y + 0.42, 0.012),
    at(s, r, y + 0.42, 0.012),
    at(s, r, y + 0.42, -0.129),
    at(s, l, y + 0.42, -0.129),
    stone,
  )
  face(m.shell, s, u, y + 0.99, -0.054, w, 0.053, iron)
  face(m.fine, s, u, y + 0.883, -0.062, w, 0.028, iron)
  const count = Math.ceil(w / 0.161)
  for (let i = 0; i <= count; i++) {
    const x = l + 0.041 + ((w - 0.082) * i) / count
    const post = i === 0 || i === count || i % 7 === 0
    face(post ? m.shell : m.fine, s, x, y + 0.41, -0.058, post ? 0.044 : 0.021, 0.59, iron)
  }
}

const slots = [200, 188, 176, 164, 152]

type Opening = { u: number; w: number; kind: 'door' | 'porch' | 'slider' | 'light' }
function openings(h: House, s: Side, top: boolean): Opening[] {
  const dot = across(s.ux, s.uz),
    mid = s.w / 2
  if (!top && s === h.street) {
    const out: Opening[] = [{ u: h.door, w: doorWidth, kind: 'door' }]
    if (s.w > 4.7) out.push({ u: h.door > mid ? 1.22 : s.w - 1.22, w: 1.53, kind: 'light' })
    return out.sort((a, b) => a.u - b.u)
  }
  if (dot > 0.9 && s.w > 4.45) return [{ u: mid, w: top ? 3.15 : s.w - 0.81, kind: top ? 'slider' : 'porch' }]
  if (top && slots.includes(s.id)) return [{ u: mid, w: 1.74, kind: 'slider' }]
  if ((Math.abs(dot) > 0.9 && s.w > 2.33) || (Math.abs(dot) < 0.2 && s.w > 5.32)) {
    const n = s.w > 7.9 ? 2 : 1
    const w = s.w / n > 3.8 ? 1.72 : 1.37
    return Array.from({ length: n }, (_, j) => ({ u: (s.w * (j + 0.5)) / n, w, kind: 'light' }))
  }
  return []
}

function wall(m: Model, h: House, s: Side, top: boolean) {
  const y = h.base + (top ? floor : 0),
    ceiling = h.base + (top ? band : floor)
  const plain = (l: number, r: number, low: number, high: number) => {
    if (r - l > 0.001 && high - low > 0.001)
      face(m.shell, s, (l + r) / 2, low, 0, r - l, high - low, h.paint, 0.91, 1)
  }
  let from = 0,
    seq = 0
  for (const { u, w, kind } of openings(h, s, top)) {
    const l = u - w / 2,
      r = u + w / 2
    const low = y + (kind === 'light' ? 0.91 : 0)
    const head = y + (kind === 'porch' ? 2.74 : kind === 'door' ? 2.44 : 2.43)
    const d = kind === 'porch' ? -1.43 : kind === 'door' ? -doorDepth : -0.185
    plain(from, l, y, ceiling)
    plain(l, r, y, low)
    plain(l, r, head, ceiling)
    from = r
    const p = (x: number, b: number, z = 0) => at(s, x, b, z)
    // Upper sliders already stand on the continuous clay deck.
    if (kind !== 'slider')
      m.shell.quad(
        p(l, low),
        p(r, low),
        p(r, low, d),
        p(l, low, d),
        kind === 'porch' ? 0xc69270 : stone,
        1,
        1,
        0,
        0,
        0.9,
        0.63,
      )
    m.shell.quad(p(r, head), p(l, head), p(l, head, d), p(r, head, d), stone, 1, 1, 0, 0, 0.7, 0.45)
    for (const x of [l, r]) {
      const a = x === l ? head : low,
        b = x === l ? low : head
      m.shell.quad(p(x, a), p(x, b), p(x, b, d), p(x, a, d), stone, 1, 1, 0, 0, 0.89, 0.54)
    }
    const id = h.i * 7 + s.id / 2 + (top ? 3 : 0) + seq++
    if (kind === 'door') entry(m, s, u, y, w, d)
    else if (kind === 'porch') {
      face(m.shell, s, u, y, d, w, head - y, h.paint, 0.72, 0.39)
      windowBay(m, s, u, y + 0.09, d + 0.02, Math.min(w - 0.45, 3.29), 2.24, id)
      for (const x of [l + 0.076, r - 0.076]) moulding(m.fine, s, x, y + 2.52, -0.1, 0.206, 0.174, 0.244, stone)
    } else {
      windowBay(m, s, u, low + 0.052, d, w - 0.105, head - low - 0.104, id)
      face(m.fine, s, u, low + 0.06, d + 0.072, 0.054, head - low - 0.12, stone)
      face(m.shell, s, u, head, 0.021, w + 0.292, 0.119, stone, 0.82, 1)
      face(m.fine, s, u, head + 0.105, 0.04, w + 0.361, 0.052, stone)
      if (kind === 'light') {
        moulding(m.shell, s, u, low - 0.038, 0.03, w + 0.21, 0.082, 0.132, stone)
        if (id % 4 === 0 && !(top && s.id === 0)) {
          face(m.shell, s, u, low + 0.035, -0.047, w, head - low - 0.044, 0xf5ecd8, 0.91, 0.73)
          for (let i = 1; i < 14; i++) face(m.fine, s, u, low + 0.107 * i, -0.04, w, 0.013, 0xc1b8a8)
        } else if (!top && (s.id === 184 || s === h.street || s.w > 6)) {
          // Square section rejas seated just inside the sill.
          for (const dy of [0.14, 1.36]) face(m.fine, s, u, low + dy, -0.011, w, 0.037, iron)
          for (let j = 1; j < 10; j++) face(m.fine, s, l + (w * j) / 10, low, -0.018, 0.022, head - low, iron)
        }
      }
    }
  }
  plain(from, s.w, y, ceiling)
}

// Balustrades belong to the lower slab, leaving the volume above it
// open. At the five deeply recessed stair bays the rail bridges the slot.
export function frontage(m: Model, h: House) {
  for (const s of h.lower) {
    if (s.id < 0) {
      if (s.id === -2) face(m.shell, s, s.w / 2, h.base - 1, 0, s.w, floor + 1, h.paint)
      continue
    }
    m.shell.quad(
      at(s, 0, h.base - 1.25, 0),
      at(s, s.w, h.base - 1.25, 0),
      at(s, s.w, h.base, 0),
      at(s, 0, h.base, 0),
      0xb89878,
      1,
      1.25,
      -2,
      -1.25,
      0.49,
      0.86,
    )
    wall(m, h, s, false)
    const mid = s.w / 2
    face(m.shell, s, mid, h.base + floor - 0.191, 0.023, s.w, 0.191, stone, 0.78, 1)
    face(m.fine, s, mid, h.base + floor - 0.237, 0.017, s.w, 0.042, 0x906e51)
    if (across(s.ux, s.uz) > 0.9 && s.w > 2.5) balcony(m, s, h.base + floor)
    else if ([2, 6, 10, 14, 22, 26, 30, 34, 38, 42, 46, 50, 54, 62, 70, 78, 82].includes(s.id)) {
      const end = [2, 54, 62, 70, 78].includes(s.id)
      const width = Math.min(s.w, 2.04)
      balcony(m, s, h.base + floor, end ? s.w - width : 0, end ? s.w : width)
    }
  }
  for (const s of h.upper) {
    if (s.id < 0) continue
    wall(m, h, s, true)
    if (s.id === 0 || s.id === 100) {
      // Small louvred vents in the two loft gables.
      const u = s.id === 0 ? 6.11 : 1.05,
        y = h.base + 7.14
      face(m.shell, s, u, y, 0.022, 0.95, 0.75, stone)
      face(m.shell, s, u, y + 0.095, 0.044, 0.76, 0.56, 0x56483a)
      for (let i = 1; i <= 6; i++) face(m.fine, s, u, y + 0.089 + i * 0.078, 0.058, 0.76, 0.033, 0x927658)
    }
    if (slots.includes(s.id)) {
      const [x, , z] = at(s, 0, 0, 2.42)
      balcony(m, { ...s, x, z }, h.base + floor)
    }
  }
}
