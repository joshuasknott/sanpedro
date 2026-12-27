import { clamp, mix, TAU } from '../math.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { models } from './vehicles.ts'

const black = 0x14191f,
  rubber = 0x202329,
  steel = 0xb8c4cd,
  white = 0xffffff
const sides = [-1, 1]

// Indexed ribbons share normals across each pressed panel. Separate ribbons
// keep sharp folds, shut lines and the cut edges of the wheel arches crisp.
function loft(b: Batch, rows: V[][], colors: number | number[], uv?: (r: number, i: number) => [number, number]) {
  let prev: number[] = []
  for (let r = 0; r < rows.length; r++) {
    const ids = rows[r].map((v, i) => {
      const point = uv?.(r, i)
      return b.vertex(v, typeof colors === 'number' ? colors : colors[i], point?.[0], point?.[1])
    })
    if (prev.length)
      for (let i = 1; i < ids.length; i++) {
        b.triangle(prev[i - 1], prev[i], ids[i])
        b.triangle(prev[i - 1], ids[i], ids[i - 1])
      }
    prev = ids
  }
}

function fan(b: Batch, center: V, ring: V[], color: number) {
  const c = b.vertex(center, color),
    ids = ring.map((v) => b.vertex(v, color))
  for (let i = 0; i < ids.length; i++) b.triangle(c, ids[i], ids[(i + 1) % ids.length])
}

function circle(count: number, point: (cos: number, sin: number) => V) {
  return Array.from({ length: count }, (_, i) => point(Math.cos((TAU * i) / count), Math.sin((TAU * i) / count)))
}

function panel(b: Batch, x: number, y: number, z: number, w: number, h: number, color: number) {
  const n = w > 0.45 ? 4 : 1
  for (let i = 0; i < n; i++) {
    const a = x + (i / n - 0.5) * w,
      d = a + w / n
    b.quad([a, y - h / 2, z], [d, y - h / 2, z], [d, y + h / 2, z], [a, y + h / 2, z], color)
  }
}

// Tiny five-row lettering, baked into the shared geometry. No canvas or
// texture requests per vehicle. The plate combinations are fictional.
const letters: Record<string, number> = {
  '0': 0x7b6f,
  '1': 0x2c97,
  '2': 0x73e7,
  '3': 0x73cf,
  '4': 0x5bc9,
  '5': 0x79cf,
  '6': 0x79ef,
  '7': 0x7292,
  '8': 0x7bef,
  '9': 0x7bcf,
  B: 0x6bae,
  D: 0x6b6e,
  H: 0x5bed,
  S: 0x79cf,
  L: 0x4927,
  P: 0x7be4,
  R: 0x7bad,
  T: 0x7492,
  A: 0x2bed,
  X: 0x5aad,
  I: 0x7497,
  M: 0x5fed,
}
function lettering(b: Batch, text: string, y: number, z: number, scale: number) {
  const sign = Math.sign(z)
  for (let i = 0; i < text.length; i++) {
    const code = letters[text[i]]
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++) {
        if (!(code & (1 << (14 - r * 3 - c)))) continue
        // Merge contiguous pixels so the lamp details fit the same mesh budget.
        const start = c
        while (c < 2 && code & (1 << (13 - r * 3 - c))) c++
        const x = (i - (text.length - 1) / 2) * 4 + (start + c) / 2 - 1
        panel(b, sign * x * scale, y + (2 - r) * scale * 1.23, z, scale * (c - start + 1), scale * 1.23, black)
      }
  }
}

