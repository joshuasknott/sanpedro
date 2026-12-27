import { aft, between, mix, sides, up } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'
import { cluster, consoleFace } from './instruments.ts'
import { frame, lathe, offset, pad, stitches } from './trim.ts'
import type { Frame, Trim } from './trim.ts'
import { print } from './printing.ts'
import type { Labels } from './printing.ts'

function vent(t: Trim, f: Frame, w: number, h: number) {
  pad(t.resin, offset(f, 0, 0, -0.005), w + 0.012, h + 0.012, 0.021, 0.009, 0x39383a, 0.003)
  pad(t.resin, offset(f, 0, 0, -0.003), w, h, 0.005, 0.005, 0x07090c)
  const count = Math.floor(h / 0.009)
  for (let i = 0; i < count; i++) {
    const y = h * ((i + 0.5) / count - 0.5)
    const blade = (u: number, v: number) => f((u - 0.5) * w * 0.973, y + 0.003 * v, 0.001 - 0.004 * v)
    t.resin.grid(1, 1, blade, up, (_, v) => (v ? 0x19191e : 0x595858))
    t.resin.grid(1, 1, (u, v) => f((u - 0.5) * w * 0.973, y - 0.0015 * v, 0.001), aft, 0x29292a)
  }
  for (let i = -2; i <= 2; i++) {
    const x = w * i * 0.157
    t.resin.grid(1, 1, (u, v) => f(x + u * 0.0017, (v - 0.5) * h, -0.0019), aft, 0x313135)
  }
  pad(t.resin, offset(f, 0.006, 0, 0.006), 0.021, 0.008, 0.01, 0.002, 0x212225)
  pad(t.alloy, offset(f, 0.006, 0.001, 0.0067), 0.016, 0.002, 0.001, 0.001, 0xb9b2a3)
}

function visor(t: Trim, f: Frame, half: number, rise: number, fall: number, depth: number) {
  const brow = (u: number, v: number, lift = 0): V => {
    const x = 2 * u - 1,
      arch = rise - fall * (0.61 * x ** 4 + 0.39 * x ** 12)
    return f(x * (half + 0.024 * v), mix(arch, 0.036, v ** 1.6) + lift, 0.029 - depth * v)
  }
  t.hide.grid(44, 8, brow, up, (u, v) => (v > 0.8 || Math.abs(u - 0.5) > 0.46 ? 0x242329 : 0x36353a))
  const lip = (u: number, v: number): V => {
    const p = brow(u, 0)
    return [p[0], p[1] - 0.009 * (1 - Math.cos(Math.PI * v)), p[2] + 0.01 * Math.sin(Math.PI * v)]
  }
  t.hide.grid(44, 6, lip, aft, (_, v) => (v < 0.55 ? 0x363336 : 0x17161a))
  t.resin.grid(44, 2, (u, v) => between(lip(u, 1), brow(u, 0.45, -0.022), v), [0, -1, 0], 0x131318)
  for (const edge of [0, 1]) {
    t.hide.grid(
      8,
      2,
      (u, v) => between(brow(edge, u), f((edge * 2 - 1) * half, -0.144, -0.051 - u * 0.19), v),
      [edge * 2 - 1, 0, 0],
      0x232328,
    )
  }
  for (const row of [0.32, 0.52])
    stitches(
      t.thread,
      (u) => {
        const [x, y, z] = lip(u, row)
        return [x, y, z + 0.0007]
      },
      Math.floor(half * 336),
      0.00081,
      0xbb9170,
    )
}

function stack(t: Trim, labels: Labels) {
  const f = consoleFace
  pad(t.hide, offset(f, 0, -0.034, -0.018), 0.256, 0.34, 0.132, 0.046, 0x29272a, 0.008)
  pad(t.resin, offset(f, 0, -0.035, -0.012), 0.239, 0.332, 0.016, 0.033, 0x17181b, 0.004)
  visor(t, f, 0.134, 0.153, 0.072, 0.278)
  for (const s of sides) vent(t, offset(f, s * 0.054, -0.009, 0), 0.092, 0.044)
  pad(t.resin, offset(f, 0, -0.077, -0.004), 0.219, 0.071, 0.016, 0.005, 0x2c2b2b)
  // Cassette receiver with backlit tuner, six preset keys and a ridged knob.
  pad(t.resin, offset(f, -0.012, -0.056, -0.001), 0.101, 0.025, 0.006, 0.003, 0x090807)
  labels.add(offset(f, -0.012, -0.056, 0), 0.094, 0.019, print.stereo)
  const knob = offset(f, -0.085, -0.064, 0)
  lathe(
    t.resin,
    knob,
    [
      [0.018, -0.006],
      [0.018, 0.009],
      [0.015, 0.012],
      [0, 0.012],
    ],
    (u) => (Math.round(u * 48) % 2 ? 0x111113 : 0x313133),
    48,
  )
  lathe(
    t.alloy,
    knob,
    [
      [0.014, 0.012],
      [0.013, 0.013],
      [0.011, 0.013],
    ],
    0xbdbab4,
    28,
  )
  t.thread.tube((u) => knob(-0.003 - u * 0.005, 0.005 + u * 0.006, 0.0135), 1, 0.00086, 0xe8ddc2)
  for (let i = 0; i < 6; i++)
    pad(t.resin, offset(f, -0.012 + (i - 2.5) * 0.017, -0.08, 0.002), 0.015, 0.014, 0.008, 0.002, 0x1a1a1c)
  labels.add(offset(f, -0.012, -0.08, 0.0025), 0.102, 0.014, print.presets)
  pad(t.resin, offset(f, -0.013, -0.1, -0.002), 0.151, 0.012, 0.008, 0.003, 0x09090b)
  pad(t.resin, offset(f, -0.013, -0.098, -0.0015), 0.145, 0.006, 0.006, 0.002, 0x1b1b1d)
  for (const [i, box] of [print.hazard, print.demist].entries()) {
    const x = 0.061 + 0.029 * i
    pad(t.resin, offset(f, x, -0.062, 0.004), 0.025, 0.034, 0.012, 0.004, i ? 0x242327 : 0x9b1d17)
    labels.add(offset(f, x, -0.062, 0.0048), 0.019, 0.019, box)
  }
}

