import type { Model } from '../arcada/model.ts'
import { inside, mix, random } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'

import { sections, mouth, carPark } from './gravel.ts'
export { carPark } from './gravel.ts'

type Solid = { x: number; z: number; r: number }

// The fine aggregate, wheel paths and darkening at the margins share
// vertices across sections. Fit the last strip to the bend in the kerb.
function gravel({ shell, fine }: Model, streets: Streets) {
  const rand = random(309)
  let previous: number[] = []
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    const steps = Math.ceil(
      Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(b[2] - a[2], b[3] - a[3])) / 1.6,
    )
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const t = j / steps
      const row: number[] = []
      for (let k = 0; k <= 16; k++) {
        const u = k / 16
        let bx = mix(b[0], b[2], u),
          bz = mix(b[1], b[3], u)
        if (i === sections.length - 1) {
          const ix = mouth.findIndex(([n]) => n >= k && n > 0)
          const [l, x, z] = mouth[ix - 1],
            [r, xx, zz] = mouth[ix]
          bx = mix(x, xx, (k - l) / (r - l))
          bz = mix(z, zz, (k - l) / (r - l))
        }
        const x = mix(mix(a[0], a[2], u), bx, t)
        const z = mix(mix(a[1], a[3], u), bz, t)
        const edge = Math.min(k, 16 - k, i === 1 ? j : 16)
        const wear = Math.abs(k - 8 - 0.65 * Math.sin(1.2 * (i + t)))
        const tint = edge < 1 ? 0xa58c70 : wear < 1.8 ? 0xceb99d : rand() < 0.5 ? 0xc4ac91 : 0xbfa890
        const shade = 0.85 + rand() * 0.15 - (x < -1451 && (k <= 4 || i === 1) ? 0.14 : 0)
        row.push(shell.vertex([x, streets.surface(x, z) + 0.011, z], tint, 0, 0, shade))
        if (k && previous.length) {
          shell.triangle(previous[k - 1], previous[k], row[k])
          shell.triangle(previous[k - 1], row[k], row[k - 1])
        }
      }
      previous = row
    }
  }

  // Broken fans of pale chips, ochre fines and scuffs where tyres turn.
  // Scatter in section coordinates to keep the outside of the apron clean.
  const chip = [0x998268, 0x786954, 0xe2d3b8, 0xbd9c74, 0xdac4aa]
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const width = Math.hypot(a[0] - a[2], a[1] - a[3])
    for (let n = 0; n < length * width * 0.31; n++) {
      const t = 0.04 + rand() * 0.91,
        u = 0.06 + rand() * 0.88
      const cx = mix(mix(a[0], a[2], u), mix(b[0], b[2], u), t)
      const cz = mix(mix(a[1], a[3], u), mix(b[1], b[3], u), t)
      for (let s = 0; s < 6; s++) {
        const x = cx + (rand() - 0.5) * 0.54,
          z = cz + (rand() - 0.5) * 0.54
        const angle = s ? rand() * Math.PI : -0.7 + rand() * 0.17
        const r = s ? 0.017 + rand() * 0.045 : 0.12 + rand() * 0.36
        const w = s ? r * 0.67 : 0.045 + rand() * 0.065
        const dx = Math.cos(angle),
          dz = Math.sin(angle)
        const tone = s ? chip[Math.floor(rand() * chip.length)] : rand() < 0.5 ? 0xb1997c : 0xcbb398
        function corner(l: number, d: number): V {
          const px = x + dx * l - dz * d,
            pz = z + dz * l + dx * d
          return [px, streets.surface(px, pz) + (s ? 0.018 : 0.015), pz]
        }
        const p = corner(-r, 0),
          q = corner(r * 0.5, w),
          h = corner(r, -0.6 * w)
        if (![p, q, h].every(([x, , z]) => inside(x, z, carPark))) continue
        if (s) fine.triangle(fine.vertex(p, tone), fine.vertex(q, tone), fine.vertex(h, tone))
        else {
          const tail = corner(-r * 0.8, -w * 0.85)
          if (inside(tail[0], tail[2], carPark)) fine.quad(p, q, h, tail, tone, 1, 1, 0, 0, 0.97, 0.88)
        }
      }
    }
  }
}