export function coachwork(kind: number, near: boolean) {
  const { w, l, h, tyre, axle, hood, tail } = models[kind]
  const paint = new Batch(),
    trim = new Batch(),
    glass = near ? new Batch() : trim
  const saloon = kind === 1,
    suv = kind === 2
  const floor = suv ? 0.201 : 0.158,
    arch = tyre + (suv ? 0.062 : 0.041)
  const deck = (z: number) => mix(hood, tail - 0.01, (z + l) / (2 * l)) - 0.059 * clamp(1 - (z + l) / 0.46) ** 2
  const width = (z: number) => w * (1 - 0.216 * clamp(1 - (l - Math.abs(z)) / 0.31) ** 2)

  // Bonnet, flared wings, waistline and sills form a continuous envelope
  // around four real openings. Recess the lining behind the visible tyres.
  const stations: [number, number][] = [
    [-l, floor],
    [-l + 0.145, floor],
  ]
  for (const a of [-axle, axle]) {
    const cut: [number, number][] = [[a - arch - 0.029, floor]]
    const n = near ? 10 : 4
    for (let i = 0; i <= n; i++) {
      const angle = Math.PI * (i / n - 0.5)
      cut.push([a + Math.sin(angle) * arch, tyre + Math.cos(angle) * arch])
    }
    cut.push([a + arch + 0.029, floor])
    stations.push(...cut)
    if (near)
      for (const sign of sides) {
        const lip = suv ? 0.037 : 0.013
        const rows = cut.map(([z, y], i) => {
          const t = Math.PI * (clamp((i - 1) / n) - 0.5)
          return [
            [sign * (w - 0.18), y, z],
            [sign * (w + 0.003), y, z],
            [sign * (w + 0.005), y + Math.cos(t) * lip, z + Math.sin(t) * lip],
          ] as V[]
        })
        loft(trim, rows, [0x090b10, rubber, suv ? 0x383d42 : 0x50565a])
        fan(
          trim,
          [sign * (w - 0.18), tyre, a],
          rows.map((row) => row[0]),
          0x0e1115,
        )
      }
  }
  stations.push([l - 0.145, floor], [l, floor])
  const shoulder = 0.79 / 0.949
  const rows = stations.map(([z, low]) => {
    const y = deck(z),
      x = width(z)
    const side: V[] = near
      ? [
          [x * (low > floor ? 1 : 0.941), low, z],
          [x * 0.971, mix(low, y, 0.26), z],
          [x * 0.989, mix(low, y, 0.61), z],
          [x * 0.996, y - 0.102, z],
          [x, y - 0.076, z],
          [x * 0.987, y - 0.044, z],
          [x * 0.949, y, z],
          [x * 0.79, y + 0.042, z],
          [x * 0.949 * 0.47, y + 0.06 - (0.018 * 0.47) / shoulder, z],
        ]
      : [
          [x * 0.97, low, z],
          [x, y - 0.07, z],
          [x * 0.949, y, z],
        ]
    const row: V[] = side
      .slice()
      .reverse()
      .map(([xx, yy, zz]) => [-xx, yy, zz])
    return [...side, [0, y + 0.06, z] as V, ...row]
  })
  // Warm road film below the doors, fading into the clean shoulder.
  const tones = near
    ? [0xb8b2a9, 0xeeeae5, white, 0xf6f6f6, 0xe3e3e3, white, 0xfafafa, white, white]
    : [0xc9c4bc, white, white]
  loft(paint, rows, [...tones, white, ...tones.reverse()])
  for (const sign of sides) {
    const row = sign < 0 ? rows[0] : rows[rows.length - 1]
    const edge = near ? 6 : 2
    const fractions = near ? [-1, -shoulder, -0.47, 0, 0.47, shoulder, 1] : [-1, 0, 1]
    loft(
      paint,
      row.slice(0, edge + 1).map(([x, y, z], i) =>
        fractions.map((t) => {
          const k = Math.abs(t)
          const crown = k === 1 ? 0 : 0.06 - (k * 0.018) / shoulder
          return [x * t, y + (i === edge ? crown : 0), z] as V
        }),
      ),
      white,
    )
  }
  trim.box(0, floor + 0.025, 0, 2 * w - 0.27, 0.09, 2 * l - 0.26, black, 1, 0, true)

  // Each body has its own windscreen rake, eaves, D-pillar and boot line.
  const nose = -l * (suv ? 0.512 : 0.54),
    rear = l - (saloon ? 0.605 : 0.211)
  const aPillar = suv ? -0.574 : saloon ? -0.38 : -0.434
  const cPillar = suv ? 1.527 : saloon ? 0.695 : 1.357
  const pillar = saloon ? 0.487 : 0.496
  function flank(t: number, s: number, sign: number, out = 0): V {
    const low = mix(nose, rear, t),
      high = mix(aPillar, cPillar, t)
    const x = w * (0.948 - s * (suv ? 0.081 : 0.112) - 0.067 * s * s)
    const y = mix(deck(low), h - 0.083 - 0.037 * (t * 2 - 1) ** 2, s)
    return [sign * (x + out), y, mix(low, high, s)]
  }
  function pane(t: number, s: number, u: number, out = 0): V {
    const [x, y, z] = flank(t, s, 1)
    return [x * u, y + (1 - u * u) * (0.062 + s * 0.021), z + (2 * t - 1) * out]
  }
  const cross = near ? [-1, -0.91, -0.69, 0, 0.69, 0.91, 1] : [-1, 0, 1]
  const length = near ? [0, 0.12, 0.52, 0.85, 1] : [0, 0.53, 1]
  loft(
    paint,
    length.map((t) => cross.map((u) => pane(t, 1, u))),
    white,
  )
  for (const t of [0, 1]) {
    const sign = t * 2 - 1
    const wind = (s: number, u: number) => pane(t, s, u)
    const shade = t === 0 ? 0x597987 : suv ? 0x2c3c47 : 0x354957
    loft(
      glass,
      cross.map((u) => [wind(0, u), wind(1, u)]),
      [0x182632, shade],
      (r, i) => [(cross[r] + 1) * 0.5, 0.008 + i * 0.484],
    )
    if (near) {
      for (const end of sides) {
        loft(
          paint,
          [0, 0.5, 1].map((s) => [pane(t, s, end, 0.005), pane(t, s, end * 0.928, 0.005)]),
          white,
        )
        loft(
          trim,
          [0, 1].map((s) => [pane(t, s, end * 0.928, 0.006), pane(t, s, end * 0.906, 0.006)]),
          black,
        )
      }
      for (const s of [0, 1]) {
        loft(
          trim,
          cross.map((u) => [pane(t, s, u, 0.007), pane(t, s === 0 ? 0.066 : 0.966, u, 0.007)]),
          black,
        )
      }
      if (t === 0 || !saloon) {
        for (const end of t === 0 ? sides : [1]) {
          const u = t === 0 ? end * 0.45 : 0
          const p = pane(t, 0.103, u, 0.016)
          trim.box(p[0], p[1], p[2], t === 0 ? 0.53 : 0.47, 0.017, 0.02, black, 0.998, sign * 0.057)
        }
      }
    }
  }
  for (const sign of sides) {
    const side = (t: number, s: number, out = 0) => flank(t, s, sign, out)
    const end = saloon ? 0.946 : suv ? 0.925 : 0.883
    loft(
      paint,
      length.map((t) => [side(t, 0), side(t, 0.51), side(t, 1)]),
      white,
    )
    for (const [lo, hi] of [
      [0.039, pillar - 0.023],
      [pillar + 0.023, end],
    ]) {
      const endLift = hi > 0.7 ? 0.108 : 0.025
      const glassPanel = (u: number, s: number, out: number) =>
        side(mix(lo, hi, u), mix(mix(0.022, endLift, u), 0.926, s), out)
      const columns = near ? [0, 0.48, 1] : [0, 1]
      loft(
        glass,
        columns.map((u) => [glassPanel(u, 0, 0.007), glassPanel(u, 0.51, 0.007), glassPanel(u, 1, 0.007)]),
        suv && lo > pillar ? [0x101a22, 0x182631, 0x31434d] : [0x18222a, 0x293944, 0x506672],
        (r, i) => [columns[r], 0.508 + i * 0.242],
      )
      if (near) {
        for (const s of [0, 1]) {
          loft(
            trim,
            columns.map((u) => [glassPanel(u, s, 0.011), glassPanel(u, s === 0 ? 0.037 : 0.953, 0.011)]),
            s ? black : steel,
          )
        }
      }
    }
    loft(
      trim,
      [0, 0.52, 1].map((s) => [side(pillar - 0.025, s, 0.011), side(pillar + 0.025, s, 0.011)]),
      black,
    )
    if (!near) {
      const mx = sign * (w + 0.064),
        my = deck(nose) + 0.139,
        mz = nose + 0.265
      const rim = circle(5, (c, s) => [mx + 0.139 * c, my + 0.073 * s, mz])
      fan(trim, [mx, my, mz + 0.052], rim, 0x334451)
      fan(paint, [mx, my, mz - 0.086], rim, white)
      continue
    }
    // Shut lines end at the sill or wheel opening. Wing mirrors have a dark
    // cantilever, enamel shell, turn repeater and inset reflective face.
    for (const [t, pull] of [
      [0.034, false],
      [pillar, true],
      [end, true],
    ] as const) {
      const z = mix(nose, rear, t)
      const atArch = Math.abs(Math.abs(z) - axle) < arch
      const bottom = atArch ? tyre + Math.sqrt(arch ** 2 - (Math.abs(z) - axle) ** 2) : floor + 0.054
      const x = sign * (w + 0.001),
        y = deck(z) - 0.058
      const low = z - (atArch ? 0 : 0.045)
      const seam = (s: number, ratio: number): V[] => {
        const px = atArch ? x : sign * (w * ratio + 0.004)
        const py = mix(bottom, y, s),
          pz = mix(low, z, s)
        return [
          [px, py, pz],
          [px, py, pz + 0.009],
        ]
      }
      loft(trim, [seam(0, 0.966), seam(0.3, 0.982), seam(0.68, 0.995), seam(1, 1)], 0x393c40)
      if (pull) {
        trim.box(x, y - 0.065, z - 0.154, 0.017, 0.047, 0.185, 0x44494e)
        paint.box(x + sign * 0.016, y - 0.061, z - 0.154, 0.035, 0.029, 0.171, white)
      }
    }
    const mx = sign * (w + 0.087),
      my = deck(nose) + 0.142,
      mz = nose + 0.255
    trim.box(sign * w, my - 0.057, mz, 0.199, 0.038, 0.061, black, 0.97, sign * 0.24)
    const cap = (z: number, r: number) => circle(8, (c, s) => [mx + 0.117 * r * c, my + 0.066 * r * s, mz + z])
    const rings = [cap(-0.093, 0.16), cap(-0.067, 0.78), cap(0.011, 1), cap(0.04, 0.94)]
    loft(
      paint,
      rings.map((r) => [...r, r[0]]),
      white,
    )
    fan(trim, [mx, my, mz + 0.041], cap(0.04, 0.94), black)
    fan(glass, [mx, my, mz + 0.045], cap(0.043, 0.795), 0x849ca8)
    trim.box(mx, my - 0.017, mz - 0.071, 0.176, 0.013, 0.018, steel)
    trim.box(sign * (w - 0.032), floor + 0.015, 0, 0.087, suv ? 0.106 : 0.049, (axle - arch) * 2, rubber)
    // Concave lower-door pressing and the rising light catch above the sill.
    const endZ = axle - arch - 0.04
    loft(
      paint,
      [-endZ, -endZ * 0.8, endZ * 0.84, endZ].map((z) => {
        const y = floor + 0.09 + (0.054 * z) / endZ,
          x = w * 0.979
        const rise = Math.abs(z) === endZ ? 0.017 : 0.066
        return [
          [sign * (x - 0.039), y - 0.074, z],
          [sign * (x + 0.017), y, z],
          [sign * (x - 0.004), y + rise, z],
        ] as V[]
      }),
      [0xbcbcbc, white, 0xc8c8c8],
    )
    if (suv) {
      loft(
        trim,
        [0.047, 0.47, 0.908].map((s) => [side(0.805, s, 0.013), side(0.82, s, 0.013)]),
        black,
      )
      const x = sign * w * 0.67
      trim.box(x, h + 0.019, 0.398, 0.049, 0.038, 1.88, steel)
      for (const z of [-0.421, 0.41, 1.24]) trim.box(x, h - 0.039, z, 0.057, 0.121, 0.103, black)
    }
  }
  if (!saloon) {
    loft(
      paint,
      cross.map((u) => {
        const [x, y, z] = pane(1, 1, u * 0.97)
        const end = z + 0.126 - 0.038 * u * u
        return [
          [x, y - 0.006, z - 0.068],
          [x, y + 0.008, z],
          [x, y + 0.009, end],
          [x, y - 0.017, end],
          [x, y - 0.058, z + 0.04],
        ] as V[]
      }),
      [white, white, 0xe8e8e8, 0xd8d8d8, 0x999999],
    )
    if (near) trim.box(0, h - 0.061, cPillar + 0.118, 0.465, 0.021, 0.021, 0xb51c27)
  }

  // Rounded bumper corners carry separate swept lamp housings, light
  // guides and wraparound reflectors. The overlays are instanced at run time.
  const head = new Batch(),
    brake = new Batch(),
    signal = new Batch()
  for (const sign of sides) {
    const front = sign < 0,
      y = front ? hood - 0.165 : tail - 0.189,
      z = sign * l
    const tab = front ? 0.467 : tail - 0.376
    const outer = (u: number, v: number, depth: number, side: number): V => {
      const drop = 0.31 * (1 - Math.sqrt(clamp((1 - u) / 0.216)))
      return [side * u * w, y + v + (u - 0.42) * (front ? 0.097 : 0.054), z + sign * (depth - drop)]
    }
    for (const side of sides) {
      const stripe = (
        b: Batch,
        from: number,
        to: number,
        base: number,
        height: number,
        d: number,
        color: number,
      ) => {
        const us = to > 0.79 && from < 0.79 ? [from, 0.772, to] : [from, to]
        loft(
          b,
          us.map((u) => [outer(u, base, d, side), outer(u, base + height, d, side)]),
          color,
        )
      }
      stripe(trim, 0.382, 0.941, -0.053, 0.138, 0.009, front ? black : 0x670e1b)
      stripe(trim, 0.411, 0.925, -0.031, 0.076, 0.013, front ? 0xacc1c9 : 0xc5252b)
      // Distinct running-light outlines, still in the existing lamp batches.
      const lamp = front ? head : brake
      stripe(lamp, 0.408, 0.904, 0.026, front ? 0.023 : 0.041, front ? 0.027 : 0.019, white)
      if (suv) stripe(lamp, 0.408, 0.448, -0.038, 0.065, 0.019, white)
      else if (saloon && !front) stripe(lamp, 0.416, 0.654, -0.028, 0.019, 0.019, white)
      if (side > 0) stripe(signal, 0.71, 0.891, -0.038, 0.041, 0.023, white)
      if (!near) continue
      stripe(trim, 0.424, 0.673, -0.038, 0.022, 0.017, front ? white : 0xe4948c)
      if (front) {
        const cx = side * 0.636 * w
        fan(
          trim,
          [cx, y + 0.027, z - 0.024],
          circle(10, (c, s) => [cx + c * 0.046, y + 0.027 + s * 0.046, z - 0.021]),
          steel,
        )
        panel(trim, side * 0.65 * w, floor + 0.169, z - 0.012, 0.155, 0.088, black)
        panel(trim, side * 0.65 * w, floor + 0.168, z - 0.016, 0.108, 0.026, steel)
      } else {
        panel(trim, side * 0.622 * w, floor + 0.204, z + 0.011, 0.167, 0.035, 0xba2027)
      }
    }
    if (front) {
      const bottom = floor + 0.054,
        top = tab - 0.043,
        a = suv ? 0.46 : 0.535
      loft(
        trim,
        (near ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1]).map((u) => [
          [u * a, bottom, z - 0.013],
          [u * (a - 0.036), 0.355, z - 0.013],
          [u * (a - 0.064), top, z - 0.013],
        ]),
        black,
      )
      panel(trim, 0, y, z - 0.01, w * 0.784, suv ? 0.21 : 0.105, black)
      if (near) {
        for (let i = 1; i < 5; i++) panel(trim, 0, mix(bottom, top, i / 5), z - 0.02, a * 1.74, 0.01, 0x45494c)
        for (const d of [-0.035, 0.035]) panel(trim, 0, y + d, z - 0.015, w * 0.752, 0.01, steel)
        panel(trim, 0, floor + 0.025, z - 0.012, w * 1.45, 0.037, suv ? steel : rubber)
      }
    } else {
      panel(trim, 0, floor + 0.063, z + 0.008, w * 1.46, 0.111, rubber)
      if (near) {
        // Return the boot shut line up to the lamps, following the same
        // bumper sweep as the body in finish().
        const seam = (x: number, y: number, dx: number, dy: number): V[] => [
          [x, y, z + 0.008],
          [x + dx, y + dy, z + 0.008],
        ]
        const edge = w * (saloon ? 0.66 : 0.735)
        loft(
          trim,
          [
            seam(-edge, y - 0.052, 0.009, 0),
            seam(-edge + 0.024, tab - 0.079, 0.009, 0.003),
            seam(-edge + 0.085, tab - 0.122, 0.002, 0.009),
            seam(0, tab - 0.122, 0, 0.009),
            seam(edge - 0.085, tab - 0.122, -0.002, 0.009),
            seam(edge - 0.024, tab - 0.079, -0.009, 0.003),
            seam(edge, y - 0.052, -0.009, 0),
          ],
          0x363a40,
        )
        panel(trim, 0, tab + 0.078, z + 0.011, 0.665, 0.018, steel)
        if (suv) panel(trim, 0, floor + 0.052, z + 0.012, 0.718, 0.063, steel)
        if (saloon) panel(trim, 0, y + 0.059, z + 0.012, w * 1.103, 0.023, 0x731a22)
        for (const size of [0.073, 0.053]) {
          const pt = sign * (l + (size > 0.06 ? 0.015 : 0.02))
          fan(
            trim,
            [-0.47, floor + 0.063, pt],
            circle(10, (c, s) => [-0.47 + c * size, floor + 0.063 + s * size * 0.57, pt]),
            size > 0.06 ? steel : black,
          )
        }
      }
    }
    panel(trim, 0, tab, z + sign * 0.021, 0.548, 0.137, black)
    panel(trim, 0, tab, z + sign * 0.024, 0.518, 0.108, 0xf0f2ed)
    if (near) {
      panel(trim, sign * -0.233, tab, z + sign * 0.026, 0.047, 0.105, 0x184993)
      lettering(trim, ['8245 LHD', '7021 MBR', '5138 LPS'][kind], tab, z + sign * 0.027, 0.013)
      const e = z + sign * 0.017
      fan(
        trim,
        [0, y, e],
        circle(10, (c, s) => [c * 0.056, y + s * 0.042, e]),
        steel,
      )
      panel(trim, 0, y, e + sign * 0.003, 0.061, 0.018, black)
    }
  }
  if (saloon) {
    // Flush with the sloped rear glass, just above the parcel shelf.
    loft(
      brake,
      [-0.24, 0, 0.24].map((u) => [pane(1, 0.13, u, 0.012), pane(1, 0.17, u, 0.012)]),
      white,
    )
  } else panel(brake, 0, h - 0.061, cPillar + 0.13, 0.433, 0.017, white)
  if (!near) {
    // Replace the spinning wheel assemblies with a low-poly silhouette.
    for (const sign of sides)
      for (const a of [-axle, axle]) {
        const x = (w - 0.012) * sign
        const ring = (r: number) => circle(10, (c, s) => [x, tyre + c * r, a + s * r])
        const outer = ring(tyre),
          rim = ring(tyre * 0.63)
        loft(
          trim,
          [...outer, outer[0]].map(([xx, y, z]) => [
            [xx, y, z],
            [xx - sign * 0.194, y, z],
          ]),
          rubber,
        )
        fan(trim, [x, tyre, a], outer, rubber)
        const center = trim.vertex([x + sign * 0.007, tyre, a], 0x4a535a)
        const ids = rim.map(([xx, y, z], i) => trim.vertex([xx + sign * 0.009, y, z], i % 2 ? steel : 0x5f6970))
        for (let i = 0; i < ids.length; i++) trim.triangle(center, ids[i], ids[(i + 1) % ids.length])
      }
  }
  // Carry the same bumper curvature through the inserts, wraparound glass,
  // and separate luminous parts so they remain flush on the front and rear.
  function finish(batch: Batch) {
    const geometry = batch.build()
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i),
        d = l - Math.abs(z)
      if (d >= 0.36) continue
      const y = p.getY(i),
        u = p.getX(i) / w
      const chin = clamp((0.355 - y) / 0.206) * (suv ? 0.119 : 0.095)
      const brow = clamp((y - (z < 0 ? hood - 0.244 : tail - 0.268)) / 0.298)
      const sweep = (0.063 * u * u + chin + brow * (z < 0 ? 0.154 : 0.12)) * clamp(1 - d / 0.36)
      p.setZ(i, z - Math.sign(z) * sweep)
    }
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
  return {
    paint: finish(paint),
    trim: finish(trim),
    glass: near ? finish(glass) : undefined,
    head: finish(head),
    brake: finish(brake),
    signal: finish(signal),
  }
}

