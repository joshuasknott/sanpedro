import { TAU } from '../math.ts'
import { dark, gold, metal, paint, umbrella } from './mesh.ts'
import type { Model, V } from './mesh.ts'

// Palm-relative metres. Share the bicycle paint swatch for the fabric.
export function addUmbrella(m: Model) {
  const ribs = 8
  const steps = m.near ? 4 : m.far ? 1 : 2
  const count = ribs * steps
  const shaft = m.far ? 0.01 : 0.006
  m.tube(umbrella, m.far ? dark : metal, [0, m.far ? -0.07 : 0.064, 0], [0, 0.858, 0], shaft, shaft, m.near ? 7 : 4)

  // Each rib follows the dome. Between tips the tensioned edge pulls
  // inwards and rises slightly, leaving a scallop in the silhouette.
  let previous: number[] = []
  function ring(radius: number, y: number, shade: number, hem = 0) {
    const next: number[] = []
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count
      const bow = Math.sin(((i % steps) * Math.PI) / steps)
      const r = radius * (1 - bow * (0.014 + 0.072 * hem))
      const height = y + bow * (0.03 * hem - 0.018 * radius)
      next.push(m.vertex([r * Math.sin(a), height, r * Math.cos(a)], umbrella, paint, shade * (0.83 + 0.17 * bow)))
    }
    if (previous.length)
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        m.quad(previous[i], next[i], next[j], previous[j])
      }
    previous = next
  }
  ring(shaft, 0.827, 1)
  if (m.near) ring(0.174, 0.808, 1)
  ring(0.328, 0.758, 1)
  if (!m.far) ring(0.442, 0.685, 0.96, 0.3)
  if (m.near) ring(0.506, 0.607, 0.92, 1)
  ring(0.512, 0.598, m.near ? 0.58 : 0.85, 1)
  if (m.far) return

  m.tube(umbrella, dark, [0, -0.079, 0], [0, 0.067, 0], 0.016, 0.015, 7)
  m.tube(umbrella, dark, [0, 0.517, 0], [0, 0.563, 0], 0.012, 0.022)
  m.tube(umbrella, dark, [0, 0.815, 0], [0, 0.865, 0], 0.019, 0.009)
  if (!m.near) return

  m.tube(umbrella, gold, [0, 0.06, 0], [0, 0.071, 0], 0.016, 0.016, 8)
  let hook: V = [0, -0.078, 0]
  for (let i = 1; i <= 7; i++) {
    const a = (i * Math.PI) / 7
    const p: V = [0, -0.078 - 0.036 * Math.sin(a), 0.036 * (Math.cos(a) - 1)]
    m.tube(umbrella, dark, hook, p, 0.013, 0.013, 7)
    hook = p
  }
  m.tube(umbrella, dark, hook, [0, -0.053, -0.072], 0.013, 0.012, 7)
  for (let i = 0; i < ribs; i++) {
    const a = (i * TAU) / ribs
    const point = (r: number, y: number): V => [r * Math.sin(a), y, r * Math.cos(a)]
    const hinge = point(0.328, 0.751)
    m.tube(umbrella, metal, [0, 0.553, 0], hinge, 0.003, 0.0025, 4)
    m.tube(umbrella, dark, [0, 0.821, 0], point(0.174, 0.803), 0.003, 0.003, 4)
    m.tube(umbrella, dark, point(0.174, 0.803), hinge, 0.003, 0.003, 4)
    m.tube(umbrella, dark, hinge, point(0.442, 0.68), 0.003, 0.003, 4)
    m.tube(umbrella, dark, point(0.442, 0.68), point(0.518, 0.592), 0.003, 0.003, 4)
  }
}