// The long pale lean-to sits at right angles to five shorter, separately
// tensioned covers. Structural detail, colours and headroom are estimates.
function shelter(
  m: Model,
  streets: Streets,
  solids: Solid[],
  x: number,
  z: number,
  xx: number,
  zz: number,
  bays: number,
  depth: number,
) {
  const length = Math.hypot(xx - x, zz - z),
    dx = (xx - x) / length,
    dz = (zz - z) / length
  const fabric = bays === 5
  const start = streets.surface(x, z),
    end = streets.surface(xx, zz)
  const top = (u: number, d: number, h = 0): V => {
    return [
      x + dx * u - dz * d,
      mix(start, end, u / length) + 2.87 + (fabric ? -0.025 : 0.068) * d + h,
      z + dz * u + dx * d,
    ]
  }
  const steel = 0x606661,
    lip = 0xa6a79c
  const half = depth / 2
  const pitch = length / bays
  // Rails follow both the rake and the slope of the site. A level beam
  // would cut through the low end of the longer run.
  function rail(l: number, r: number, a: number, b: number, h: number) {
    const corners = [
      [l, b],
      [r, b],
      [r, a],
      [l, a],
    ]
    const high = corners.map(([u, d]) => top(u, d, h))
    const low = corners.map(([u, d]) => top(u, d, h - 0.14))
    m.shell.quad(low[3], low[2], low[1], low[0], steel)
    m.shell.quad(high[0], high[1], high[2], high[3], lip)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.shell.quad(low[i], low[j], high[j], high[i], steel)
    }
  }
  for (const d of [0.29 - half, half - 0.29]) rail(0, length, d - 0.05, d + 0.05, -0.008)
  for (let i = 0; i <= bays; i++) {
    const u = i * pitch
    const support = fabric ? i !== 1 && i !== 4 : i % 2 === 0
    if (support) {
      for (const d of [0.29 - half, half - 0.29]) {
        const [px, y, pz] = top(u, d, -0.26)
        const base = streets.surface(px, pz)
        m.shell.box(px, (base + y) / 2, pz, 0.11, y - base, 0.11, steel, dx, dz)
        solids.push({ x: px, z: pz, r: 0.145 })
        m.fine.box(px, base + 0.065, pz, 0.24, 0.15, 0.24, 0x91877a, dx, dz)
        m.fine.box(px, base + 0.155, pz, 0.185, 0.032, 0.185, steel, dx, dz)
        const inward = d < 0 ? 1 : -1
        m.fine.quad(
          top(u, d, -0.86),
          top(u, d + inward * 0.63, -0.26),
          top(u, d + inward * 0.52, -0.26),
          top(u, d, -0.75),
          lip,
        )
      }
      rail(u - 0.053, u + 0.053, 0.16 - half, half - 0.16, -0.147)
    }
    if (fabric || i === 0 || i === bays) {
      rail(u - 0.033, u + 0.033, 0.02 - half, half - 0.02, 0.009)
    }
    if (i === bays) break
    const tone = fabric ? [0xd0c6af, 0xccc5b4, 0xdbd1bb, 0xc8beae, 0xd5ccb6][i] : 0xe7e4d8
    const steps = fabric ? 4 : 1
    for (let k = 0; k < steps; k++) {
      const p = u + (pitch * k) / steps,
        q = u + (pitch * (k + 1)) / steps
      const h = fabric ? Math.sin((Math.PI * k) / steps) * 0.24 : 0
      const hh = fabric ? Math.sin((Math.PI * (k + 1)) / steps) * 0.24 : 0
      m.shell.quad(top(p, half, h), top(q, half, hh), top(q, -half, hh), top(p, -half, h), tone)
      for (const d of [-half, half]) {
        m.shell.quad(
          top(p, d, h - 0.115),
          top(q, d, hh - 0.115),
          top(q, d, hh),
          top(p, d, h),
          fabric ? 0xb4ad9e : lip,
          1,
          1,
          0,
          0,
          0.74,
        )
      }
    }
    // Raised standing seams on the sheet roof.
    if (!fabric)
      for (let j = 0; j < 4; j++) {
        const l = u + (j * pitch) / 4
        m.fine.quad(top(l, -half), top(l, -half, 0.035), top(l, half, 0.035), top(l, half), lip)
      }
  }
}

// Meet the existing divider and the corner of the adjoining villa. The
// unmarked ends of the two parking rows are open to the turning aisle.
function boundary(
  m: Model,
  streets: Streets,
  solids: Solid[],
  x: number,
  z: number,
  xx: number,
  zz: number,
  height: number,
) {
  const len = Math.hypot(xx - x, zz - z),
    dx = (xx - x) / len,
    dz = (zz - z) / len
  const n = Math.ceil(len / 3.8)
  const steps = Math.ceil(len / 0.58)
  for (let k = 0; k <= steps; k++) {
    solids.push({ x: mix(x, xx, k / steps), z: mix(z, zz, k / steps), r: 0.15 })
  }
  function edge(i: number, d: number, h: number): V {
    const a = mix(x, xx, i / n),
      b = mix(z, zz, i / n)
    return [a - dz * d, streets.surface(a, b) + h, b + dx * d]
  }
  for (let i = 0; i <= n; i++) {
    const [px, y, pz] = edge(i, 0, 0)
    m.shell.box(px, y + height / 2, pz, 0.28, height + 0.14, 0.3, 0xc8bba5, dx, dz)
    m.fine.box(px, y + height + 0.09, pz, 0.36, 0.072, 0.36, 0xd9cfbb, dx, dz)
    if (i === n) break
    for (const d of [-0.103, 0.103]) {
      const a = d > 0 ? i : i + 1,
        b = d > 0 ? i + 1 : i
      m.shell.quad(
        edge(a, d, -0.08),
        edge(b, d, -0.08),
        edge(b, d, height),
        edge(a, d, height),
        i % 3 === 1 ? 0xc2b098 : 0xc9baa5,
        1,
        1,
        0,
        0,
        0.56,
        0.94,
      )
      m.fine.quad(
        edge(a, d * 1.18, height - 0.083),
        edge(b, d * 1.18, height - 0.083),
        edge(b, d * 1.18, height),
        edge(a, d * 1.18, height),
        0xa19483,
      )
      m.fine.quad(
        edge(a, d * 1.05, 0),
        edge(b, d * 1.05, 0),
        edge(b, d * 1.05, 0.17),
        edge(a, d * 1.05, 0.17),
        0x8f8271,
      )
    }
    m.shell.quad(
      edge(i, 0.122, height),
      edge(i + 1, 0.122, height),
      edge(i + 1, -0.122, height),
      edge(i, -0.122, height),
      0xdfd3bf,
    )
  }
}

export function aparcamiento(m: Model, streets: Streets, solids: Solid[]) {
  gravel(m, streets)
  shelter(m, streets, solids, -1466.6, 1713.4, -1449.2, 1702.5, 8, 5.3)
  shelter(m, streets, solids, -1467.4, 1720.1, -1459.4, 1730.6, 5, 5.1)
  boundary(m, streets, solids, -1423.89, 1705, -1463.09, 1737.44, 1.65)
  boundary(m, streets, solids, -1456.17, 1698.75, -1477.15, 1711.85, 1.12)
}
