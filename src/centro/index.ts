import * as THREE from 'three'
import { edges } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { shopSheet, paints } from './atlas.ts'
import { overpass } from './overpass.ts'

// Clockwise town rings, keyed by their first surveyed vertex, independent of
// ordering and filtering of other buildings. Indices are edges from that point.
// Uses follow nearby POIs. Individual bays, heights below the roofline, shop
// fittings and the distribution of terraces are architectural interpretations.
interface Block {
  start: number[]
  shops: Record<number, number[]>
  gallery: number[]
  court: number[]
}
const blocks: Block[] = [
  // East of Calle 19, older two-storey shops along 19A. OSM ways 1051327104–106.
  {
    start: [-1293.82, 624.24],
    gallery: [0, 6],
    court: [-1290, 602, 8, 4],
    shops: { 0: [0, 0, 1, 3, 2, 4, 5, 5], 4: [6, 1, 13, 5], 6: [15, 6, 7] },
  },
  {
    start: [-1350.07, 648.94],
    gallery: [0, 1, 2, 3],
    court: [-1334, 626, 16, 6],
    shops: { 0: [9, 9, 7, 8, 7, 11], 1: [8, 1, 6], 2: [6, 15, 1, 5, 5], 3: [5, 4, 13] },
  },
  {
    start: [-1386.75, 665.01],
    gallery: [0, 1, 9],
    court: [-1380, 646, 8, 6],
    shops: { 0: [13, 10, 10, 10], 1: [10, 11, 5, 5], 2: [5, 6], 4: [1, 6], 9: [6, 15] },
  },
  // Three-storey western group on 19B. OSM ways 1051327099, 100, 101.
  {
    start: [-1427.17, 641.32],
    gallery: [0, 6, 7],
    court: [-1443, 664, 15, 15],
    shops: { 0: [12, 12, 13, 14, 14], 3: [14, 15, 1], 6: [15, 6, 0, 0], 7: [0, 6, 18, 13, 12] },
  },
  {
    start: [-1477.96, 658.49],
    gallery: [1, 2, 5, 8],
    court: [-1488, 676, 12, 11],
    shops: { 1: [19], 2: [7, 20, 18], 5: [18, 5], 8: [20, 20, 17, 17], 11: [16, 17, 15] },
  },
  {
    start: [-1512.11, 693.99],
    gallery: [0, 2, 4],
    court: [-1531, 690, 14, 4],
    shops: { 0: [21, 21], 2: [21, 21, 20, 20], 4: [20, 21, 21, 21] },
  },
]

function blockOf(b: number[]) {
  if (b[1] !== 3 || b[2] > -1200 || b[2] < -1560) return
  return blocks.find((s) => s.start[0] === b[2] && s.start[1] === b[3])
}

// Skip generic rendering only. Keep all six entries in Streets and physics.
export function isCentro(b: number[]) {
  return !!blockOf(b)
}

const white = 0xfff9eb,
  trim = 0xe2d7c3,
  iron = 0x303c40,
  stone = 0xb8a28b

