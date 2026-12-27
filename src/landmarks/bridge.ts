import * as THREE from 'three'
import { Batch, finish, lampGlass, type Vertex } from './geometry.ts'
import { decking } from './decking.ts'
import { eastFork, join, routes, split, westFork, type Height, type Point } from './sites.ts'

const steel = 0xbecad0,
  flange = 0xe0e5e6,
  web = 0x98abb3,
  shade = 0x536069
const rail = 0x465563,
  post = 0x3e4a59,
  handrail = 0x627487,
  legs = 0x48515d
const sides = [-1, 1] as const
const mix = THREE.MathUtils.lerp
const ease = THREE.MathUtils.smoothstep

// A deck section is described by its centre, lateral unit vector and half-width.
interface Section {
  x: number
  y: number
  z: number
  nx: number
  nz: number
  w: number
  left: number
  right: number
  bank?: number
}

function section([x, z]: Point, y: number, width: number, heading: number): Section {
  return { x, y, z, nx: -Math.sin(heading), nz: Math.cos(heading), w: width / 2, left: 1, right: 1 }
}

function at(p: Section, side: number, dh: number, along = 0): Vertex {
  return [p.x + p.nx * side + p.nz * along, p.y + dh + side * (p.bank ?? 0), p.z + p.nz * side - p.nx * along]
}

// Both branches inherit their parent's section exactly, including the common
// inner rail post. Splay only the outside rails until the paths separate.
function half(p: Section, sign: -1 | 1): Section {
  const w = p.w / 2
  return {
    ...p,
    x: p.x + sign * w * p.nx,
    z: p.z + sign * w * p.nz,
    w,
    left: sign < 0 ? 1 : 0,
    right: sign > 0 ? 1 : 0,
  }
}

function centreline(
  start: Section,
  path: readonly Point[],
  end: Section,
  width: number,
  rise: (t: number) => number,
  spacing = 1.48,
  segments?: number,
) {
  const knots = [
    new THREE.Vector3(start.x, 0, start.z),
    ...path.slice(1, -1).map(([x, z]) => new THREE.Vector3(x, 0, z)),
    new THREE.Vector3(end.x, 0, end.z),
  ]
  const directions = knots.map((_, i) => {
    if (!i || i === knots.length - 1) {
      const s = i ? end : start
      return new THREE.Vector3(s.nz, 0, -s.nx)
    }
    return knots[i + 1]
      .clone()
      .sub(knots[i - 1])
      .normalize()
  })
  const curve = new THREE.CurvePath<THREE.Vector3>()
  for (let i = 1; i < knots.length; i++) {
    const a = knots[i - 1],
      b = knots[i],
      d = a.distanceTo(b) / 3
    const part = new THREE.CubicBezierCurve3(
      a,
      a.clone().addScaledVector(directions[i - 1], d),
      b.clone().addScaledVector(directions[i], -d),
      b,
    )
    part.arcLengthDivisions = 16
    curve.add(part)
  }
  const length = curve.getLength()
  const count = segments ?? Math.ceil(length / spacing)
  const points = [start]
  for (let i = 1; i < count; i++) {
    const t = i / count,
      s = t * length
    const p = curve.getPoint(t),
      dir = curve.getTangent(t)
    const taper = Math.min(length / 2, 9)
    const w =
      width / 2 +
      (start.w - width / 2) * (1 - ease(s, 0, taper)) +
      (end.w - width / 2) * (1 - ease(length - s, 0, taper))
    const left = Math.min(start.left + ease(s, 0, 5), end.left + ease(length - s, 0, 5), 1)
    const right = Math.min(start.right + ease(s, 0, 5), end.right + ease(length - s, 0, 5), 1)
    points.push({ x: p.x, z: p.z, y: mix(start.y, end.y, t) + rise(t), nx: -dir.z, nz: dir.x, w, left, right })
  }
  points.push(end)
  return points
}

function panel(m: Batch, a: Section, b: Section, u: number, nextU: number) {
  m.quad(0xd8b797, at(a, -a.w, 0), at(a, a.w, 0), at(b, b.w, 0), at(b, -b.w, 0), [
    [u, 0.02],
    [u, 0.88],
    [nextU, 0.88],
    [nextU, 0.02],
  ])
}

