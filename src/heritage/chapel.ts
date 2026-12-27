import { TAU } from '../math.ts'
import type { V } from '../world/batch.ts'
import { chapelGarden } from './chapelGarden.ts'
import { arch, bar, frame, tri } from './site.ts'
import type { Frame, Site } from './site.ts'

const white = 0xfffdf5,
  milk = 0xeeeade,
  iron = 0x383937,
  wood = 0x68412b,
  bronze = 0x775d32

function dome(site: Site, x: number, z: number, y: number, r: number) {
  const { lime, main } = site
  main.cylinder(x, y - 0.14, z, r + 0.09, r + 0.095, 0.17, 40, white)
  for (let j = 0; j < 9; j++) {
    const a = (j * Math.PI) / 20,
      b = ((j + 1) * Math.PI) / 20
    lime.cylinder(
      x,
      y + r * Math.sin(a),
      z,
      r * Math.cos(a),
      r * Math.cos(b),
      r * (Math.sin(b) - Math.sin(a)),
      40,
      white,
      false,
    )
  }
  const cap = (i: number): V => [
    x + r * Math.cos((9 * Math.PI) / 20) * Math.sin((TAU * i) / 40),
    y + r * Math.sin((9 * Math.PI) / 20),
    z + r * Math.cos((9 * Math.PI) / 20) * Math.cos((TAU * i) / 40),
  ]
  for (let i = 0; i < 40; i++) tri(main, cap(i), cap(i + 1), [x, y + r, z], white)
}

function cross(site: Site, x: number, z: number, y: number, h: number, w: number) {
  site.main.box(x, y + h / 2, z, w, h, w, iron)
  site.main.box(x, y + h * 0.68, z, h * 0.53, w, w, iron)
  for (const sign of [-1, 1]) site.fine.box(x + h * 0.245 * sign, y + h * 0.68, z, w * 0.65, w * 2.26, w, iron)
}

// Wide, sloping white buttresses set back from the round-headed end walls.
function buttress(site: Site, face: Frame, sign: number, width: number, depth: number) {
  const x = sign * 2.54,
    end = width * sign
  const p = (u: number, y: number, d: number) => face(u, y + 0.18, d)
  for (const d of [-depth / 2, depth / 2]) {
    site.lime.quad(p(x, -0.73, d), p(end, -0.73, d), p(x + sign * 0.21, 4.06, d), p(x, 4.06, d), white)
  }
  site.lime.quad(
    p(end, -0.73, -depth / 2),
    p(end, -0.73, depth / 2),
    p(x + sign * 0.21, 4.06, depth / 2),
    p(x + sign * 0.21, 4.06, -depth / 2),
    white,
  )
  const [px, , pz] = p(x + sign * 0.15, 4.06, 0)
  site.main.cylinder(px, 4.22, pz, 0.14, 0.16, 0.12, 8, white)
  site.main.cylinder(px, 4.34, pz, 0.102, 0.016, 0.36, 8, milk)
  const q = face((x + end) * 0.5, 0, 0)
  site.solid(q[0], q[2], 0.58)
}

function vault(site: Site, f: Frame, lo: number, hi: number, spring: number, r: number) {
  const n = 28
  const point = (i: number, d: number): V =>
    f(Math.cos((i * Math.PI) / n) * r, spring + Math.sin((i * Math.PI) / n) * r, d)
  for (let i = 0; i < n; i++) {
    site.lime.quad(
      point(i, lo),
      point(i, hi),
      point(i + 1, hi),
      point(i + 1, lo),
      white,
      (hi - lo) / 6,
      (Math.PI * r) / (n * 4),
      0,
      (i * Math.PI * r) / (n * 4),
    )
    for (const d of [lo, hi]) tri(site.main, point(i, d), point(i + 1, d), f(0, spring, d), white)
  }
}

function oculus(site: Site, f: Frame, h: number) {
  const p = (i: number, r: number, d: number) =>
    f(Math.cos((i * TAU) / 28) * r, h + Math.sin((i * TAU) / 28) * r, d)
  const bands = [
    [0.345, 0.027],
    [0.365, 0.157],
    [0.463, 0.157],
    [0.491, 0.084],
    [0.56, 0.084],
    [0.585, 0.008],
  ]
  for (let i = 0; i < 28; i++) {
    tri(site.main, f(0, h, 0.019), p(i, 0.345, 0.027), p(i + 1, 0.345, 0.027), 0x302722)
    for (let j = 0; j < bands.length - 1; j++) {
      const a = bands[j],
        b = bands[j + 1]
      site.main.quad(
        p(i, a[0], a[1]),
        p(i + 1, a[0], a[1]),
        p(i + 1, b[0], b[1]),
        p(i, b[0], b[1]),
        j === 0 ? 0xc7b9a6 : white,
      )
    }
    if (i % 4 === 0) bar(site.fine, f(0, h, 0.042), p(i, 0.333, 0.042), 0.016, iron)
  }
}