function wing(assets: Assets, west: boolean) {
  const { streets } = assets
  const shell = new Batch(),
    faces = new Batch(),
    fine = new Batch(),
    patio = new Batch()
  const solids: { x: number; z: number; r: number }[] = []
  for (const b of streets.data.buildings) {
    const plan = blockOf(b)
    if (!plan || (b[0] === 3) !== west) continue
    const p = b.slice(2),
      [cx, cz, cw, cd] = plan.court
    const market = plan === blocks[5]
    // The low annex shares this exact party wall. Inset its face by 2 cm
    // to avoid coplanar rendering while leaving the survey ring unmodified.
    if (market) {
      p[6] += 0.02
      p[8] += 0.02
    }
    const roof: THREE.Vector2[] = []
    let base = 0
    edges(p, (x, z) => {
      roof.push(new THREE.Vector2(x, z))
      base += streets.surface(x, z)
    })
    base /= roof.length
    const deck = base + 4.28,
      top = deck + 3.94 * (b[0] - 1) + 0.25
    const parapet = top + 0.96
    const angle = west ? -0.19 : -0.413,
      u = Math.cos(angle),
      v = Math.sin(angle)
    const courtyard = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, d]) => new THREE.Vector2(cx + (u * a * cw - v * d * cd) / 2, cz + (v * a * cw + u * d * cd) / 2))
    const tiles = THREE.ShapeUtils.triangulateShape(roof, [courtyard])
    const pts = [...roof, ...courtyard].map((q) => shell.vertex([q.x, top, q.y], west ? 0xece8df : 0xb9b1a5))
    for (const [a, c, d] of tiles) shell.triangle(pts[d], pts[c], pts[a])
    const sill = top - (west ? 3.3 : 1.3)
    shell.box(cx, sill - 0.1, cz, cw, 0.2, cd, west ? 0xad7e64 : 0x807a70, u, v)
    courtyard.forEach((a, j) => {
      const q = courtyard[(j + 1) % 4]
      const w = j % 2 ? cd : cw,
        x = (a.x + q.x) / 2,
        z = (a.y + q.y) / 2
      shell.box(x, (sill + top) / 2, z, w, top - sill + 0.55, 0.22, trim, (q.x - a.x) / w, (q.y - a.y) / w)
    })
    // Rooftop vent house and paired condensers beside the light well.
    const side = cd / 2 + 2.2
    const rx = cx - v * side,
      rz = cz + u * side
    shell.box(rx, top + 1.23, rz, 4.6, 2.46, 2.9, white, u, v)
    shell.box(rx, top + 2.55, rz, 4.92, 0.18, 3.18, trim, u, v, true)
    for (const f of [-1, 1]) {
      shell.box(rx + f * u * 3.54, top + 0.56, rz + f * v * 3.54, 1.3, 1.12, 1.28, 0xbebdb6, u, v)
      fine.cylinder(rx + f * u * 3.54, top + 1.12, rz + f * v * 3.54, 0.49, 0.48, 0.06, 10, iron)
    }

    edges(p, (x, z, xx, zz, idx) => {
      const edge = idx / 2,
        w = Math.hypot(xx - x, zz - z),
        dx = (xx - x) / w,
        dz = (zz - z) / w
      const point = (a: number, y: number, d: number): V => [x + a * dx - d * dz, y, z + a * dz + d * dx]
      const ground = (a: number, d: number) => streets.surface(x + a * dx - d * dz, z + a * dz + d * dx)
      function box(
        mesh: Batch,
        a: number,
        y: number,
        d: number,
        l: number,
        h: number,
        depth: number,
        color: number,
      ) {
        mesh.box(...point(a, y, d), l, h, depth, color, dx, dz, true)
      }
      function solid(a: number, d: number, r: number) {
        const [x, , z] = point(a, 0, d)
        solids.push({ x, z, r })
      }
      function print(id: number, a: number, y: number, d: number, l: number, h: number, side = 0) {
        const pt = (s: number, t: number) => point(a + (side ? 0 : s * l), y + t * h, d - side * s * l)
        const sign = id < 24
        faces.quad(
          pt(-0.5, -0.5),
          pt(0.5, -0.5),
          pt(0.5, 0.5),
          pt(-0.5, 0.5),
          0xffffff,
          ((sign ? 512 : 256) - 6) / 2048,
          ((sign ? 128 : 256) - 6) / 1024,
          (sign ? (id % 4) / 4 : (id - 24) / 8) + 3 / 2048,
          (sign ? 1 - (1 + Math.floor(id / 4)) / 8 : 0) + 3 / 1024,
        )
      }
      const wall = west ? 0xfffcf6 : 0xf7efdc
      shell.quad(
        point(0, base - 2, 0),
        point(w, base - 2, 0),
        point(w, parapet, 0),
        point(0, parapet, 0),
        wall,
        1,
        1,
        0,
        0,
        0.64,
        1,
      )
      box(shell, w / 2, parapet, market && edge === 3 ? -0.17 : 0, w, 0.15, 0.34, white)
      const shops = plan.shops[edge]
      if (!shops) return
      const gallery = plan.gallery.includes(edge)
      const passage = (market && edge === 0) || (plan === blocks[4] && edge === 5)
      const depth = gallery ? (west ? 1.72 : 1.25) : 0.29
      const span = w / shops.length
      const main = !west ? edge === 0 : edge === 6 || edge === 8 || edge === 4
      box(shell, w / 2, deck, depth / 2, w, 0.38, depth, white)
      box(shell, w / 2, deck - 0.21, depth - 0.08, w - 0.08, 0.06, 0.14, stone)
      box(shell, w / 2, top, depth * 0.46, w, 0.27, depth * 0.92, white)
      if (main && (plan === blocks[1] || plan === blocks[3] || market)) {
        box(shell, w / 2, top + 0.55, 0.17, 9.3, 1.42, 0.38, white)
        print(west ? 23 : 22, w / 2, top + 0.55, 0.38, 8.92, 1.27)
      }
      // Open gallery, with a continuous rail above the shop fascia.
      if (gallery) {
        for (const h of [0.42, 1.23]) box(shell, w / 2, deck + h, depth - 0.12, w, 0.074, 0.08, iron)
        for (let a = 0.2; a < w; a += 1.28) {
          box(fine, a, deck + 0.71, depth - 0.12, 0.046, 1.04, 0.046, iron)
        }
      }
      for (let j = 0; j <= shops.length; j++) {
        const a = 0.32 + (j * (w - 0.64)) / shops.length
        const foot = ground(a, depth - 0.2) - 0.13
        if (gallery) {
          box(shell, a, (foot + deck) / 2, depth - 0.22, 0.39, deck - foot, 0.39, white)
          box(shell, a, foot + 0.36, depth - 0.22, 0.5, 0.72, 0.5, stone)
          box(shell, a, deck - 0.37, depth - 0.22, 0.57, 0.36, 0.58, trim)
          box(shell, a, (deck + top) / 2, depth - 0.38, 0.31, top - deck, 0.3, white)
          solid(a, depth - 0.22, 0.31)
        }
        if (j === shops.length) break
        const id = shops[j],
          color = paints[id],
          m = (j + 0.5) * span
        const y = ground(m, 0),
          width = span - 0.72
        const entry = m + width * 0.22
        // Independent thresholds follow the slope along Calle 19.
        box(shell, m, y + 0.04, 0.083, width + 0.12, 0.42, 0.17, stone)
        const h = deck - y - 1.42
        print(24 + ((id + j) % 5), m, y + h / 2 + 0.16, 0.06, width, h)
        const door = width * 0.25
        for (const s of [-1, 1]) {
          box(fine, entry + (s * door) / 2, y + h / 2 + 0.16, 0.12, 0.066, h, 0.12, iron)
          box(fine, entry + s * 0.095, y + 1.12, 0.196, 0.034, 0.56, 0.16, 0xcbaf81)
        }
        box(shell, m, deck - 0.86, 0.14, width + 0.12, 0.82, 0.28, color)
        print(id, m, deck - 0.86, 0.29, width, 0.79)
        for (let f = 1; f < b[0]; f++) {
          const fy = deck + (f - 1) * 3.94
          const size = (width - 0.62) / 2
          for (const s of [-1, 1]) {
            const k = m + (s * (size + 0.35)) / 2
            print(29 + ((j + f + (s > 0 ? 1 : 0)) % 2), k, fy + 2, 0.047, size, 2.32)
            box(fine, k, fy + 0.79, 0.105, size + 0.16, 0.12, 0.21, trim)
            box(fine, k, fy + 3.19, 0.15, size + 0.19, 0.19, 0.3, white)
          }
          if (f > 1) box(shell, m, fy, 0.14, span, 0.22, 0.28, trim)
        }
        if (!gallery) continue
        // The cloth rolls out from the outer beam. Shadowed valance and a
        // doubled hem are separate strips so stripes wrap the leading edge.
        const cafe = [3, 4, 5, 7, 8, 9, 10, 11, 14, 17].includes(id)
        if (cafe || (id + j) % 3 === 0) {
          const end = depth + (west ? 0.83 : 1.05)
          const lip = deck - 1.05,
            stripes = id === 10 || id % 3 === 0 ? 1 : 15
          const l = span - 1.07
          for (let s = 0; s < stripes; s++) {
            const left = m + l * (s / stripes - 0.5),
              right = left + l / stripes
            const tint = s % 2 ? 0xffedcf : color
            shell.quad(
              point(left, lip, end),
              point(right, lip, end),
              point(right, deck - 0.17, depth - 0.04),
              point(left, deck - 0.17, depth - 0.04),
              tint,
            )
            shell.quad(
              point(left, lip - 0.26, end),
              point(right, lip - 0.26, end),
              point(right, lip, end),
              point(left, lip, end),
              tint,
              1,
              1,
              0,
              0,
              0.76,
              1,
            )
          }
          box(fine, m, lip - 0.245, end, l + 0.04, 0.026, 0.036, trim)
        }
        if (j % 2 === 0 || id === 12) {
          const k = m - width * 0.33,
            d = 0.81
          box(shell, k, deck - 1.32, 0.61, 0.062, 0.068, 1.22, iron)
          box(shell, k, deck - 1.46, d, 0.045, 0.25, 0.045, iron)
          if (id === 12) {
            box(shell, k, deck - 1.86, d, 0.14, 0.75, 0.25, 0x00ba6b)
            box(shell, k, deck - 1.86, d, 0.15, 0.24, 0.74, 0x00ba6b)
          } else {
            box(shell, k, deck - 1.73, d, 0.08, 0.45, 0.88, iron)
            for (const side of [-1, 1]) print(id, k + 0.052 * side, deck - 1.73, d, 0.84, 0.395, side)
          }
        }
        // Terracotta apron. Short spans track the actual triangulated terrain.
        const reach = passage ? 0 : main ? 3.12 : depth + 0.32
        const cols = Math.ceil(span / 2.2),
          rows = Math.ceil(reach / 1.85)
        function paving(c: number, r: number) {
          const a = j * span + (span * c) / cols,
            d = 0.012 + (r * reach) / rows
          return point(a, ground(a, d) + 0.016, d)
        }
        for (let c = 0; c < cols; c++)
          for (let r = 0; r < rows; r++) {
            patio.quad(
              paving(c, r + 1),
              paving(c + 1, r + 1),
              paving(c + 1, r),
              paving(c, r),
              0xffffff,
              250 / 2048,
              250 / 1024,
              1795 / 2048,
              3 / 1024,
              1,
              0.82,
            )
          }
        if (!cafe || !(main || passage) || (plan === blocks[1] && (j === 2 || j === 4))) continue
        // Terrace for two, kept clear of the tree line on 19A.
        const d = passage ? 2.28 : 2.49,
          level = ground(m, d)
        fine.cylinder(...point(m, level, d), 0.23, 0.055, 0.12, 8, iron)
        fine.cylinder(...point(m, level + 0.1, d), 0.048, 0.048, 0.66, 6, iron)
        fine.cylinder(...point(m, level + 0.75, d), 0.395, 0.395, 0.057, 12, 0xf5ebda)
        fine.cylinder(...point(m - 0.17, level + 0.807, d), 0.047, 0.057, 0.103, 7, white)
        box(fine, m + 0.1, level + 0.92, d, 0.045, 0.23, 0.16, color)
        solid(m, d, 0.42)
        for (const s of [-1, 1]) {
          const k = m + s * 0.69,
            seat = ground(k, d) + 0.46
          box(fine, k, seat, d, 0.43, 0.08, 0.48, 0xba8150)
          box(fine, k + 0.19 * s, seat + 0.33, d, 0.055, 0.25, 0.48, 0xa06237)
          for (const side of [-1, 1]) {
            const at = k + side * 0.19,
              hi = side === s ? seat + 0.25 : seat
            const low = ground(at, d) - 0.06
            box(fine, at, (low + hi) / 2, d, 0.037, hi - low, 0.38, iron)
          }
          solid(k, d, 0.32)
        }
      }
    })
  }
  // The west arcade joins both entrances across the pedestrian court. The
  // opposed walls taper slightly, so interpolate both surveyed edges.
  if (west) {
    const a = streets.data.buildings.find((b) => blockOf(b) === blocks[5])
    const b = streets.data.buildings.find((b) => blockOf(b) === blocks[4])
    if (a && b) {
      function tilePoint(i: number, j: number): V {
        const t = i / 12,
          across = j / 4
        const at = (k: number) =>
          (a![2 + k] * (1 - t) + a![4 + k] * t) * (1 - across) + (b![14 + k] * (1 - t) + b![12 + k] * t) * across
        const x = at(0),
          z = at(1)
        return [x, streets.surface(x, z) + 0.016, z]
      }
      for (let i = 0; i < 12; i++)
        for (let j = 0; j < 4; j++) {
          patio.quad(
            tilePoint(i, j + 1),
            tilePoint(i + 1, j + 1),
            tilePoint(i + 1, j),
            tilePoint(i, j),
            j === 1 || j === 2 ? 0xfff5e6 : 0xdabda4,
            250 / 2048,
            250 / 1024,
            1795 / 2048,
            3 / 1024,
          )
        }
    }
  }
  return { shell, faces, fine, patio, solids }
}

