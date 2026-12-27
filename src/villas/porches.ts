import { calle10Balconies, isCalle10 } from './calle10.ts'
import type { Tiles } from './material.ts'
import type { Batch } from '../world/batch.ts'
import { beam } from './facades.ts'
import { at, porchLevels } from './plan.ts'
import type { Porch, Villa } from './plan.ts'

const canopy = (v: Villa) => !v.modern && !v.complex && (porchLevels(v) === 1 || v.seed % 4 === 0)

function arch(v: Villa, p: Porch, a: number, b: number, top: number, solid: Batch, inside = false) {
  const { side: s, depth } = p
  const h = Math.min(0.71, (b - a) * 0.21, top - v.base - 2.02)
  const near = depth - 0.035,
    far = near - 0.26
  const mid = (a + b) * 0.5,
    r = (b - a) * 0.5
  const steps = 7
  let x = a,
    y = top - h - 0.085
  for (let i = 1; i <= steps; i++) {
    const t = (Math.PI * i) / steps,
      xx = mid - r * Math.cos(t),
      yy = top - h - 0.085 + h * Math.sin(t)
    // Frontal spandrel and the curved, recessed soffit above the opening.
    if (!inside)
      solid.quad(at(s, x, y, near), at(s, xx, yy, near), at(s, xx, top, near), at(s, x, top, near), v.lime)
    else
      solid.quad(
        at(s, x, y, far),
        at(s, xx, yy, far),
        at(s, xx, yy, near),
        at(s, x, y, near),
        v.stone,
        1,
        1,
        0,
        0,
        0.64,
        0.98,
      )
    x = xx
    y = yy
  }
}

function leanTo(v: Villa, p: Porch, solid: Batch, tiles: Tiles) {
  const { side: s, left, right, depth } = p
  const a = left - 0.22,
    b = right + 0.22,
    d = depth + 0.24
  const y = v.base + v.floor - 0.015,
    lip = y - d * 0.202
  const l = at(s, a, lip, d),
    r = at(s, b, lip, d)
  const u = at(s, a, y, 0),
    w = at(s, b, y, 0)
  tiles.quad(l, r, w, u, v.clay, (b - a) * 0.32, d * 0.235, 0, 0, 4.15, 4.15)
  solid.quad(at(s, a, lip - 0.128, d), at(s, b, lip - 0.128, d), r, l, v.timber)
  solid.quad(
    at(s, a, lip - 0.128, d),
    at(s, b, lip - 0.128, d),
    at(s, b, y - 0.128, 0),
    at(s, a, y - 0.128, 0),
    v.timber,
    1,
    1,
    0,
    0,
    0.81,
    0.46,
  )
  for (const t of [a, b]) {
    solid.quad(at(s, t, lip - 0.128, d), at(s, t, y - 0.128, 0), at(s, t, y, 0), at(s, t, lip, d), v.timber)
  }
  return lip - 0.06
}

function posts(v: Villa, p: Porch, top: number, solid: Batch) {
  const { side: s, left, right, depth, spans } = p
  const span = (right - left) / spans
  const size = v.arched ? 0.42 : v.modern ? 0.32 : 0.255
  const stone = v.modern && v.seed % 2
  const y = v.base + 0.035
  for (let i = 0; i <= spans; i++) {
    const u = left + i * span
    const w = stone && i === 0 ? size * 2.45 : size
    beam(
      solid,
      s,
      u,
      (y + top) / 2,
      depth - size / 2,
      w,
      top - y,
      size,
      v.arched ? v.lime : v.modern ? v.stone : v.timber,
    )
    if (v.arched && i < spans) arch(v, p, u + size / 2, u + span - size / 2, top, solid)
  }
  if (!v.arched && !v.modern) {
    beam(solid, s, (left + right) / 2, top - 0.06, depth - 0.13, right - left + 0.4, 0.18, 0.22, v.timber, true)
  }
}

export function terraces(v: Villa, solid: Batch, tiles: Tiles) {
  if (isCalle10(v.p)) return calle10Balconies(v, solid)
  if (v.shade) {
    const { side, left, right, depth, spans } = v.shade
    const y = v.top - 0.67
    for (let i = 0; i <= spans; i++) {
      const u = left + ((right - left) * i) / spans
      beam(solid, side, u, (v.base + v.floor + y) / 2, depth, 0.15, v.floor - 0.67, 0.15, v.timber)
    }
    beam(solid, side, (left + right) / 2, y, depth, right - left + 0.41, 0.18, 0.17, v.timber, true)
    const ribs = Math.ceil((right - left) / 0.61)
    for (let j = 0; j <= ribs; j++) {
      const x = left + ((right - left) * j) / ribs
      beam(solid, side, x, y + 0.145, depth / 2 + 0.095, 0.106, 0.13, depth + 0.23, v.timber, true)
    }
  }
  for (const p of v.porches) {
    const { side: s, left, right, depth } = p
    const u = (left + right) * 0.5,
      width = right - left + 0.48
    beam(solid, s, u, v.base + 0.07 - v.footing / 2, depth / 2, width, v.footing, depth + 0.28, v.stone)
    if (canopy(v)) {
      posts(v, p, leanTo(v, p, solid, tiles), solid)
      continue
    }
    const y = v.base + v.floor
    // Projecting white concrete, with a real shadow line along each floor.
    const levels = porchLevels(v)
    for (let i = 1; i <= levels; i++) {
      const high = v.base + v.floor * i
      const d = i === levels && !v.upper && i > 1 ? depth * 0.84 : depth
      beam(solid, s, u, high - 0.085, d / 2, width, 0.26, d + 0.28, v.lime, true)
      if (i < levels && !v.modern) {
        beam(solid, s, u, high + 0.345, d + 0.053, width, 0.605, 0.168, v.lime)
        for (const x of [left - 0.146, right + 0.146]) {
          beam(solid, s, x, high + 0.345, d / 2, 0.16, 0.605, d, v.lime)
        }
      }
    }
    if (!v.modern || (p.depth > 1.5 && v.seed % 4 !== 2)) posts(v, p, y - 0.214, solid)
  }
}

