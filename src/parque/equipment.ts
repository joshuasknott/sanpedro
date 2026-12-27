import { bar, frame, type Frame, type Site } from '../heritage/site.ts'
import { mix, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { floor } from './rubber.ts'

const orange = 0xe7812a,
  green = 0x159561,
  red = 0xd53b39,
  gold = 0xffc746,
  steel = 0xb9bec0,
  dark = 0x31383d

function disc(batch: Batch, face: Frame, x: number, y: number, z: number, r: number, tint: number) {
  const n = r > 0.15 ? 18 : 8
  const c = batch.vertex(face(x, y, z), tint)
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n
    batch.vertex(face(x + r * Math.cos(a), y + r * Math.sin(a), z), tint)
    batch.triangle(c, c + i + 1, c + 1 + ((i + 1) % n))
  }
}

// Each chute runs along the outward axis of its own frame. Rolled sides
// flare at the platform and curl down to the rubber at the runout.
function chute(site: Site, face: Frame, deck: number, length: number) {
  const { main, fine } = site
  const [x, , z] = face(0, 0, length)
  const exit = floor(site, x, z) + 0.19
  const [u, , v] = face(0, 0, 0.15)
  site.barrier([u, v], [x, z], 0.33)
  function section(t: number, side: number) {
    const h = Math.min(1, t / 0.89)
    const y = mix(deck, exit, h * h * (3 - 2 * h))
    const w = 0.295 + 0.045 * t
    const point = (width: number, lift: number) => face(width * side, y + lift, t * length)
    const lip = 0.17 + 0.12 * (1 - t) - Math.max(0, t - 0.81) * 0.65
    return [point(w, 0), point(w + 0.035, lip), point(w + 0.073, lip), point(w + 0.073, -0.052)]
  }
  for (let i = 0; i < 14; i++) {
    const a = i / 14,
      b = (i + 1) / 14
    const left = section(a, -1),
      right = section(a, 1),
      nextL = section(b, -1),
      nextR = section(b, 1)
    main.quad(left[0], nextL[0], nextR[0], right[0], 0xbdc8cf)
    main.quad(left[3], right[3], nextR[3], nextL[3], 0x727d85)
    for (const [p, q] of [
      [left, nextL],
      [right, nextR],
    ]) {
      main.quad(p[0], q[0], q[1], p[1], 0x9ba7b3)
      main.quad(p[1], q[1], q[2], p[2], 0xebe8e2)
      main.quad(p[2], q[2], q[3], p[3], steel)
    }
    if (i === 13) main.quad(nextL[3], nextR[3], nextR[0], nextL[0], 0x85939b)
  }
  for (const s of [-1, 1]) {
    const cheek: Frame = (u, y, d) => face(s * (0.39 + d), deck + y, u)
    bar(main, cheek(0, -0.03, 0.02), cheek(0, 0.89, 0.02), 0.089, orange)
    bar(main, cheek(0, 0.14, 0), cheek(0, 0.14, -0.065), 0.073, steel)
    disc(main, cheek, 0.07, 0.42, 0.04, 0.38, red)
    disc(main, cheek, 0.21, 0.11, 0.042, 0.18, orange)
    for (const [a, b] of [
      [0.12, 0.56],
      [-0.11, 0.4],
      [0.23, 0.33],
    ])
      disc(fine, cheek, a, b, 0.045, 0.064, gold)
    const toe = face(s * 0.27, exit - 0.053, length - 0.15)
    const base = floor(site, toe[0], toe[2])
    main.cylinder(toe[0], base - 0.03, toe[2], 0.042, 0.042, toe[1] - base + 0.04, 7, steel)
  }
  bar(main, face(-0.75, deck + 0.88, 0), face(0.75, deck + 0.88, 0), 0.075, orange)
}