export function createCentro(assets: Assets) {
  const root = new THREE.Group()
  root.name = 'Centro Comercial Guadalmina'
  const plain = colorMaterial(),
    print = colorMaterial(shopSheet()),
    tile = colorMaterial(print.map!)
  print.emissiveMap = print.map
  print.emissive.setHex(0xffdaaa)
  const bridge = overpass(assets.streets.surface, plain)
  root.add(bridge.root)
  const solids: { x: number; z: number; r: number }[] = []
  const zones = [false, true].map((west) => {
    const group = new THREE.Group()
    const model = wing(assets, west)
    solids.push(...model.solids)
    model.shell.addTo(group, plain, true)
    model.faces.addTo(group, print)
    const close = model.fine.addTo(group, plain, true)
    const floor = model.patio.addTo(group, tile)
    group.name = west ? 'Calle 19B' : 'Calle 19A'
    root.add(group)
    return { group, close, floor, x: west ? -1489 : -1321, z: west ? 674 : 628 }
  })
  return {
    root,
    solids,
    update(x: number, z: number, _time: number, range: number, evening = false, detail = 100) {
      print.emissiveIntensity = evening ? 0.37 : 0.065
      const d = Math.hypot(x + 1409, z - 715) - 55
      bridge.root.visible = d < range
      bridge.close.visible = d < detail + 30
      for (const zone of zones) {
        const d = Math.hypot(x - zone.x, z - zone.z) - 100
        zone.group.visible = d < range
        if (zone.close) zone.close.visible = d < detail + 28
        if (zone.floor) zone.floor.visible = d < detail + 50
      }
    },
  }
}