export function dashboard(t: Trim, labels: Labels) {
  const top = (u: number, v: number): V => {
    const x = mix(-0.438, 1.13, u),
      edge = (x - 0.346) / 0.784
    return [
      x,
      mix(-0.236, -0.296, v) + 0.013 * Math.sin(Math.PI * v) + 0.005 * edge ** 2,
      mix(-0.812 + 0.092 * edge ** 2 + 0.077 * edge ** 8, -1.162 + 0.288 * edge ** 2, v),
    ]
  }
  t.hide.grid(40, 8, top, up, (_, v) => (v === 1 ? 0x17181c : 0x36353a))
  const roll = (u: number, v: number): V => {
    const [x, y, z] = top(u, 0)
    return [x, y - 0.034 * (1 - Math.cos((v * Math.PI) / 2)), z + 0.035 * Math.sin((v * Math.PI) / 2)]
  }
  t.hide.grid(40, 6, roll, aft, 0x373439)
  t.hide.grid(
    40,
    3,
    (u, v) => {
      const [x, y, z] = roll(u, 1)
      return [x, y - v * 0.45, z - 0.022 * v]
    },
    aft,
    (_, v) => (v < 0.33 ? 0x302c2c : 0x161416),
  )
  for (const row of [0.59, 0.72])
    stitches(
      t.thread,
      (u) => {
        const [x, y, z] = roll(u, row)
        return [x, y + 0.00085, z + 0.00085]
      },
      238,
      0.00089,
    )
  // Windscreen seal, demister slots and the two small outboard tweeters.
  t.resin.tube((u) => top(u, 1), 40, 0.012, 0x111216, 8)
  for (const base of [0.13, 0.54])
    for (let i = 0; i < 4; i++) {
      t.resin.tube((u) => top(base + 0.329 * u, 0.715 + 0.031 * i), 20, 0.003, 0x101114, 5)
    }
  for (const side of sides) {
    const x = side < 0 ? -0.315 : 0.98
    const f = frame(x, -0.234, -0.776, -Math.PI / 2)
    lathe(
      t.resin,
      f,
      [
        [0.054, -0.035],
        [0.054, 0],
        [0.05, 0.002],
        [0, 0.002],
      ],
      0x18191b,
    )
    for (let i = -7; i <= 7; i++) {
      const w = Math.sqrt(0.046 ** 2 - (i * 0.006) ** 2)
      t.resin.grid(1, 1, (u, v) => f((u * 2 - 1) * w, i * 0.006 + v * 0.0027, 0.0026), up, 0x39383a)
    }
  }
  pad(t.hide, offset(cluster, 0, -0.029, -0.019), 0.429, 0.25, 0.136, 0.089, 0x232326, 0.008)
  pad(t.resin, offset(cluster, 0, -0.028, -0.011), 0.404, 0.226, 0.023, 0.071, 0x14151a)
  visor(t, cluster, 0.222, 0.111, 0.161, 0.24)
  stack(t, labels)
  for (const side of sides) {
    const f = side < 0 ? frame(-0.299, -0.299, -0.607, -0.28, 0.18) : frame(0.945, -0.294, -0.61, -0.28, -0.12)
    pad(t.hide, offset(f, 0, 0, -0.011), 0.151, 0.103, 0.137, 0.028, 0x302f31, 0.008)
    vent(t, f, 0.115, 0.062)
    if (side < 0) {
      pad(t.resin, offset(f, 0, -0.076, -0.005), 0.135, 0.063, 0.15, 0.012, 0x232325, 0.004)
      const rotary = offset(f, -0.03, -0.077, -0.006)
      lathe(
        t.resin,
        rotary,
        [
          [0.025, -0.003],
          [0.024, 0.004],
          [0.022, 0.009],
          [0, 0.009],
        ],
        0x1c1b1e,
      )
      labels.add(offset(rotary, 0, 0, 0.01), 0.023, 0.023, print.lamp)
      labels.add(offset(f, 0.027, -0.071, -0.004), 0.042, 0.019, print.lights)
    }
  }
  // Cognac leather echoes the seats. A narrow alloy band follows the glovebox.
  const glove = frame(0.693, -0.343, -0.626, -0.28, -0.16)
  pad(t.hide, glove, 0.39, 0.16, 0.116, 0.032, 0x633d30, 0.009)
  pad(t.hide, offset(glove, 0, 0.045, 0.004), 0.383, 0.047, 0.018, 0.014, 0x2b2424, 0.004)
  pad(t.alloy, offset(glove, 0, 0.021, 0.004), 0.373, 0.004, 0.01, 0.002, 0xb39b7a)
  labels.add(offset(glove, -0.042, 0.044, 0.005), 0.113, 0.029, print.name)
  stitches(t.thread, (u) => glove(0.36 * (u - 0.5), 0.01, 0.001), 63)
  pad(t.resin, offset(glove, -0.015, -0.026, 0.003), 0.102, 0.034, 0.011, 0.009, 0x141318)
  pad(t.alloy, offset(glove, -0.015, -0.023, 0.008), 0.086, 0.018, 0.012, 0.004, 0x938674)
}
