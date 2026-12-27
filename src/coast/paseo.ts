import { TAU } from '../math.ts'
import type { Model, Site, Strand } from './model.ts'

const enamel = 0x207589,
  alloy = 0xa3b0b0,
  grip = 0x343e40,
  amber = 0xe3a749
const wood = [0xae805d, 0x996744, 0xb58456, 0xb48359]

function bench(s: Site, bin: boolean) {
  for (const x of [-0.69, 0, 0.69]) s.hit(x, 0, 0.33)
  s.shadow(0, 0, 2.72, 1.33)
  s.draw(
    (m) => {
      for (const x of [-0.685, 0.685]) {
        m.rail(s.floor(x, -0.048, 0.123), s.at(x, 0.423, 0.155), 0.102, grip)
        m.rail(s.floor(x, -0.05, -0.166), s.at(x, 0.425, -0.155), 0.102, grip)
        m.rail(s.at(x, 0.406, -0.231), s.at(x, 0.855, -0.329), 0.067, grip)
        s.box(m, x, 0.398, 0, 0.067, 0.054, 0.495, grip)
      }
      for (let i = 0; i < 4; i++) {
        m.skin = 'grain'
        s.box(m, 0, 0.454, -0.174 + i * 0.12, 1.92, 0.054, 0.112, wood[i])
        if (i < 3) s.box(m, 0, 0.569 + i * 0.118, -0.221 - 0.029 * i, 1.92, 0.102, 0.045, wood[(i + 2) % 4])
        m.skin = 'paint'
      }
    },
    (m) => {
      for (const x of [-0.685, 0.685]) {
        m.rail(s.at(x, 0.684, -0.243), s.at(x, 0.66, 0.158), 0.053, grip)
        m.rail(s.at(x, 0.674, 0.157), s.at(x, 0.473, 0.157), 0.053, grip)
      }
    },
  )
  if (!bin) return
  const b = s.offset(2.36, -0.083)
  b.hit(0, 0, 0.273)
  b.shadow(0, 0, 1, 1)
  b.draw(
    (m) => {
      m.cylinder(...b.at(0, -0.075, 0), 0.222, 0.247, 0.888, 12, 0x565b51)
      m.cylinder(...b.at(0, 0.793, 0), 0.273, 0.25, 0.066, 12, grip)
      m.cylinder(...b.at(0, 0.862, 0), 0.18, 0.182, 0.003, 12, 0x171717)
    },
    (m) => {
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12,
          x = Math.sin(a),
          z = Math.cos(a)
        m.rail(b.at(x * 0.229, 0.052, z * 0.229), b.at(x * 0.25, 0.793, z * 0.25), 0.078, wood[i % 4], 0.024)
      }
    },
  )
}

function wheel(m: Model, s: Site, x: number) {
  const rim = (a: number) => s.at(x + 0.292 * Math.cos(a), 1.226 + 0.292 * Math.sin(a), -0.105)
  m.rail(s.at(x, 1.226, -0.117), s.at(x, 1.226, 0.075), 0.105, amber, 0.105, true)
  for (let j = 0; j < 16; j++) {
    m.rail(rim((j * TAU) / 16), rim(((j + 1) * TAU) / 16), 0.039, enamel)
    if (j % 4 === 0) m.rail(s.at(x, 1.226, -0.105), rim((j * TAU) / 16), 0.025, alloy)
  }
  m.rail(s.at(x, 1.518, -0.105), s.at(x, 1.518, -0.246), 0.044, grip, 0.044, true)
}