export function wheel() {
  const b = new Batch()
  // +X is outboard. Rotate left-side wheels 180 degrees about Y.
  const point = (angle: number, r: number, x: number): V => [x, Math.cos(angle) * r, Math.sin(angle) * r]
  const profile = [
    [-0.31, 0.76],
    [-0.316, 0.928],
    [-0.214, 1],
    [0.214, 1],
    [0.308, 0.945],
    [0.33, 0.82],
    [0.315, 0.663],
  ]
  const lathe = (ring: number[][], colors: number[]) => {
    loft(
      b,
      Array.from({ length: 21 }, (_, i) => ring.map(([x, r]) => point((TAU * i) / 20, r, x))),
      colors,
    )
  }
  lathe(profile, [black, rubber, 0x302f2d, 0x302f2d, 0x252628, rubber, black])
  lathe(
    [
      [0.312, 0.669],
      [0.337, 0.639],
      [0.323, 0.586],
      [0.191, 0.554],
    ],
    [0x879099, steel, 0x777e84, black],
  )
  fan(
    b,
    [0.199, 0, 0],
    circle(16, (c, s) => [0.199, c * 0.56, s * 0.56]),
    0x505558,
  )
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5
    // Recesses in the hub between the split spokes. One fewer hidden
    // sidewall ring pays for all five without increasing the wheel budget.
    const [, y, z] = point(a + Math.PI / 5, 0.151, 0)
    fan(
      b,
      [0.356, y, z],
      circle(6, (c, s) => [0.354, y + c * 0.025, z + s * 0.025]),
      0x34373b,
    )
    for (const sign of sides) {
      const edge = a + sign * 0.227 + 0.073
      b.quad(
        point(a - 0.17, 0.151, 0.331),
        point(a + 0.17, 0.151, 0.331),
        point(edge + 0.08, 0.614, 0.333),
        point(edge - 0.08, 0.614, 0.333),
        sign > 0 ? 0xaeb6bc : 0x778087,
      )
      b.quad(
        point(a + 0.17, 0.151, 0.331),
        point(a + 0.17, 0.151, 0.286),
        point(edge + 0.08, 0.614, 0.274),
        point(edge + 0.08, 0.614, 0.333),
        0x53606a,
      )
    }
  }
  fan(
    b,
    [0.352, 0, 0],
    circle(12, (c, s) => [0.346, c * 0.194, s * 0.194]),
    steel,
  )
  fan(
    b,
    [0.357, 0, 0],
    circle(10, (c, s) => [0.354, c * 0.115, s * 0.115]),
    black,
  )
  return b.build()
}

export function taxiSign() {
  const b = new Batch(),
    y = models[1].h
  b.box(0, y + 0.015, 0, 0.486, 0.046, 0.199, rubber)
  b.box(0, y + 0.091, 0, 0.425, 0.118, 0.165, 0xfff9dc)
  b.box(0.239, y + 0.091, 0, 0.048, 0.116, 0.156, 0x3ba66c)
  for (const s of sides) lettering(b, 'TAXI', y + 0.091, s * 0.084, 0.016)
  return b.build()
}
