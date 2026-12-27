import { Group } from 'three'
import { finish, finishes, Work } from '../estates/finishes.ts'
import type { Solid } from '../heritage/site.ts'
import { mix } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { details } from './details.ts'
import { weather } from './weather.ts'
import { poolHouse } from './hut.ts'
import { padelCourt } from './padel.ts'
import { aprons, calle5, calle7, type Section } from './sites.ts'

const lime = 0xfff5de,
  iron = 0x344644,
  clay = 0xc27e56

export function createPatio({ streets, textures }: Assets): District {
  const root = new Group()
  root.name = 'Guadalmina Baja · patios y pista de pádel'
  const solids: Solid[] = []
  const body = new Work(),
    trim = new Work(),
    paving = new Batch()
  const point = (x: number, z: number, h: number): V => [x, streets.surface(x, z) + h, z]

  function barrier([x, z, a, b]: Section, r: number) {
    const n = Math.ceil(Math.hypot(a - x, b - z) / (1.7 * r))
    for (let k = 0; k <= n; k++) solids.push({ x: mix(x, a, k / n), z: mix(z, b, k / n), r })
  }

  // Follow both edges of the splayed courts, sampling the terrain between
  // them. Project the stone in metres so the setts don't fan out on bends.
  function pave(rows: Section[], color: number, across: number, lift: number) {
    const vertices = (row: V[]) =>
      row.map(([x, y, z], j) =>
        paving.vertex(
          [x, y, z],
          color,
          (0.75 * x + 0.66 * z) * 0.9,
          (0.75 * z - 0.66 * x) * 0.76,
          j === 0 || j === across ? 1.13 : 1.72,
        ),
      )
    function course([x, z, a, b]: Section) {
      return Array.from({ length: across + 1 }, (_, i) => point(mix(x, a, i / across), mix(z, b, i / across), lift))
    }
    let last = course(rows[0])
    let previous = vertices(last)
    const [x, z, a, b] = rows[0]
    const reverse = (rows[1][0] - x) * (b - z) > (rows[1][1] - z) * (a - x)
    const lower = ([x, y, z]: V): V => [x, y - 0.15, z]
    const edge = (a: V, b: V) => body.quad(lower(a), lower(b), b, a, 0xb2a293)
    for (let j = 0; j < across; j++) edge(last[j], last[j + 1])
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i]
      const span = (j: number) => Math.hypot(a[j] - b[j], a[j + 1] - b[j + 1])
      const steps = Math.ceil(Math.max(span(0), span(2)) / 2.7)
      for (let k = 1; k <= steps; k++) {
        const next = course(a.map((v, j) => mix(v, b[j], k / steps)) as Section)
        edge(last[0], next[0])
        edge(next[across], last[across])
        const current = vertices(next)
        const [left, right] = reverse ? [current, previous] : [previous, current]
        for (let j = 0; j < across; j++) {
          paving.triangle(left[j], right[j], right[j + 1])
          paving.triangle(left[j], right[j + 1], left[j + 1])
        }
        previous = current
        last = next
      }
    }
    for (let j = 0; j < across; j++) edge(last[j], last[j + 1])
  }

  // Coping and clipped evergreen border along the communal lawn. Use
  // the cross sections to mitre the outer edge around the turning heads.
  function planting(rows: Section[], height: number) {
    function at([x, z, a, b]: Section, d: number, h: number) {
      const f = d / Math.hypot(a - x, b - z)
      return point(mix(x, a, f), mix(z, b, f), h)
    }
    for (const p of [rows[0], rows[rows.length - 1]]) {
      body.face(
        at(p, -0.9, -0.1),
        at(p, -0.15, -0.1),
        at(p, -0.15, height),
        at(p, -0.9, height),
        0x638444,
        finish.privet,
        0.25,
      )
    }
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i]
      const length = Math.hypot(a[0] - b[0], a[1] - b[1])
      const band = (d: number, y: number, e: number, h: number, color: number, strip: number) => {
        body.face(at(a, d, y), at(b, d, y), at(b, e, h), at(a, e, h), color, strip, length / 2.9, 0, 0.72)
      }
      band(0.12, -0.1, 0.12, 0.32, 0xe2c8ab, finish.stone)
      band(0.14, 0.32, -0.16, 0.32, clay, finish.pavers)
      band(-0.15, 0.29, -0.15, height, 0x638444, finish.privet)
      band(-0.15, height, -0.9, height, 0x789852, finish.privet)
      band(-0.9, height, -0.9, -0.12, 0x567338, finish.privet)
      barrier([a[0], a[1], b[0], b[1]], 0.35)
      for (let j = 0; j < length; j += 0.93) {
        const t = (j + 0.45) / length
        if (t >= 1) break
        const p = a.map((v, k) => mix(v, b[k], t)) as Section
        const leaf = (d: number, y: number, u: number): V => {
          const [x, h, z] = at(p, d, height + y)
          return [x + (u * (b[0] - a[0])) / length, h, z + (u * (b[1] - a[1])) / length]
        }
        trim.spray(
          leaf(-0.38, -0.07, -0.41),
          leaf(-0.38, -0.07, 0.41),
          leaf(-0.21, 0.22, 0.41),
          leaf(-0.21, 0.22, -0.41),
          0x80a054,
          i % 2,
        )
      }
    }
  }

  // Stepped garden returns keep each entrance tied to the next one
  // without another wall on the public pavement.
  function returnWall(row: Section, h = 1.23) {
    const [x, z, a, b] = row,
      length = Math.hypot(a - x, b - z)
    const n = Math.ceil(length / 4)
    const at = (t: number, y: number, d: number) =>
      point(mix(x, a, t) - ((b - z) * d) / length, mix(z, b, t) + ((a - x) * d) / length, y)
    for (let i = 0; i < n; i++) {
      const p = (y: number, d: number) => at(i / n, y, d)
      const q = (y: number, d: number) => at((i + 1) / n, y, d)
      for (const side of [-0.11, 0.11]) {
        body.face(
          p(-0.13, side),
          q(-0.13, side),
          q(h, side),
          p(h, side),
          lime,
          finish.lime,
          length / (n * 3),
          0,
          0.67,
        )
        body.face(
          p(h, side),
          q(h, side),
          q(h + 0.095, side),
          p(h + 0.095, side),
          clay,
          finish.pavers,
          length / (n * 2),
        )
        // The right side of a return faces the lane on some plots.
        const d = side * 1.04
        trim.course(
          p(0.04, d),
          q(0.04, d),
          q(0.235, d),
          p(0.235, d),
          0xd2b79e,
          finish.stone,
          length / (n * 2.5),
          (i * length) / (n * 2.5),
          5,
          32,
          0.58,
        )
      }
      body.quad(p(h + 0.095, -0.11), q(h + 0.095, -0.11), q(h + 0.095, 0.11), p(h + 0.095, 0.11), clay)
    }
    for (const t of [0, 1])
      body.quad(at(t, -0.13, -0.11), at(t, -0.13, 0.11), at(t, h + 0.095, 0.11), at(t, h + 0.095, -0.11), lime)
    barrier(row, 0.2)
  }

  // Fitted to the dark transverse gate lines and the breaks between hedges.
  // The unresolvable ironwork, joinery and cap profiles are inferred.
  function gate(row: Section, shared: boolean, color: number, front = -1) {
    const [x, z, a, b] = row
    const width = Math.hypot(a - x, b - z),
      ux = (a - x) / width,
      uz = (b - z) / width
    const h = shared ? 1.82 : 2.13
    const p = (u: number, y: number, d = 0) => point(x + u * ux - d * uz, z + u * uz + d * ux, y)
    function box(
      batch: Work,
      u: number,
      y: number,
      d: number,
      w: number,
      high: number,
      deep: number,
      tint: number,
    ) {
      const [x, y0, z] = p(u, y, d)
      batch.box(x, y0, z, w, high, deep, tint, ux, uz)
    }
    const jamb = (u: number) => {
      box(body, u, h / 2, 0, 0.43, h + 0.36, 0.45, lime)
      box(body, u, h + 0.21, 0, 0.53, 0.09, 0.54, clay)
      box(trim, u, 0.17, 0, 0.47, 0.32, 0.48, 0xd2b494)
      box(trim, u, h + 0.28, 0, 0.39, 0.06, 0.4, lime)
    }
    jamb(0)
    jamb(width)
    const stile = shared && width > 6 ? width - 1.65 : width
    if (stile < width) jamb(stile)
    const leaf = (a: number, b: number, style: number) => {
      body.face(p(a, 0.09), p(b, 0.09), p(b, h), p(a, h), color, style, (b - a) / 2.7)
      for (const y of [0.13, h - 0.03]) box(trim, (a + b) / 2, y, 0, b - a, 0.07, 0.085, iron)
    }
    leaf(0.2, stile - 0.2, shared ? finish.iron : finish.louvre)
    box(body, stile / 2, (h + 0.09) / 2, 0, 0.085, h - 0.09, 0.1, iron)
    if (stile < width) leaf(stile + 0.2, width - 0.2, finish.iron)
    // Face intercoms and coach lights towards the approach. The two
    // estate gates are at opposite ends of the garden.
    box(trim, 0, 1.28, front * 0.24, 0.18, 0.31, 0.045, iron)
    box(trim, 0, 1.19, front * 0.27, 0.08, 0.055, 0.025, 0xdfc38a)
    for (const u of shared ? [0, width] : [0]) {
      const y = h - 0.19
      box(trim, u, y, front * 0.27, 0.19, 0.282, 0.13, iron)
      box(trim, u, y + 0.152, front * 0.289, 0.248, 0.049, 0.189, 0x554b43)
      const pane = (a: number, b: number) => p(u + a, y + b, front * 0.339)
      trim.glass(pane(-0.072, -0.102), pane(0.072, -0.102), pane(0.072, 0.101), pane(-0.072, 0.101))
    }
    if (shared) {
      for (let k = 0; k < 4; k++) {
        const y = 1.28 + k * 0.028
        trim.quad(
          p(-0.059, y, front * 0.265),
          p(0.059, y, front * 0.265),
          p(0.059, y + 0.014, front * 0.265),
          p(-0.059, y + 0.014, front * 0.265),
          0x141c1a,
        )
      }
      for (const u of [0.37, stile - 0.37]) {
        for (const y of [0.36, h - 0.25]) box(trim, u, y, 0, 0.39, 0.078, 0.088, 0x4b544c)
      }
    } else {
      // Shutter pull with a short backplate and two stand-offs.
      box(trim, stile / 2, 0.93, -0.057, 0.168, 0.227, 0.027, iron)
      for (const u of [-0.059, 0.059]) box(trim, stile / 2 + u, 0.972, -0.092, 0.021, 0.022, 0.05, 0xad9866)
      box(trim, stile / 2, 0.972, -0.119, 0.141, 0.023, 0.021, 0xe0bf81)
      // Shallow terracotta weather hood over the garage shutters.
      const a = -0.18,
        b = width + 0.18
      const edge = (u: number, d: number) => p(u, h + 0.38 - 0.33 * Math.abs(d), d)
      body.face(p(a, h), p(b, h), p(b, h + 0.31), p(a, h + 0.31), lime, finish.lime, width / 3)
      for (const u of [a, b])
        trim.quad(p(u, h + 0.13, -0.54), p(u, h + 0.13, 0.54), edge(u, 0.54), edge(u, -0.54), clay)
      for (const side of [-0.54, 0.54]) {
        body.tile(edge(a, side), edge(b, side), edge(b, 0), edge(a, 0), width / 2.6)
        trim.quad(p(a, h + 0.13, side), p(b, h + 0.13, side), edge(b, side), edge(a, side), 0x995a40)
      }
      trim.quad(p(a, h + 0.13, -0.54), p(b, h + 0.13, -0.54), p(b, h + 0.13, 0.54), p(a, h + 0.13, 0.54), 0xa68064)
    }
    barrier(row, 0.22)
  }

  pave(calle7, 0xbcc8ce, 7, 0.042)
  pave(calle5, 0xc8c9c8, 7, 0.042)
  const colors = [0xe59777, 0xffe5be, 0xf5cfac, 0xe7b49f, 0xda9b85, 0xbac3c7]
  aprons.forEach((rows, i) => pave(rows, colors[i], 4, 0.058))
  planting(calle7.slice(1, 7), 1.32)
  planting(calle7.slice(9), 0.94)
  planting(calle5.slice(1), 1.04)
  gate(calle7[1], true, iron)
  gate(calle5[1], true, iron, 1)
  gate([-1293.92, 908, -1290.8, 904.33], false, 0x774c3d)
  gate([-1285.23, 898.25, -1282.06, 894.78], false, 0xe6d5b8)
  gate([-1273.5, 886.2, -1269.5, 884], false, 0x846348)
  gate([-1308.5, 924.85, -1304.8, 920.6], false, 0x83553d)
  gate([-1319.1, 936.95, -1315.65, 933.02], false, 0x775543)
  returnWall([-1266.6, 880.85, -1269.5, 884])
  returnWall([-1273.5, 886.2, -1275.1, 887.1])
  returnWall([-1275.1, 887.1, -1282.06, 894.78])
  returnWall([-1285.23, 898.25, -1290.8, 904.33])
  returnWall([-1293.92, 908, -1297.7, 911.9])
  returnWall([-1297.7, 911.9, -1300, 911.5], 0.78)
  returnWall([-1301.4, 916.7, -1304.8, 920.6])
  returnWall([-1308.5, 924.85, -1315.65, 933.02])
  returnWall([-1319.1, 936.95, -1321.24, 938.82])
  returnWall([-1359.1, 929.4, -1363.45, 931.26])
  returnWall([-1362.1, 925.8, -1365.73, 927.31])
  poolHouse(streets, body, trim, solids)
  padelCourt(streets, body, trim, solids)

  details(streets, body, trim, solids)
  const material = finishes()
  const stone = colorMaterial(textures.stone)
  body.addTo(root, material, true)
  weather(paving.addTo(root, stone)!, stone, solids)
  const near = trim.addTo(root, material)!
  root.visible = false
  function update(x: number, z: number, _time: number, range: number, evening: boolean, detail: number) {
    const d2 = (x + 1315) ** 2 + (z - 912) ** 2
    root.visible = d2 < (range + 69) ** 2
    material.emissiveIntensity = evening ? 1.3 : 0.018
    near.visible = d2 < (detail + 69) ** 2
  }
  return { root, solids, update }
}
