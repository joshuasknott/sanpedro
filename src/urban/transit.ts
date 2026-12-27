import { Model, iron, steel, alloy, seam } from './model.ts'
import { bus, card, coast, stopName, town } from './print.ts'
import { stops } from './sites.ts'

export function transit(i: number, covered: boolean) {
  const m = new Model(),
    glass = new Model()
  const regional = /Guadalmina|Terminal|Cortijo Blanco|Boulevard|Isdabe/.test(stops[i][2])
  const blue = 0x174253
  if (!covered) {
    m.cylinder(0, -0.14, 0, 0.094, 0.082, 0.293, 9, iron)
    m.cylinder(0, 0.153, 0, 0.041, 0.037, 2.42, 8, steel)
    m.box(0, 2.35, 0, 0.509, 0.62, 0.112, alloy, 1, 0, true)
    m.box(0, 1.512, 0.048, 0.379, 0.582, 0.08, blue, 1, 0, true)
    m.print(regional ? coast : town, 0, 1.512, 0.091, 0.345, 0.54)
    for (const dir of [1, -1]) {
      m.print(bus, 0, 2.425, dir * 0.06, 0.482, 0.437, dir, 0)
      m.print(stopName(i), 0, 2.13, dir * 0.06, 0.482, 0.122, dir, 0)
    }
    return { m, glass }
  }

  // Cantilevered rain cover. The street frontage is open for boarding.
  for (const x of [-1.834, -0.627, 0.59, 1.805]) {
    m.box(x, 1.11, -0.608, 0.092, 2.53, 0.102, steel)
    m.box(x, 0.032, -0.608, 0.16, 0.354, 0.161, iron)
    m.bar(x, 1.996, -0.59, 0.398, 0.88, 0.067, 0.074, steel)
    m.bar(x, 2.325, -0.771, 0.092, 1.557, 0.069, 0.085, iron)
  }
  m.bar(0, 2.393, -0.86, 0.099, 1.717, 4.342, 0.068, alloy)
  for (const x of [-2.12, 2.12]) m.bar(x, 2.402, -0.872, 0.098, 1.74, 0.098, 0.137, blue)
  m.box(0, 2.383, 0.842, 4.341, 0.266, 0.073, blue, 1, 0, true)
  m.box(0, 2.255, 0.847, 4.343, 0.033, 0.087, alloy, 1, 0, true)
  m.print(stopName(i), -0.25, 2.396, 0.882, 1.996, 0.221)
  m.print(bus, -1.9, 2.396, 0.882, 0.263, 0.221)
  m.box(0, 2.35, -0.829, 4.343, 0.167, 0.079, steel, 1, 0, true)
  for (const y of [0.213, 2.228]) m.box(0, y, -0.612, 3.645, 0.066, 0.076, steel)
  glass.quad([-1.84, 0.218, -0.61], [1.805, 0.218, -0.61], [1.805, 2.22, -0.61], [-1.84, 2.22, -0.61], 0x9cbfca)
  for (const y of [0.938, 1.42]) {
    for (let j = 0; j < 24; j++) m.box(-1.755 + j * 0.15, y, -0.61, 0.092, 0.034, 0.018, 0xd6e8e5)
  }
  // Slatted metal waiting seat, with individual dividers and a grab rail.
  for (const x of [-1.114, 0.12]) {
    m.box(x, 0.149, -0.2, 0.074, 0.618, 0.092, iron)
    m.box(x, 0.427, -0.2, 0.083, 0.049, 0.395, iron)
  }
  for (const z of [-0.328, -0.194, -0.06]) m.box(-0.5, 0.468, z, 1.943, 0.053, 0.125, alloy, 1, 0, true)
  for (const x of [-1.419, -0.807, -0.193, 0.419]) {
    m.box(x, 0.567, -0.091, 0.026, 0.209, 0.033, steel)
    m.bar(x, 0.659, -0.077, 0, -0.313, 0.031, 0.028, steel)
    m.bar(x, 0.661, -0.37, -0.182, 0, 0.028, 0.029, steel)
  }
  m.box(-0.5, 0.862, -0.56, 2.02, 0.099, 0.101, alloy)
  // Original local artwork and a coastal route diagram with no fabricated times.
  m.box(1.805, 1.225, 0.031, 0.129, 2.01, 1.242, iron, 1, 0, true)
  m.box(1.805, 0.065, 0.583, 0.113, 0.445, 0.116, steel)
  m.print(town, 1.875, 1.226, 0.032, 1.132, 1.887, 0, -1)
  m.print(regional ? coast : card, 1.735, 1.226, 0.032, 1.132, 1.887, 0, 1)
  m.box(1.104, 1.394, -0.546, 0.605, 0.906, 0.063, seam, 1, 0, true)
  m.print(regional ? card : town, 1.104, 1.394, -0.51, 0.564, 0.864)
  return { m, glass }
}
