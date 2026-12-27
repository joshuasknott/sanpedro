import * as THREE from 'three'
import { finish, finishes, Work } from '../estates/finishes.ts'
import { bar, type Solid } from '../heritage/site.ts'
import { mix, random, type Point } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { colorMaterial, type V } from '../world/batch.ts'
import { paving, turf } from './ground.ts'
import { courtFrontage } from './parking.ts'
import { screenMaterial, Screens } from './screens.ts'
import { corner, descent, drive, lawn, privateGate, span, westWall } from './sites.ts'

const lime = 0xf1ebde,
  iron = 0xeeeae1,
  green = 0x244939,
  peach = 0xe5b79c

export function createPasaje(assets: Assets): District {
  const { streets, textures } = assets
  const root = new THREE.Group()
  root.name = 'Calle 3 · Pasaje de Las Bóvedas'
  const main = new Work(),
    screens = new Screens(),
    solids: Solid[] = []
  const ground = streets.surface
  const rand = random(12745)
  paving(main, ground)
  const grass = turf(main, ground)

  // One continuous collision line per boundary, independent of the number
  // of visual panels. The walker has a 0.31 m radius and probes with 0.45 m.
  function boundary(a: Point, b: Point, r: number) {
    const line = span(a, b)
    const count = Math.ceil(line.length / (1.9 * r))
    for (let i = 0; i <= count; i++) solids.push({ ...line.at((line.length * i) / count), r })
    return line
  }

  function hedge(a: Point, b: Point) {
    const line = boundary(a, b, 0.45)
    const n = Math.ceil(line.length / 0.74)
    const section = (i: number) => {
      const u = (line.length * i) / n
      const p = line.at(u)
      const y = ground(p.x, p.z),
        top = 2.04 + 0.11 * Math.sin(u * 0.67) + rand() * 0.1,
        depth = 0.39 + rand() * 0.055
      const v = (h: number, d: number): V => {
        const q = line.at(u, d)
        return [q.x, y + h, q.z]
      }
      return [v(-0.21, depth), v(top - 0.17, depth), v(top, 0.14), v(top - 0.07, -0.38), v(-0.21, -0.43)]
    }
    let prev = section(0)
    for (let i = 1; i <= n; i++) {
      const next = section(i)
      const repeat = line.length / n / 2.5
      for (let j = 0; j < 4; j++) {
        const low = j === 0 ? 0.38 : 1,
          high = j === 3 ? 0.39 : 1.13
        const offset = (i - 1) * repeat
        main.face(prev[j], next[j], next[j + 1], prev[j + 1], 0x71944b, finish.privet, repeat, offset, low, high)
      }
      const reach = 0.08 + rand() * 0.15
      const tip = (p: V): V => [p[0], p[1] + reach, p[2]]
      main.spray(prev[2], next[2], tip(next[2]), tip(prev[2]), 0x779746, i % 2)
      for (const end of [prev, next]) {
        if ((end === prev && i === 1) || (end === next && i === n)) {
          main.face(end[0], end[4], end[3], end[1], 0x698847, finish.privet, 0.35, 0, 0.4)
          main.face(end[1], end[3], end[2], end[2], 0x779c4e, finish.privet, 0.35)
        }
      }
      prev = next
    }
  }

  function fence(a: Point, b: Point, kind: 'mesh' | 'grille' | 'blocks') {
    const wire = kind === 'mesh',
      white = kind === 'grille'
    const line = boundary(a, b, wire ? 0.19 : 0.235)
    const { ux, uz } = line
    const n = Math.ceil(line.length / (wire ? 2.57 : white ? 2.95 : 2.9))
    const width = line.length / n
    const sill = wire ? 0.06 : white ? 0.62 : 0.74
    const head = wire ? 1.95 : white ? 2.03 : 2.09
    const tint = wire ? green : white ? iron : peach
    const point = (i: number) => {
      const p = line.at(i * width)
      return { ...p, y: ground(p.x, p.z) }
    }
    for (let i = 0; i <= n; i++) {
      const { x, y, z } = point(i)
      const post = wire ? 0.067 : white && i === 0 ? 0.66 : white ? 0.31 : 0.36
      main.box(x, y + head / 2, z, post, head + 0.29, post, tint, ux, uz)
      if (wire) {
        for (const h of [0.24, 0.97, 1.78, 2.08]) main.box(x, y + h, z, 0.095, 0.043, 0.089, 0x19382e, ux, uz)
      } else {
        main.box(x, y + head + 0.15, z, post + 0.077, 0.08, post + 0.077, white ? 0xb6a997 : 0xf0c6ac, ux, uz)
        if (white) {
          const corners = [-1, 1, 1, -1].map((s, k): V => {
            const q = line.at(i * width + (s * post) / 2, ((k < 2 ? -1 : 1) * post) / 2)
            return [q.x, y + head + 0.19, q.z]
          })
          for (let j = 0; j < 4; j++) {
            const peak: V = [x, y + head + 0.19 + post * 0.43, z]
            main.quad(corners[j], corners[(j + 1) % 4], peak, peak, lime)
          }
        }
      }
      if (i === n) break
      const end = point(i + 1)
      const v = (t: number, h: number, offset = 0): V => {
        const p = line.at((i + t) * width, offset)
        return [p.x, mix(y, end.y, t) + h, p.z]
      }
      if (!wire) {
        for (const d of [-0.118, 0.118])
          main.face(v(0, -0.2, d), v(1, -0.2, d), v(1, sill, d), v(0, sill, d), tint, finish.lime, 1, 0, 0.62)
        const cap = white ? 0xd8cbb5 : peach
        main.quad(v(0, sill, 0.12), v(1, sill, 0.12), v(1, sill, -0.12), v(0, sill, -0.12), cap)
      }
      screens.panel(kind, v(0, sill), v(1, sill), v(1, head), v(0, head), tint)
      if (wire) {
        for (const h of [0.16, 1.8]) bar(main, v(0, h), v(1, h), 0.018, green)
      } else if (white) {
        for (const h of [sill, head]) bar(main, v(0, h), v(1, h), 0.046, iron)
      } else {
        // Set a second leaf behind the patterned face to give the piercings depth.
        const d = -0.105
        screens.panel(kind, v(0, sill, d), v(1, sill, d), v(1, head, d), v(0, head, d), 0xb67e66)
        bar(main, v(0, head, -0.07), v(1, head, -0.07), 0.14, peach)
        bar(main, v(0, head, 0.07), v(1, head, 0.07), 0.14, peach)
      }
    }
  }

  const [pier, gate] = privateGate
  fence(pier, lawn[1], 'grille')
  solids.push({ ...pier, r: 0.39 })
  // Face the reader coming from the street. The adjacent gate closes
  // only the private drive, leaving the public passage on its left.
  const y = ground(pier.x, pier.z)
  const front = (u: number, h: number): V => {
    const p = drive.at(-0.341, 1.3 + u)
    return [p.x, y + h, p.z]
  }
  screens.panel('sign', front(-0.283, 1.14), front(0.24, 1.14), front(0.24, 1.84), front(-0.283, 1.84), 0xffffff)
  screens.panel('number', front(0.06, 0.86), front(0.29, 0.86), front(0.29, 1.09), front(0.06, 1.09), 0xffffff)
  boundary(pier, gate, 0.21)
  const gateY = ground(gate.x, gate.z)
  main.box(gate.x, gateY + 1.02, gate.z, 0.38, 2.3, 0.38, lime, drive.ux, drive.uz)
  const g = (t: number, h: number): V => [mix(pier.x, gate.x, t), mix(y, gateY, t) + h, mix(pier.z, gate.z, t)]
  screens.panel('grille', g(0, 0.79), g(1, 0.79), g(1, 2), g(0, 2), iron)
  for (const h of [0.1, 0.79, 2]) bar(main, g(0, h), g(1, h), 0.065, iron)
  for (let j = 0; j < 12; j++) {
    for (const h of [0.1, 0.79]) bar(main, g(j / 14, h), g((j + 3) / 14, 0.89 - h), 0.028, iron)
  }
  hedge(drive.at(0, -1.47), corner(-1.47))
  hedge(corner(-1.47), descent.at(descent.length, -1.47))
  for (let i = 1; i < lawn.length; i++) fence(lawn[i - 1], lawn[i], 'mesh')
  fence(westWall[0], westWall[1], 'blocks')

  const material = finishes()
  const lane = new THREE.Group()
  const courts = courtFrontage(assets, solids, material)
  root.add(lane, courts)
  main.addTo(lane, material, true)
  // Collision-only route checks run without a DOM or texture canvas.
  if (typeof document !== 'undefined') screens.addTo(lane, screenMaterial(), true)
  const grassMaterial = colorMaterial(textures.lawn)
  grassMaterial.polygonOffset = true
  grassMaterial.polygonOffsetFactor = grassMaterial.polygonOffsetUnits = -1
  grass.addTo(lane, grassMaterial)
  root.visible = false
  return {
    root,
    solids,
    update(x, z, _time, range) {
      lane.visible = (x + 470) ** 2 + (z - 1309) ** 2 < (range + 68) ** 2
      courts.visible = (x + 464) ** 2 + (z - 1198) ** 2 < (range + 42) ** 2
      root.visible = lane.visible || courts.visible
    },
  }
}
