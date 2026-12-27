import { Model, alloy, iron, seam, steel } from './model.ts'
import { baja, engraving, mail, service, waste } from './print.ts'

export function bench(low: boolean, taxi = false) {
  const m = new Model()
  const wood = [0x9b5f39, 0xb1754b, 0xa46b3d, 0x915636]
  for (const x of [-0.71, 0.71]) {
    if (low) m.box(x, 0.165, 0, 0.084, 0.535, 0.35, iron)
    else {
      for (const side of [-1, 1]) {
        m.rail(x, -0.13, side * 0.223, 0, 0.53, -side * 0.08, 0.072, 0.074, iron, 0.053, 0.062)
        m.box(x, 0.021, side * 0.2, 0.132, 0.042, 0.125, iron)
      }
      m.box(x, 0.388, 0.012, 0.074, 0.067, 0.518, iron)
      m.bar(x, 0.4, -0.182, 0.498, -0.143, 0.057, 0.052, iron)
      m.rail(x, 0.39, 0.183, 0, 0.266, -0.034, 0.047, 0.054, iron)
      m.bar(x, 0.644, 0.21, 0.025, -0.459, 0.065, 0.041, iron)
    }
  }
  if (low) {
    m.box(0, 0.442, 0.018, 1.92, 0.052, 0.5, wood[2])
    m.bar(0, 0.535, -0.19, 0.362, -0.1, 1.92, 0.055, wood[1])
  } else {
    for (let i = 0; i < 4; i++) {
      m.box(0, 0.442 + (i === 3 ? 0.006 : 0), -0.169 + i * 0.129, 1.92, 0.046, 0.116, wood[i], 1, 0, true)
      for (const x of [-0.71, 0.71])
        m.cylinder(x, 0.465 + (i === 3 ? 0.006 : 0), -0.169 + i * 0.129, 0.012, 0.01, 0.004, 6, alloy)
    }
    for (let i = 0; i < 3; i++) {
      const y = 0.589 + i * 0.136,
        z = -0.184 - i * 0.04
      m.box(0, y, z, 1.92, 0.119, 0.044, wood[i], 1, 0, true)
      for (const x of [-0.71, 0.71]) m.box(x, y, z + 0.024, 0.018, 0.018, 0.007, alloy)
    }
    m.print(taxi ? baja : engraving, 0, 0.861, -0.239, taxi ? 1.02 : 1.33, 0.109)
  }
  return m
}

export function litter(low: boolean) {
  const m = new Model()
  m.cylinder(0, -0.114, 0, 0.19, 0.175, 0.21, 8, iron)
  m.cylinder(0, 0.09, 0, 0.183, 0.224, 0.65, low ? 7 : 12, seam)
  m.cylinder(0, 0.74, 0, 0.247, 0.247, 0.046, low ? 7 : 12, steel)
  m.cylinder(0, 0.787, 0, 0.183, 0.183, 0.004, 12, seam)
  if (!low) {
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8,
        c = Math.cos(a),
        s = Math.sin(a)
      m.box(s * 0.218, 0.42, c * 0.218, 0.069, 0.616, 0.025, j % 3 === 0 ? 0x465457 : 0x38484b, c, -s)
    }
    m.cylinder(0, 0.092, 0, 0.231, 0.231, 0.043, 12, steel)
    for (const s of [-1, 1]) m.box(s * 0.205, 0.859, 0, 0.035, 0.18, 0.05, steel)
    m.cylinder(0, 0.935, 0, 0.246, 0.195, 0.035, 12, steel)
    m.cylinder(0, 0.97, 0, 0.195, 0.085, 0.027, 12, iron)
  }
  return m
}

export function bollard(low: boolean) {
  const m = new Model()
  m.cylinder(0, -0.13, 0, 0.079, 0.069, 0.886, low ? 6 : 10, iron)
  if (!low) {
    m.cylinder(0, -0.052, 0, 0.103, 0.096, 0.115, 10, iron)
    m.cylinder(0, 0.658, 0, 0.074, 0.074, 0.053, 10, 0xe5dfca)
    m.cylinder(0, 0.746, 0, 0.081, 0.079, 0.033, 10, steel)
    m.cylinder(0, 0.779, 0, 0.076, 0.027, 0.036, 10, iron)
  }
  return m
}