function grille(site: Site, f: Frame, y: number, arched = true) {
  if (arched) arch(site.main, f, 0.79, y, y + 0.95, 0.105, white, 0x645344, 0.12)
  else site.main.quad(f(-0.53, y, 0), f(0.53, y, 0), f(0.53, y + 0.99, 0), f(-0.53, y + 0.99, 0), wood)
  for (let i = -2; i <= 2; i++) {
    const x = i * (arched ? 0.17 : 0.24)
    const top = arched ? y + 0.95 + Math.sqrt(0.4 ** 2 - x * x) : y + 1.04
    bar(site.fine, f(x, y - 0.04, 0.15), f(x, top, 0.15), 0.027, iron)
  }
  for (let i = 0; i <= 3; i++) {
    const w = arched ? 0.42 : 0.56
    bar(site.fine, f(-w, y + i * 0.32, 0.15), f(w, y + i * 0.32, 0.15), 0.024, iron)
  }
  bar(site.main, f(-0.57, y - 0.072, 0.03), f(0.57, y - 0.072, 0.03), 0.18, milk)
}

function belfry(site: Site) {
  const x = 3.68,
    z = -3.81,
    y = site.ground(x, z)
  const { main, stone, fine } = site
  for (let i = 0; i < 44; i++) {
    const p = (k: number, h: number, r: number): V => [
      x + Math.cos((k * TAU) / 44) * r,
      y + h,
      z + Math.sin((k * TAU) / 44) * r,
    ]
    stone.quad(
      p(i, -0.35, 1.64),
      p(i + 1, -0.35, 1.64),
      p(i + 1, 8.28, 1.56),
      p(i, 8.28, 1.56),
      0xae986f,
      3 / 44,
      2.62,
      (i * 3) / 44,
      0,
      0.64,
      1,
    )
    if (i % 11 === 0) {
      stone.quad(
        p(i - 3, 8.68, 1.4),
        p(i + 3, 8.68, 1.4),
        p(i + 3, 10.33, 1.41),
        p(i - 3, 10.33, 1.41),
        0xab9068,
        0.35,
        0.46,
        i / 11,
        0,
        0.64,
        0.87,
      )
    }
  }
  main.cylinder(x, y + 7.85, z, 1.61, 1.98, 0.36, 40, milk, false)
  main.cylinder(x, y + 8.2, z, 2, 2, 0.56, 40, white)
  main.cylinder(x, y + 8.74, z, 1.27, 1.27, 1.64, 24, 0x44392e)
  main.cylinder(x, y + 10.27, z, 1.65, 1.73, 0.21, 36, milk)
  for (let i = 0; i < 32; i++) {
    const a = (TAU * i) / 32,
      b = (TAU * (i + 1)) / 32
    const pos = (v: number, h: number): V => [x + 1.67 * Math.cos(v), y + h, z + 1.67 * Math.sin(v)]
    bar(fine, pos(a, 10.48), pos(a, 11.06), 0.029, iron)
    bar(fine, pos(a, 11.06), pos(b, 11.06), 0.042, iron)
    if (i % 8 === 0) {
      main.cylinder(x + 1.26 * Math.cos(a), y + 10.45, z + 1.26 * Math.sin(a), 0.15, 0.141, 1.87, 12, white)
    }
  }
  // The bell hangs free, below the smaller white calotte.
  main.cylinder(x, y + 10.92, z, 0.58, 0.41, 0.22, 18, bronze)
  main.cylinder(x, y + 11.14, z, 0.41, 0.32, 0.68, 18, 0x66502f)
  main.cylinder(x, y + 11.81, z, 0.33, 0.12, 0.15, 18, bronze)
  main.box(x, y + 12.04, z, 2.66, 0.21, 0.24, wood, 1, 0, true)
  main.cylinder(x, y + 10.73, z, 0.09, 0.09, 0.34, 9, iron)
  dome(site, x, z, y + 12.31, 1.57)
  main.cylinder(x, y + 13.82, z, 0.23, 0.12, 0.25, 12, white)
  cross(site, x, z, y + 13.99, 1.92, 0.047)
  site.solid(x, z, 1.63)
}