// Four low-impact machine silhouettes. Each pivot and footpad is attached
// to the frame, with separate anti-slip grips and bolted base collars.
function machine(s: Site, kind: number) {
  s.hit(0, 0, kind === 1 ? 0.413 : 0.635)
  s.shadow(0, 0, 2.3, 2.1)
  s.draw((m) => {
    const base = (x: number, z: number, h: number) => {
      const foot = s.floor(x, -0.067, z)
      m.cylinder(...foot, 0.184, 0.152, 0.197, 10, 0x56696b)
      m.cylinder(...s.floor(x, 0.124, z), 0.113, 0.098, 0.079, 9, amber)
      m.cylinder(...s.floor(x, 0.166, z), 0.069, 0.062, s.y + h - foot[1] - 0.233, 9, enamel)
    }
    if (kind === 0) {
      // Air walker with alternating pedals.
      for (const k of [-1, 1]) {
        const x = k * 0.48,
          z = k * 0.218
        base(x, 0, 1.063)
        m.rail(s.at(x, 1.034, 0), s.at(x, 1.267, 0.353), 0.055, alloy)
        m.rail(s.at(x, 0.898, 0), s.at(x * 0.65, 0.932, 0), 0.115, amber)
        m.rail(s.at(x * 0.68, 0.924, 0), s.at(x * 0.68, 0.228, z), 0.065, alloy)
        s.box(m, k * 0.24, 0.212, z, 0.202, 0.058, 0.386, grip, true)
      }
      m.rail(s.at(-0.5, 1.267, 0.353), s.at(0.5, 1.267, 0.353), 0.057, grip, 0.057, true)
    } else if (kind === 1) {
      base(0, 0.035, 1.412)
      m.rail(s.at(-0.381, 1.223, 0.035), s.at(0.381, 1.223, 0.035), 0.08, alloy)
      wheel(m, s, -0.379)
      wheel(m, s, 0.379)
    } else if (kind === 2) {
      // Seated dual-arm press.
      base(0, -0.27, 1.662)
      s.box(m, 0, 0.447, 0.014, 0.183, 0.121, 0.693, alloy)
      s.box(m, 0, 0.537, 0.116, 0.432, 0.067, 0.421, grip, true)
      s.box(m, 0, 0.951, -0.159, 0.42, 0.544, 0.101, grip, true)
      m.rail(s.at(-0.51, 1.584, -0.27), s.at(0.51, 1.584, -0.27), 0.113, amber, 0.113, true)
      for (const k of [-1, 1]) {
        m.rail(s.at(k * 0.45, 1.584, -0.27), s.at(k * 0.45, 0.959, 0.385), 0.061, alloy)
        m.rail(s.at(k * 0.467, 0.959, 0.385), s.at(k * 0.222, 0.959, 0.385), 0.051, grip, 0.051, true)
      }
    } else {
      base(0, 0.352, 1.169)
      for (const k of [-1, 1]) {
        m.rail(s.at(0, 0.207, 0.352), s.at(k * 0.47, 0.171, -0.264), 0.099, alloy)
        m.cylinder(...s.at(0.47 * k, 0.166, -0.264), 0.274, 0.259, 0.079, 12, amber)
        m.cylinder(...s.at(0.47 * k, 0.245, -0.264), 0.236, 0.236, 0.013, 12, grip)
        m.rail(s.at(0, 1.135, 0.352), s.at(k * 0.693, 1.117, 0.282), 0.063, enamel)
        m.rail(s.at(k * 0.693, 1.117, 0.282), s.at(k * 0.693, 1.108, 0.017), 0.04, grip, 0.04, true)
      }
    }
  })
}

export function paseo(w: Strand) {
  // July 2026 municipal renewal. Seven at La Salida, the remaining five
  // divided between the two mapped exercise areas further along the paseo.
  for (const [x, z, a, count] of [
    [468.8, 550.55, -0.674, 7],
    [700.3, 365.5, -0.653, 2],
    [926, 211.7, -0.318, 3],
  ]) {
    const s = w.site(x, z, a)
    for (let i = 0; i < count; i++) machine(s.offset(2.73 * (i - (count - 1) / 2), 0), (i + count) % 4)
  }

  // Pairs face the sea along the outer lip, leaving the promenade itself
  // clear. No such continuous furnishing at Guadalmina.
  for (const [x, z, a] of [
    [83.95, 856.68, -0.667],
    [137.5, 815, -0.662],
    [178.9, 780.7, -0.672],
    [240, 730.6, -0.673],
    [282.3, 696.3, -0.673],
    [328, 659.9, -0.673],
    [367, 629.1, -0.678],
    [402, 600.9, -0.678],
    [450, 562.6, -0.675],
    [526, 501.1, -0.667],
    [573, 463.8, -0.674],
    [630.6, 417.7, -0.67],
    [687.3, 373.1, -0.661],
    [749.2, 325.8, -0.632],
    [798.5, 289.2, -0.629],
    [866.8, 239.1, -0.637],
    [910, 216.4, -0.317],
    [1009.8, 183.1, -0.283],
  ]) {
    const s = w.site(x, z, a)
    bench(s, Math.round(x) % 3 !== 0)
    if (Math.round(z) % 3 !== 1) bench(s.offset(-3.2, 0), false)
  }
}