function diaphragm(m: Batch, p: Section) {
  m.quad(
    web,
    at(p, -p.w + 0.08, -0.086),
    at(p, p.w - 0.08, -0.086),
    at(p, p.w - 0.36, -0.861),
    at(p, -p.w + 0.36, -0.861),
  )
}

// The surrounding pavement sits 135 mm above the terrain. Close off the
// approach across its full width, including the low edge on a crossfall.
function threshold(m: Batch, height: Height, point: Point, width: number, angle: number) {
  const p = section(point, height(...point), width, angle)
  const [lx, , lz] = at(p, -p.w, 0),
    [rx, , rz] = at(p, p.w, 0)
  const left = height(lx, lz),
    right = height(rx, rz)
  p.y = Math.max(p.y, (left + right) / 2) + 0.154
  p.bank = (right - left) / width
  m.quad(0x906d50, at(p, -p.w, 0), at(p, p.w, 0), at(p, p.w, -0.35), at(p, -p.w, -0.35))
  return p
}

// Two stepped longitudinal plate girders, an inset soffit, transverse ribs
// and diagonal bracing are visible through the roundabout from the car.
function girders(m: Batch, a: Section, b: Section, i: number) {
  const aw = a.w - 0.48,
    bw = b.w - 0.48
  m.quad(shade, at(a, -aw, -0.3), at(b, -bw, -0.3), at(b, bw, -0.3), at(a, aw, -0.3))
  for (const side of sides) {
    const strip = (color: number, u: number, h: number, v: number, k: number) =>
      m.quad(
        color,
        at(a, side * (a.w - u), h),
        at(b, side * (b.w - u), h),
        at(b, side * (b.w - v), k),
        at(a, side * (a.w - v), k),
      )
    strip(0x846149, 0, 0, 0, -0.085)
    strip(0x4c413b, 0, -0.085, 0.08, -0.11)
    strip(steel, 0.08, -0.11, 0.08, -0.36)
    strip(web, 0.08, -0.36, 0.36, -0.4)
    strip(steel, 0.36, -0.4, 0.36, -0.83)
    strip(flange, 0.36, -0.83, 0.36, -0.865)
    strip(web, 0.36, -0.865, 0.48, -0.865)
    strip(web, 0.48, -0.865, 0.48, -0.3)
    strip(0x88674f, 0, 0.035, 0.084, 0.035)
    strip(0x6f513f, 0.084, 0.035, 0.084, 0)
  }
  const diag = i % 2 ? 1 : -1
  m.tube(web, at(a, aw * diag, -0.74), at(b, -bw * diag, -0.74), 0.048, 4)
  m.tube(web, at(a, -aw, -0.74), at(a, aw, -0.74), 0.06, 4)
}

function banister(m: Batch, a: Section, b: Section, side: -1 | 1, lamp: boolean) {
  const pa = (h: number, d: number) => at(a, side * (a.w + (side === -1 ? a.left : a.right) * h * 0.17 + d), h)
  const pb = (h: number, d: number) => at(b, side * (b.w + (side === -1 ? b.left : b.right) * h * 0.17 + d), h)
  // The horizontal bars are folded strips. The two faces keep the thin bars
  // visible from above and below, without dozens of cylinders between posts.
  for (const h of [0.16, 0.31, 0.46, 0.61, 0.76, 0.92]) {
    const r = h === 0.92 ? 0.009 : 0.015
    m.quad(rail, pa(h - r, 0), pb(h - r, 0), pb(h + r, 0), pa(h + r, 0))
    m.quad(handrail, pa(h, -r), pb(h, -r), pb(h, r), pa(h, r))
  }
  const bottom = 1.075,
    top = 1.14
  m.quad(handrail, pa(top, -0.036), pa(top, 0.036), pb(top, 0.036), pb(top, -0.036))
  const lip = lamp ? bottom + 0.026 : bottom
  m.quad(rail, pa(bottom, 0.036), pb(bottom, 0.036), pb(top, 0.036), pa(top, 0.036))
  m.quad(rail, pa(lip, -0.036), pb(lip, -0.036), pb(top, -0.036), pa(top, -0.036))
  if (lamp) m.quad(lampGlass, pa(bottom, -0.036), pb(bottom, -0.036), pb(lip, -0.036), pa(lip, -0.036))
  m.quad(lamp ? lampGlass : post, pa(bottom, -0.036), pb(bottom, -0.036), pb(bottom, 0.036), pa(bottom, 0.036))
}