// Local origin is the centre of the NW entrance, Z runs down the nave.
export function chapel(site: Site) {
  const { main, lime, fine } = site
  const axis = frame(0, 0, 0),
    across = frame(0, 14.1, Math.PI / 2)
  // The road mesh clips the SW transept. Pull in the two ends equally and
  // offset the nave 1.48 m NE, keeping the mapped position of the belfry.
  lime.box(0, 1.87, 10.04, 5.26, 4.74, 20.08, white)
  lime.box(0, 1.86, 14.1, 13.8, 4.74, 5.24, white)
  main.box(0, 4.09, 10.04, 5.48, 0.22, 19.96, milk, 1, 0, true)
  main.box(0, 4.11, 14.1, 13.78, 0.23, 5.41, milk, 1, 0, true)
  vault(site, axis, 0, 20.08, 4.23, 2.63)
  vault(site, across, -6.9, 6.9, 4.22, 2.62)
  lime.cylinder(0, 4.04, 14.1, 2.78, 2.79, 2.69, 40, white)
  dome(site, 0, 14.1, 6.72, 2.79)
  main.cylinder(0, 9.43, 14.1, 0.52, 0.45, 0.9, 8, 0xc7a466)
  for (const t of [-1, 1])
    for (const s of [-1, 1]) main.box(t * 0.31, 9.89, 14.1 + s * 0.31, 0.11, 0.94, 0.11, white)
  main.cylinder(0, 10.32, 14.1, 0.63, 0.045, 0.32, 8, white)
  cross(site, 0, 14.1, 10.58, 0.59, 0.07)

  for (const side of [-1, 1]) {
    for (const v of [0.39, 4.48, 8.4, 19.59]) buttress(site, frame(0, v, 0), side, v > 19 ? 4.22 : 4.54, 0.83)
    // The arms have wider terminal buttresses and small barred lights.
    const arm = frame(side * 6.9, 14.1, (-side * Math.PI) / 2)
    for (const dir of [-1, 1]) buttress(site, frame(side * 6.18, 14.1, (-side * Math.PI) / 2), dir, 4.52, 1.42)
    oculus(site, arm, 5.67)
    grille(site, frame(side * 6.91, 14.1, (-side * Math.PI) / 2), 2.27)
    for (const v of [2.47, 6.47, 10.14]) grille(site, frame(side * 2.65, v, (-side * Math.PI) / 2), 2.28)
  }
  grille(site, frame(0, 20.1, 0), 2.22, false)
  oculus(site, frame(0, 20.08, 0), 5.68)
  const front = frame(0, 0, Math.PI)
  oculus(site, front, 5.68)
  // Recessed two-leaf door with heavy edge rails and small metal studs.
  main.box(0, 1.75, -0.032, 2.43, 3.26, 0.09, 0x392b24)
  for (const side of [-1, 1]) {
    main.box(side * 1.28, 1.77, -0.098, 0.21, 3.32, 0.27, milk)
    main.box(side * 0.58, 1.75, -0.102, 1.132, 3.12, 0.09, wood)
    for (let i = 0; i < 5; i++) {
      const x = side * (0.11 + i * 0.226)
      fine.box(x, 1.75, -0.154, 0.209, 3.02, 0.022, i % 2 ? 0x72412b : 0x623826)
      for (const h of [0.65, 2.79]) fine.box(x, h, -0.184, 0.047, 0.048, 0.038, bronze)
    }
    for (const h of [0.65, 2.79]) fine.box(side * 0.77, h, -0.171, 0.76, 0.077, 0.027, iron)
    fine.box(side * 0.13, 1.43, -0.197, 0.055, 0.29, 0.075, bronze)
  }
  main.box(0, 3.46, -0.112, 2.91, 0.2, 0.35, milk, 1, 0, true)
  main.box(0, 0.023, -0.38, 2.87, 0.35, 1.04, 0xcfc0a7)
  main.box(0, -0.045, -1.02, 3.1, 0.22, 0.39, 0xd8cbb8)
  cross(site, 0, -0.095, 3.91, 0.87, 0.061)
  site.barrier([0, 2.5], [0, 17.5], 2.6)
  site.barrier([-4.34, 14.1], [4.34, 14.1], 2.53)
  belfry(site)
  chapelGarden(site)
}