export function postal(low: boolean) {
  const m = new Model()
  const yellow = 0xf2bd19,
    base = 0x243c5d
  m.cylinder(0, -0.13, 0, 0.273, 0.273, 0.32, 12, base)
  m.cylinder(0, 0.19, 0, 0.236, 0.236, 1.06, low ? 8 : 16, yellow)
  m.cylinder(0, 1.247, 0, 0.288, 0.25, 0.075, 12, yellow)
  m.cylinder(0, 1.322, 0, 0.25, 0.084, 0.117, 12, yellow)
  if (!low) {
    m.cylinder(0, 0.19, 0, 0.25, 0.242, 0.046, 16, yellow)
    m.cylinder(0, 1.212, 0, 0.273, 0.273, 0.039, 16, base)
    m.box(0, 1.051, 0.212, 0.327, 0.153, 0.077, yellow)
    m.box(0, 1.058, 0.253, 0.299, 0.06, 0.011, seam)
    m.bar(0, 1.125, 0.217, -0.018, 0.081, 0.355, 0.023, yellow)
    m.box(0, 0.578, 0.212, 0.307, 0.529, 0.059, 0xc78f1b)
    m.box(0, 0.578, 0.219, 0.288, 0.511, 0.062, yellow)
    m.print(mail, 0, 0.712, 0.254, 0.277, 0.09)
    m.box(0.105, 0.52, 0.258, 0.027, 0.055, 0.013, steel)
    for (const y of [0.4, 0.73]) m.box(-0.14, y, 0.244, 0.018, 0.074, 0.022, base)
  }
  return m
}

export function hydrant(low: boolean) {
  const m = new Model(),
    red = 0xb23224
  m.cylinder(0, -0.126, 0, 0.133, 0.133, 0.24, 8, iron)
  m.cylinder(0, 0.105, 0, 0.1, 0.1, 0.561, 10, red)
  m.box(0, 0.455, 0, 0.403, 0.117, 0.121, red)
  if (!low) {
    for (const y of [0.138, 0.58]) m.cylinder(0, y, 0, 0.139, 0.139, 0.037, 10, red)
    for (const side of [-1, 1]) {
      m.box(0.196 * side, 0.455, 0, 0.063, 0.145, 0.146, alloy)
      m.box(0.232 * side, 0.455, 0, 0.027, 0.075, 0.075, iron)
      m.rail(0.197 * side, 0.323, 0, -0.017 * side, 0.11, 0, 0.012, 0.012, steel)
      m.rail(0.197 * side, 0.323, 0, -0.098 * side, 0.063, 0, 0.012, 0.012, steel)
    }
    m.cylinder(0, 0.66, 0, 0.106, 0.052, 0.056, 10, red)
    m.cylinder(0, 0.716, 0, 0.033, 0.033, 0.046, 6, alloy)
  }
  return m
}

export function cabinet(low: boolean) {
  const m = new Model()
  const paint = 0xb8c1bb
  m.box(0, 0.021, 0, 0.875, 0.283, 0.489, 0x898b83)
  m.box(0, 0.687, 0, 0.811, 1.05, 0.45, paint)
  if (!low) {
    m.box(0, 1.235, 0, 0.865, 0.052, 0.494, steel)
    m.box(0, 0.68, 0.226, 0.75, 0.981, 0.013, steel)
    m.box(0, 0.68, 0.235, 0.729, 0.958, 0.015, paint)
    m.print(service, 0, 0.906, 0.246, 0.281, 0.145)
    m.box(0.278, 0.671, 0.25, 0.023, 0.116, 0.026, iron)
    for (let i = 0; i < 5; i++) m.box(0, 0.31 + i * 0.037, 0.245, 0.52, 0.016, 0.021, steel)
    for (const y of [0.34, 1]) m.box(-0.375, y, 0.247, 0.022, 0.101, 0.025, alloy)
  }
  return m
}

// Marbella's underground recycling banks expose only the inlet columns.
// Individual plinths extend below the pavement on slopes.
export function island(low: boolean) {
  const m = new Model()
  const colors = [0x276090, 0xe5b631, 0x2a7760, 0x885745]
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.96
    m.box(x, 0.459, 0, 0.715, 1.21, 0.643, 0x858e8e)
    m.rail(x, 1.064, 0, 0, 0.195, -0.059, 0.731, 0.666, alloy, 0.666, 0.464)
    m.box(x, 1.014, 0, 0.736, 0.101, 0.672, colors[i])
    if (low) continue
    m.box(x, 0.016, 0, 0.95, 0.254, 0.958, steel)
    m.box(x, 0.16, 0, 0.758, 0.058, 0.704, iron)
    m.box(x, 0.815, 0.326, 0.556, 0.259, 0.028, iron)
    m.box(x, 0.828, 0.347, 0.512, 0.184, 0.029, seam)
    m.bar(x, 0.921, 0.327, -0.036, 0.095, 0.58, 0.035, alloy)
    m.print(waste(i), x, 0.539, 0.325, 0.566, 0.126)
    m.box(x, 1.288, -0.069, 0.123, 0.069, 0.032, steel)
    m.box(x, 1.279, -0.049, 0.071, 0.03, 0.009, seam)
  }
  return m
}