function rail(v: Villa, p: Porch, y: number, solid: Batch, panes: Batch) {
  const { side: s, left, right, depth } = p
  const a = left - 0.14,
    b = right + 0.14,
    d = depth + 0.047,
    u = (a + b) / 2
  const tone = v.modern ? 0x465254 : 0x534239
  const low = y + (v.modern ? 0.082 : 0.648),
    high = y + 1.06
  beam(solid, s, u, high, d, b - a + 0.06, 0.06, 0.063, tone)
  if (v.modern) {
    panes.quad(
      at(s, a, low, d),
      at(s, b, low, d),
      at(s, b, high, d),
      at(s, a, high, d),
      0x9fbdc1,
      1,
      1,
      0,
      0,
      0.6,
      1.07,
    )
  }
  const count = Math.ceil((b - a) / (v.modern ? 1.71 : 0.82))
  for (let k = 0; k <= count; k++) {
    const x = a + ((b - a) * k) / count
    solid.quad(
      at(s, x - 0.021, low - 0.05, d + 0.015),
      at(s, x + 0.021, low - 0.05, d + 0.015),
      at(s, x + 0.021, high, d + 0.015),
      at(s, x - 0.021, high, d + 0.015),
      tone,
    )
  }
  for (const x of [a, b]) {
    beam(solid, s, x, high, d / 2, 0.06, 0.06, d, tone)
    if (v.modern) {
      panes.quad(at(s, x, low, 0), at(s, x, low, d), at(s, x, high, d), at(s, x, high, 0), 0x9fbdc1)
    }
  }
}

export function joinery(v: Villa, solid: Batch, panes: Batch) {
  if (isCalle10(v.p)) return
  if (v.upper) {
    const { rim, cut } = v.upper
    for (const [i, s] of rim.entries()) {
      if (i === cut) continue
      beam(
        solid,
        s,
        s.w / 2,
        v.base + v.floor + 0.951,
        -0.085,
        s.w + 0.025,
        0.074,
        0.22,
        v.modern ? 0xeae8dd : 0xbc8363,
      )
    }
  }
  for (const p of v.porches) {
    const { side: s, left, right, spans, depth } = p
    const span = (right - left) / spans,
      u = (left + right) * 0.5
    const lip = v.base + v.floor - 0.075 - (depth + 0.24) * 0.202
    if (v.arched) {
      const top = canopy(v) ? lip : v.base + v.floor - 0.214
      const spring = top - 0.085 - Math.min(0.71, (span - 0.42) * 0.21, top - v.base - 2.02)
      for (let i = 0; i <= spans; i++) {
        const x = left + i * span
        beam(solid, s, x, v.base + 0.265, depth - 0.21, 0.52, 0.39, 0.52, v.stone)
        if (i < spans) arch(v, p, x + 0.21, x + span - 0.21, top, solid, true)
        beam(solid, s, x, spring, depth - 0.21, 0.53, 0.114, 0.53, 0xf4ebd8)
      }
    }
    if (canopy(v)) {
      // Projecting rafter tails under the tiled lean-to.
      const rafters = Math.max(4, Math.ceil((right - left) / 0.66))
      for (let i = 0; i <= rafters; i++) {
        beam(
          solid,
          s,
          left + (i * (right - left)) / rafters,
          lip - 0.081,
          depth + 0.134,
          0.079,
          0.124,
          0.371,
          v.timber,
        )
      }
      continue
    }
    for (let f = 1; f < porchLevels(v); f++) rail(v, p, v.base + v.floor * f, solid, panes)
    if (v.modern) {
      const y = v.base + v.floor - 0.245
      // Set the timber soffit back from the fascia and articulate it with
      // spaced blades, leaving the white edge readable at driving distance.
      beam(solid, s, u, y, depth / 2, right - left, 0.074, depth - 0.1, v.timber, true)
      const count = Math.min(14, Math.ceil((right - left) / 0.76))
      for (let j = 0; j <= count; j++) {
        beam(
          solid,
          s,
          left + (j * (right - left)) / count,
          y - 0.07,
          depth / 2,
          0.089,
          0.085,
          depth - 0.078,
          v.timber,
          true,
        )
      }
    }
  }
}
