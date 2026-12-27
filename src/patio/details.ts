import type { Work } from '../estates/finishes.ts'
import { bar, frame, type Solid, type Frame } from '../heritage/site.ts'
import { TAU } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { drains } from './weather.ts'

const steel = 0x93948b,
  iron = 0x363d39,
  dark = 0x232524,
  chalk = 0xf5eee1

// Small details are inferred. Keep the centres clear for turning, putting
// everyday objects against the retaining edge and the garden returns.
export function details(streets: Streets, body: Work, trim: Work, solids: Solid[]) {
  function local(x: number, z: number, angle: number) {
    const pose = frame(x, z, angle)
    const at: Frame = (u, h, d) => {
      const [a, , b] = pose(u, 0, d)
      return [a, streets.surface(a, b) + 0.042 + h, b]
    }
    function box(
      batch: Work,
      u: number,
      h: number,
      d: number,
      w: number,
      height: number,
      depth: number,
      color: number,
    ) {
      const [a, b, c] = at(u, h, d)
      batch.box(a, b, c, w, height, depth, color, Math.cos(angle), Math.sin(angle))
    }
    function plate(u: number, h: number, d: number, w: number, height: number, color: number) {
      trim.quad(
        at(u - w / 2, h, d),
        at(u + w / 2, h, d),
        at(u + w / 2, h + height, d),
        at(u - w / 2, h + height, d),
        color,
      )
    }
    function block(u: number, r: number) {
      const [x, , z] = at(u, 0, 0)
      solids.push({ x, z, r })
    }
    return { at, box, plate, block }
  }

  function bench(x: number, z: number, angle: number) {
    const { at, box, block } = local(x, z, angle)
    for (const u of [-0.63, 0.63]) {
      for (const d of [-0.19, 0.19]) box(body, u, 0.21, d, 0.066, 0.48, 0.069, iron)
      bar(trim, at(u, 0.4, -0.19), at(u, 0.86, -0.305), 0.055, iron)
      box(body, u, 0.398, 0, 0.067, 0.063, 0.51, iron)
    }
    for (let i = 0; i < 4; i++) {
      box(body, 0, 0.445, i * 0.127 - 0.19, 1.83, 0.048, 0.116, i % 2 ? 0xb27546 : 0xad6236)
      block(-0.69 + i * 0.46, 0.3)
    }
    for (let i = 0; i < 3; i++)
      box(body, 0, 0.584 + i * 0.114, -0.206 - i * 0.029, 1.83, 0.103, 0.044, i === 2 ? 0xc68354 : 0x9d603b)
  }

  function bicycle(x: number, z: number, angle: number, color: number) {
    const { at, box, block } = local(x, z, angle)
    const tube = (u: number, y: number, a: number, b: number, w: number, tint: number, d = 0) =>
      bar(trim, at(u, y, d), at(a, b, d), w, tint)
    for (const hub of [-0.54, 0.54]) {
      // Open tyres with a narrow bright inside rim and crossed spokes.
      const ring = (a: number, r: number, d: number) => at(hub + r * Math.cos(a), 0.334 + r * Math.sin(a), d)
      for (let i = 0; i < 16; i++) {
        const a = (TAU * i) / 16,
          b = (TAU * (i + 1)) / 16
        trim.quad(
          ring(a, 0.331, -0.022),
          ring(a, 0.331, 0.022),
          ring(b, 0.331, 0.022),
          ring(b, 0.331, -0.022),
          dark,
        )
        trim.quad(ring(a, 0.331, 0), ring(b, 0.331, 0), ring(b, 0.291, 0), ring(a, 0.291, 0), dark)
        trim.quad(ring(a, 0.291, 0), ring(b, 0.291, 0), ring(b, 0.275, 0), ring(a, 0.275, 0), steel)
        if (i % 2 === 0)
          trim.quad(at(hub, 0.329, 0), ring(a, 0.278, 0), ring(a + 0.035, 0.278, 0), at(hub, 0.339, 0), steel)
      }
      box(trim, hub, 0.334, 0, 0.064, 0.06, 0.124, iron)
      block(hub, 0.21)
    }
    block(0, 0.22)
    tube(-0.54, 0.334, -0.18, 0.77, 0.028, color)
    tube(-0.54, 0.334, -0.06, 0.29, 0.028, color)
    tube(-0.06, 0.29, -0.21, 0.862, 0.041, color)
    tube(-0.18, 0.748, 0.364, 0.825, 0.043, color)
    tube(-0.06, 0.29, 0.397, 0.72, 0.052, color)
    tube(0.54, 0.334, 0.35, 0.86, 0.033, color)
    tube(0.35, 0.86, 0.34, 1.035, 0.027, steel)
    box(trim, -0.21, 0.882, 0, 0.237, 0.059, 0.147, dark)
    box(trim, 0.34, 1.032, 0, 0.029, 0.033, 0.546, steel)
    for (const d of [-0.21, 0.21]) box(trim, 0.34, 1.032, d, 0.044, 0.044, 0.116, dark)
    tube(-0.12, 0.135, 0, 0.435, 0.023, steel, 0.062)
    box(trim, -0.12, 0.134, 0.105, 0.078, 0.025, 0.102, dark)
    tube(-0.06, 0.29, -0.21, 0, 0.018, iron)
  }

  // Green wheeled containers at the dark service recess on Calle 5.
  function bin(x: number, z: number, angle: number, lid: number) {
    const { at, box, plate, block } = local(x, z, angle)
    box(body, 0, 0.573, 0, 0.73, 0.931, 0.729, 0x39604f)
    box(body, 0, 1.062, 0, 0.793, 0.085, 0.792, lid)
    box(trim, 0, 1.13, -0.283, 0.38, 0.055, 0.052, iron)
    for (const side of [-1, 1]) {
      const u = side * 0.298
      box(trim, u, 0.559, 0.369, 0.039, 0.83, 0.026, 0x2a473a)
      box(trim, u, 0.105, -0.24, 0.089, 0.22, 0.21, dark)
      trim.quad(
        at(u - 0.042, 0.68, 0.37),
        at(u + 0.042, 0.77, 0.37),
        at(u + 0.042, 0.925, 0.37),
        at(u - 0.042, 0.835, 0.37),
        0xdb6c4e,
      )
    }
    plate(0, 0.74, 0.37, 0.214, 0.138, chalk)
    block(0, 0.448)
  }

  function post(x: number, z: number, angle: number) {
    const { box, plate, block } = local(x, z, angle)
    for (const u of [-0.56, 0.56]) box(body, u, 0.465, 0, 0.063, 1.09, 0.069, iron)
    box(body, 0, 1.14, 0, 1.468, 0.686, 0.273, iron)
    box(body, 0, 1.496, 0, 1.57, 0.057, 0.36, 0xa06647)
    for (let i = 0; i < 8; i++) {
      const u = ((i % 4) - 1.5) * 0.352,
        h = 0.83 + Math.floor(i / 4) * 0.318
      plate(u, h, 0.14, 0.335, 0.301, i === 4 || i === 3 ? 0x727e75 : 0x556960)
      plate(u, h + 0.206, 0.147, 0.262, 0.033, dark)
      plate(u, h + 0.241, 0.153, 0.277, 0.018, steel)
      plate(u, h + 0.085, 0.151, 0.118, 0.042, i === 2 ? 0xb39967 : chalk)
    }
    for (const u of [-0.52, 0, 0.52]) block(u, 0.275)
  }

  function grate(x: number, z: number, i: number) {
    const { at } = local(x, z, 0.718)
    const panel = (width: number, d: number, depth: number, h: number, color: number) => {
      trim.quad(
        at(-width, h, d + depth),
        at(width, h, d + depth),
        at(width, h, d - depth),
        at(-width, h, d - depth),
        color,
      )
    }
    panel(0.358, 0, 0.358, 0.012, 0x897f70)
    panel(0.307, 0, 0.307, 0.018, 0x383a35)
    panel(0.269, 0, 0.269, 0.023, i % 2 ? 0x685c50 : 0x59584e)
    for (let j = -4; j <= 4; j++) {
      panel(0.22, j * 0.054, 0.011, 0.03, 0x25282a)
      panel(0.22, j * 0.054 - 0.014, 0.004, 0.031, steel)
    }
  }

  drains.forEach(([x, z], i) => grate(x, z, i))
  bench(-1313.38, 912.11, 0.15)
  bench(-1292.05, 885.06, -0.46)
  bicycle(-1316.42, 912.81, -0.45, 0x3d7788)
  bicycle(-1288.75, 883.31, -0.37, 0xa74c38)
  bin(-1321.18, 935.37, -2.42, 0x314e44)
  bin(-1321.93, 934.68, -2.42, 0xbd963c)
  post(-1363.6, 926.95, -0.39)
  post(-1265.02, 880.35, Math.PI)
}