function stanchion(m: Batch, p: Section, side: -1 | 1) {
  const flare = side < 0 ? p.left : p.right
  const end = side * (p.w + flare * 0.188),
    foot = side * p.w
  const edge = (u: number, y: number, s: number) => at(p, u, y, s)
  m.block(
    post,
    edge(foot - 0.046, -0.05, 0.02),
    edge(foot + 0.046, -0.05, 0.02),
    edge(end + 0.024, 1.12, 0.02),
    edge(end - 0.024, 1.12, 0.02),
    edge(foot - 0.046, -0.05, -0.02),
    edge(foot + 0.046, -0.05, -0.02),
    edge(end + 0.024, 1.12, -0.02),
    edge(end - 0.024, 1.12, -0.02),
  )
  m.tri(
    post,
    edge(foot + side * 0.044, -0.05, 0),
    edge(foot - side * 0.083, -0.35, 0),
    edge(foot - side * 0.083, -0.05, 0),
  )
}

function span(m: Batch, sections: Section[], stride = 1, skipStart = false) {
  let u = 0
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    const next = u + Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y) / 2.52
    panel(m, a, b, u, next)
    girders(m, a, b, i)
    for (const side of sides) {
      banister(m, a, b, side, Math.floor((i - 1) / stride) % 2 === 0)
      if ((i - 1) % stride === 0 && !(i === 1 && (skipStart || (a.left === 0 && side < 0)))) stanchion(m, a, side)
    }
    u = next
  }
  const end = sections.at(-1)!
  // Shared inside stanchion at a merge.
  if (end.right === 0) stanchion(m, end, 1)
}

// A cluster of four inclined tubular columns. Bearings coincide with the
// underside at an actual profile sample. Bases are individually terrain seated.
function pier(m: Batch, height: Height, p: Section) {
  const x = Math.min(0.87, p.w - 0.44)
  m.tube(web, at(p, -p.w + 0.38, -0.79), at(p, p.w - 0.38, -0.79), 0.125, 4)
  for (const side of sides) {
    m.tube(web, at(p, side * x, -0.72, -0.57), at(p, side * x, -0.72, 0.57), 0.17, 4, 0.17, true)
    for (const row of sides) {
      const a = at(p, x * (0.6 * side + 0.82 * row), 0, row * 0.67 - side * 0.71)
      const ground = height(a[0], a[2])
      a[1] = ground + 0.206
      const top = at(p, side * x, -0.74, row * 0.32)
      m.tube(0x959596, [a[0], ground - 0.39, a[2]], a, 0.295, 8, 0.295, true)
      m.tube(legs, a, top, 0.164, 9)
      m.tube(0x34404a, a, [a[0], ground + 0.257, a[2]], 0.212, 8, 0.212, true)
    }
  }
}

function stair(m: Batch, sections: Section[], landings: number[] = []) {
  const first = sections[0],
    last = sections.at(-1)!
  const rise = (last.y - first.y) / (sections.length - 1 - landings.length)
  let y = first.y
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    const next = y + (landings.includes(i) ? 0 : rise)
    a.y = y
    b.y = next
    const top = Math.max(y, next)
    panel(m, { ...a, y: top }, { ...b, y: top }, i / 8, (i + 1) / 8)
    if (y !== next) {
      const p = rise > 0 ? a : b
      const h = Math.abs(rise)
      m.quad(0x916e53, at(p, -p.w, 0), at(p, p.w, 0), at(p, p.w, h - 0.016), at(p, -p.w, h - 0.016))
      m.quad(0xc6a683, at(p, -p.w, h - 0.016), at(p, p.w, h - 0.016), at(p, p.w, h), at(p, -p.w, h))
    }
    m.quad(web, at(a, -a.w, -0.35), at(b, -b.w, -0.35), at(b, b.w, -0.35), at(a, a.w, -0.35))
    for (const s of sides) {
      m.quad(
        steel,
        at(a, s * a.w, top - a.y),
        at(b, s * b.w, top - b.y),
        at(b, s * b.w, -0.35),
        at(a, s * a.w, -0.35),
      )
      if (i % 4 === 0 || i === sections.length - 1) stanchion(m, b, s)
      if (i === 1) stanchion(m, a, s)
      banister(m, a, b, s, false)
    }
    y = next
  }
}