export function tower(site: Site) {
  const { main, fine } = site
  const deck = floor(site, -1.52, -1.3) + 1.39
  main.box(-1.52, deck - 0.066, -1.3, 2.96, 0.13, 1.5, orange, 1, 0, true)
  site.barrier([-2.34, -1.3], [-0.7, -1.3], 0.75)
  for (const z of [-2.05, -0.55]) {
    for (const x of [-3, -1.56, -0.04]) {
      const y = floor(site, x, z)
      const top = deck + (x === -1.56 || (x === -3 && z === -0.55) ? 1.96 : 1.08)
      main.cylinder(x, y - 0.035, z, 0.067, 0.067, top - y + 0.035, 9, orange, false)
      main.cylinder(x, top, z, 0.073, 0.067, 0.074, 9, dark)
      fine.cylinder(x, y, z, 0.078, 0.074, 0.095, 9, steel)
    }
  }
  // Slots are open even from the reverse side. The small butterflies
  // and fasteners share the close-up batch with the swing fittings.
  for (const [x, z] of [
    [-2.28, -0.55],
    [-2.28, -2.05],
    [-0.8, -2.05],
  ]) {
    const y = deck + 0.13
    main.box(x, y + 0.072, z, 1.37, 0.144, 0.055, green)
    main.box(x, y + 0.68, z, 1.37, 0.24, 0.055, green)
    for (let i = -2; i <= 2; i++) {
      main.box(x + i * 0.28, y + 0.352, z, 0.244, 0.418, 0.055, green)
    }
    const face = frame(x, z, 0)
    for (const s of [-1, 1]) {
      for (const u of [-0.43, 0, 0.43]) {
        for (const side of [-1, 1]) {
          disc(fine, face, u + side * 0.036, y + 0.701, s * 0.031, 0.039, gold)
          disc(fine, face, u + side * 0.026, y + 0.652, s * 0.031, 0.026, gold)
        }
      }
      for (const h of [0.073, 0.729]) disc(fine, face, s * 0.617, y + h, 0.031, 0.031, steel)
    }
  }
  const roof = deck + 2.04
  main.quad(
    [-1.95, roof, -2.33],
    [-1.95, roof, -0.31],
    [-1.1, roof - 0.12, -0.31],
    [-1.1, roof - 0.12, -2.33],
    gold,
  )
  main.cylinder(-3, deck + 1.96, -0.55, 0.026, 0.026, 0.25, 6, dark)
  const flower = frame(-3, -0.55, 0.12)
  disc(main, flower, 0, roof + 0.17, 0.03, 0.2, red)
  disc(fine, flower, 0, roof + 0.17, 0.034, 0.078, gold)
  chute(site, frame(-3, -1.3, Math.PI / 2), deck, 2.47)
  chute(site, frame(-0.8, -0.55, 0), deck, 2.67)

  const step = (deck - floor(site, 1.48, -1.3)) / 8
  for (let i = 1; i < 8; i++) {
    main.box(i * 0.21 - 0.145, deck - i * step - 0.035, -1.3, 0.22, 0.07, 0.87, 0xcfcbc0, 1, 0, true)
  }
  for (const z of [-1.76, -0.84]) {
    const end = floor(site, 1.56, z)
    bar(main, [-0.04, deck, z], [1.58, end, z], 0.116, steel)
    bar(main, [-0.04, deck, z], [-0.04, deck + 0.7, z], 0.062, steel)
    bar(main, [-0.04, deck + 0.69, z], [1.58, end + 0.69, z], 0.047, steel)
    main.cylinder(1.58, end - 0.025, z, 0.034, 0.034, 0.73, 7, steel)
  }
  site.barrier([0.08, -1.3], [1.4, -1.3], 0.45)
}

export function swings(site: Site) {
  const { main, fine } = site
  const z = 0.2,
    beam = floor(site, 3.65, z) + 2.55
  bar(main, [1.83, beam, z], [5.57, beam, z], 0.112, steel)
  for (const x of [1.94, 5.46]) {
    for (const s of [-1, 1]) {
      const foot = z + s * 1.03
      const y = floor(site, x, foot)
      bar(main, [x, y - 0.02, foot], [x, beam, z], 0.112, orange)
      main.cylinder(x, y - 0.018, foot, 0.094, 0.08, 0.096, 8, steel)
      site.solid(x, foot, 0.105)
    }
    main.cylinder(x, beam - 0.07, z, 0.109, 0.097, 0.18, 9, dark)
    const side = x < 3 ? 1 : -1
    bar(fine, [x, beam - 0.44, z], [x + side * 0.37, beam, z], 0.045, steel)
    bar(fine, [x, beam - 0.44, z - 0.19], [x, beam - 0.44, z + 0.19], 0.045, steel)
  }
  for (const x of [2.87, 4.59]) {
    const adapted = x < 3
    const y = floor(site, x, z) + 0.46
    site.solid(x, z, adapted ? 0.375 : 0.265)
    for (const s of [-1, 1]) {
      const a: V = [x + s * 0.42, beam - 0.05, z]
      const b: V = [x + s * (adapted ? 0.34 : 0.26), y + (adapted ? 0.56 : 0.04), z]
      fine.box(...a, 0.078, 0.099, 0.087, dark)
      bar(main, a, b, 0.021, 0x727e89)
      if (adapted) {
        bar(main, b, [x + s * 0.32, y + 0.18, z + 0.31], 0.022, steel)
        bar(main, b, [x + s * 0.32, y + 0.47, z - 0.29], 0.022, steel)
      }
    }
    if (!adapted) {
      main.box(x, y, z, 0.59, 0.085, 0.2, dark, 1, 0, true)
      continue
    }
    // Reclined shell, head support, side bolsters and a two-strap harness.
    const blue = 0x315adc
    main.box(x, y, z, 0.71, 0.135, 0.69, blue, 1, 0, true)
    main.box(x, y + 0.08, z, 0.53, 0.052, 0.53, 0x253f9f)
    main.box(x, y + 0.66, z - 0.35, 0.64, 0.25, 0.14, blue, 1, 0, true)
    main.box(x, y + 0.65, z - 0.267, 0.34, 0.23, 0.04, orange)
    for (const s of [-1, 1]) {
      const side = x + s * 0.305
      bar(main, [side, y + 0.1, z + 0.29], [side, y + 0.18, z - 0.19], 0.122, blue)
      bar(main, [side, y + 0.18, z - 0.19], [side, y + 0.69, z - 0.37], 0.118, blue)
      const shoulder: V = [x + s * 0.134, y + 0.56, z - 0.214]
      bar(fine, shoulder, [x, y + 0.2, z + 0.11], 0.053, dark)
    }
    main.quad(
      [x - 0.3, y, z - 0.19],
      [x + 0.3, y, z - 0.19],
      [x + 0.3, y + 0.65, z - 0.33],
      [x - 0.3, y + 0.65, z - 0.33],
      blue,
    )
    fine.box(x, y + 0.2, z + 0.11, 0.109, 0.099, 0.083, orange)
    bar(fine, [x, y + 0.2, z + 0.11], [x, y + 0.08, z + 0.26], 0.05, dark)
  }
}