export function bridge(height: Height) {
  const group = new THREE.Group()
  group.name = 'Bulevar • Un mar de sensaciones'
  const material = finish(decking(), 0.76, 0.08, true)
  const anchor = (point: Point, dh: number, w: number, angle: number) =>
    section(point, height(...point) + dh, w, angle)

  const west = anchor(westFork, 5.64, 5.8, -0.75)
  const fork = anchor(split, 6.31, 5.8, -0.71)
  const link = anchor(join, 6.19, 5.8, -0.72)
  const east = anchor(eastFork, 6.37, 5.8, -0.78)
  const flat = () => 0
  function run(m: Batch, points: Section[], piers: number[], stride = 1, skipStart = false) {
    span(m, points, stride, skipStart)
    for (const t of piers) pier(m, height, points[Math.round(t * (points.length - 1))])
  }

  const w = new Batch()
  const foot = threshold(w, height, routes.westSteps[0], 2.52, -0.812)
  const landing = section(routes.westSteps[1], foot.y + 5.29, 2.52, -0.812)
  stair(w, centreline(foot, routes.westSteps.slice(0, 2), landing, 2.52, flat, 1, 31))
  run(w, centreline(landing, routes.westSteps.slice(1), half(west, 1), 2.52, flat), [0.03], 1, true)
  run(
    w,
    centreline(threshold(w, height, routes.westRamp[0], 3.04, -0.66), routes.westRamp, half(west, -1), 3.04, flat),
    [0.23, 0.47, 0.73],
  )
  run(
    w,
    centreline(west, routes.westSpan, fork, 4.32, (t) => 0.21 * Math.sin(t * Math.PI)),
    [0.08],
  )
  for (const p of [landing, west, fork]) diaphragm(w, p)
  group.add(w.mesh('Pasarela • poniente', material))

  const centre = new Batch()
  // Three short, steep waves beside a gently undulating alternative route.
  run(
    centre,
    centreline(
      half(fork, -1),
      routes.waves,
      half(link, -1),
      3.02,
      (t) => (0.34 - Math.cos(t * 6 * Math.PI) * 0.99) * ease(Math.min(t, 1 - t), 0, 0.13),
      0.74,
    ),
    [0.115, 0.39, 0.68, 0.935],
    2,
  )
  run(
    centre,
    centreline(
      half(fork, 1),
      routes.bypass,
      half(link, 1),
      3.04,
      (t) => -0.27 * Math.sin(Math.PI * t) + 0.19 * Math.sin(4 * Math.PI * t),
    ),
    [0.19, 0.5, 0.79],
  )
  group.add(centre.mesh('Pasarela • olas', material))

  const e = new Batch()
  run(
    e,
    centreline(link, routes.eastSpan, east, 4.15, (t) => 0.19 * Math.sin(t * Math.PI)),
    [0.39],
  )
  const eastEnd = threshold(e, height, routes.eastRamp[5], 3.04, -0.62)
  run(
    e,
    centreline(half(east, -1), routes.eastRamp, eastEnd, 3.04, (t) => 0.2 * Math.sin(Math.PI * t)),
    [0.19, 0.44, 0.68, 0.83],
  )
  for (const side of sides) stanchion(e, eastEnd, side)
  const base = threshold(e, height, routes.eastSteps[9], 2.16, -0.64)
  const head = section([-1.8, -266.24], base.y + 3.15, 2.16, -0.3)
  run(e, centreline(half(east, 1), routes.eastSteps.slice(0, 5), head, 2.8, flat), [0.24, 0.59, 1])
  const stairs = centreline(
    head,
    [[head.x, head.z], [0.7, -267.18], [1.64, -268.36], [2.82, -269.93], ...routes.eastSteps.slice(6)],
    base,
    2.16,
    flat,
    1,
    32,
  )
  stair(e, stairs, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 24, 25, 26, 27])
  for (const p of [link, east, head]) diaphragm(e, p)
  const turn = stairs[14]
  for (const s of sides) {
    const top = at(turn, 0.67 * s, -0.34)
    const ground = height(top[0], top[2])
    e.tube(legs, [top[0], ground - 0.37, top[2]], top, 0.128, 8)
  }
  group.add(e.mesh('Pasarela • levante', material))
  return group
}
