import { Group } from 'three'
import { bar, type Solid } from '../heritage/site.ts'
import { clamp, mix, random } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { grassGrid } from './grids.ts'
import { aisle, alongX, alongZ, gate, parkingPoint, pitch, skew } from './parkingSite.ts'

// Ayuntamiento de Marbella photograph and figures via Europa Press, 27 Dec
// 2026. Calle 17 and the chapel stay in place. The new two-metre walks sit
// outside the sunken parking court. Keep the through lane on the road mesh
// for the same surface, tyre contact, rain and lighting as both approaches.
export function createParking({ streets, textures }: Assets): District {
  const root = new Group()
  root.name = 'Guadalmina Baja · Aparcamiento de la Capilla'
  const solids: Solid[] = []
  const paving = new Batch(),
    walk = new Batch(),
    main = new Batch(),
    fine = new Batch()
  const randomTone = random(1726)
  const iron = 0x364844,
    wood = [0x704333, 0x88553b, 0x805139, 0x643d30]

  function height(u: number, v: number) {
    const { x, z } = parkingPoint(u, v)
    return streets.surface(x, z)
  }
  function point(u: number, v: number, h: number): V {
    const { x, z } = parkingPoint(u, v)
    return [x, h, z]
  }
  // The ground triangles use a 5 cm lattice. Sample inside the right side
  // of the vertical kerb even when its survey vertices were rounded.
  function low(u: number, v: number, h = 0.024): V {
    const d = clamp(v - aisle, -7.92, 7.92)
    return point(u, v, height(clamp(u, -17.92, 17.92), aisle + d) + h)
  }
  function high(u: number, v: number, h = 0.034): V {
    const d = v - aisle
    return point(u, v, height(u, aisle + Math.sign(d) * clamp(Math.abs(d), 8.09, 9.79)) + h)
  }
  function box(batch: Batch, u: number, v: number, y: number, w: number, h: number, d: number, tint: number) {
    batch.box(...point(u, v, y), w, h, d, tint, alongX, alongZ)
  }
  function patch(
    batch: Batch,
    at: (u: number, v: number) => V,
    u: number,
    v: number,
    w: number,
    d: number,
    tint: number,
  ) {
    batch.quad(
      at(u - w / 2, v - d / 2),
      at(u + w / 2, v - d / 2),
      at(u + w / 2, v + d / 2),
      at(u - w / 2, v + d / 2),
      tint,
    )
  }

  // Independent strips share vertices along the depth of each bay. Insert
  // the flush courses between them instead of overpainting the grass cells.
  function row(side: number) {
    const marks = [-18]
    for (let i = -6; i <= 6; i++) marks.push(i * pitch - 0.065, i * pitch + 0.065)
    marks.push(18)
    const sections = [3, 3.13, 4.25, 5.5, 6.66, 7.58, 7.87, 8]
    for (let j = 0; j < marks.length - 1; j++) {
      const line = j % 2 === 1
      const passage = !line && Math.abs((marks[j] + marks[j + 1]) / 2 - gate) < 0.01
      const batch = line ? main : passage ? walk : paving
      const cols = line ? 1 : 4
      const tint = line ? 0xd1c9b7 : passage ? 0xe6d8bd : 0xffffff
      for (let k = 0; k < sections.length; k++) {
        const d = sections[k],
          v = aisle + side * d
        for (let i = 0; i <= cols; i++) {
          const edge = (m: number) => (Math.abs(m) === 18 ? m : m + skew * (d - 5.5))
          const u = mix(edge(marks[j]), edge(marks[j + 1]), i / cols)
          const p = low(u, v)
          // Flush apron through the rows, with a short slope into each walk.
          if (passage) p[1] = mix(p[1], high(u, aisle + side * 8)[1], clamp((d - 6.66) / 1.34))
          const shade = 1 - 0.42 * clamp((d - 7.58) / 0.42) - 0.17 * clamp((3.13 - d) / 0.13)
          const wear = !line && !passage && (i === 1 || i === 3) ? 0.9 : 1
          const s = passage ? u * 1.22 : (u + v) * 0.34
          const t = passage ? v * 1.22 : (v - u) * 0.34
          const a = batch.vertex(p, tint, s, t, shade * wear * (0.94 + randomTone() * 0.09) * (passage ? 1.8 : 1))
          if (!i || !k) continue
          const b = a - cols - 1
          if (side > 0) {
            batch.triangle(b - 1, b, a)
            batch.triangle(b - 1, a, a - 1)
          } else {
            batch.triangle(b - 1, a, b)
            batch.triangle(b - 1, a - 1, a)
          }
        }
      }
    }
    for (const m of [-pitch + 0.065, -0.065]) {
      const at = (d: number) => low(m + skew * (d - 5.5), aisle + side * d)
      const vertex = (p: V) => main.vertex(p, 0x998978)
      main.triangle(vertex(at(6.66)), vertex(at(8)), vertex(high(m + skew * 2.5, aisle + side * 8)))
    }
    // Short blocks at the head of each bay. Stop the upstand at the ramp.
    const edge = aisle + side * 8
    const opening = gate + 2.5 * skew
    for (const [left, right] of [
      [-18, opening - pitch / 2 + 0.065],
      [opening + pitch / 2 - 0.065, 18],
    ]) {
      const n = Math.ceil(right - left)
      for (let i = 0; i < n; i++) {
        const x = mix(left, right, i / n),
          z = mix(left, right, (i + 1) / n)
        const tint = [0xcfc5b3, 0xc6bba8, 0xbeb5a7][Math.floor(randomTone() * 3)]
        const head = (u: number) => high(u, edge, 0.045)
        const back = (u: number) => high(u, edge + 0.16 * side, 0.046)
        main.quad(low(x, edge, -0.026), low(z, edge, -0.026), head(z), head(x), tint, 1, 1, 0, 0, 0.45, 0.91)
        main.quad(head(x), head(z), back(z), back(x), tint)
        const joint = (u: number, d: number) => high(u, edge + d * side, 0.05)
        fine.quad(joint(x, 0), joint(x + 0.014, 0), joint(x + 0.014, 0.16), joint(x, 0.16), 0x81776b)
      }
    }
    // Close the short exposed edges at both ends of the walk.
    for (const u of [-18, 18]) {
      const a = high(u, edge),
        b = high(u, edge + side * 2)
      main.quad(a, b, [b[0], b[1] - 0.09, b[2]], [a[0], a[1] - 0.09, a[2]], 0x9a8d79)
    }
    const steps = 48
    for (let k = 0; k <= 4; k++) {
      const d = [8, 8.18, 9, 9.78, 10][k],
        v = aisle + side * d
      for (let i = 0; i <= steps; i++) {
        const u = mix(-18, 18, i / steps)
        const p = high(u, v)
        const shade = (k === 0 || k === 4 ? 1.1 : 1.78) + randomTone() * 0.14
        const a = walk.vertex(p, 0xe1d5bf, u * 1.22, v * 1.22, shade)
        if (i > 0 && k > 0) {
          const b = a - steps - 1
          if (side > 0) {
            walk.triangle(b - 1, b, a)
            walk.triangle(b - 1, a, a - 1)
          } else {
            walk.triangle(b - 1, a, b)
            walk.triangle(b - 1, a - 1, a)
          }
        }
      }
    }
  }
  row(-1)
  row(1)

  // Six bars across the inner carriageway. The existing crossing of Calle
  // 17 is part of roads/survey.ts, further east by the chapel transept.
  const paint = (u: number, v: number) => low(u, v, 0.017)
  for (let i = 0; i < 6; i++) {
    const v = aisle + i - 2.5
    for (let j = -1; j <= 1; j++) patch(main, paint, gate + j * 0.72, v, 0.72, 0.48, j === 0 ? 0xf2eee0 : 0xe8e4da)
  }
  // Motorcycle pocket at the wider north-west end. Low, paired steel
  // hoops, a blue P panel and narrow concrete separators identify the bay.
  const blue = 0x235e94
  const postU = -17.14,
    postV = 22.02,
    base = height(postU, postV)
  box(main, postU, postV, base + 1.16, 0.065, 2.33, 0.065, 0x909892)
  box(main, postU, postV, base + 2.19, 0.51, 0.64, 0.055, 0xeeeade)
  box(main, postU, postV - 0.033, base + 2.19, 0.46, 0.59, 0.019, blue)
  const signFace = (u: number, h: number) => point(postU + u, postV - 0.048, base + 2.29 + h)
  const glyph = (u: number, h: number, w: number, d: number) => patch(fine, signFace, u, h, w, d, 0xf7f6ef)
  glyph(-0.092, 0, 0.058, 0.33)
  glyph(0.026, 0.136, 0.19, 0.057)
  glyph(0.026, -0.014, 0.19, 0.055)
  glyph(0.094, 0.06, 0.055, 0.15)
  // White motorcycle silhouette beneath the P.
  for (const x of [-0.116, 0.116]) {
    const wheel = (j: number, r: number) =>
      signFace(x + r * Math.cos((j * Math.PI) / 4), -0.283 + r * Math.sin((j * Math.PI) / 4))
    for (let j = 0; j < 8; j++)
      fine.quad(wheel(j, 0.032), wheel(j, 0.049), wheel(j + 1, 0.049), wheel(j + 1, 0.032), 0xf7f6ef)
  }
  fine.quad(
    signFace(-0.14, -0.228),
    signFace(0.065, -0.228),
    signFace(0.018, -0.289),
    signFace(-0.064, -0.289),
    0xf7f6ef,
  )
  fine.quad(
    signFace(0.057, -0.194),
    signFace(0.078, -0.194),
    signFace(0.126, -0.284),
    signFace(0.106, -0.284),
    0xf7f6ef,
  )
  solids.push({ ...parkingPoint(postU, postV), r: 0.082 })
  for (const u of [-17.8, -16.86]) {
    const p = (v: number, h: number) => low(u, v, h)
    for (const v of [19.53, 20.95]) bar(main, p(v, 0), p(v, 0.56), 0.044, iron)
    bar(main, p(19.53, 0.56), p(20.95, 0.56), 0.044, iron)
    for (let i = 0; i <= 7; i++) solids.push({ ...parkingPoint(u, 19.53 + 0.203 * i), r: 0.122 })
  }

  // Slatted municipal bins with a dark inset liner, rim and little steel
  // feet. The contact fades out across the pavement around each one.
  function bin(u: number, v: number) {
    const y = height(u, v) + 0.034
    solids.push({ ...parkingPoint(u, v), r: 0.31 })
    const shadow = (a: number, b: number) => high(a, b, 0.042)
    for (const side of [-1, 1]) {
      const at = (x: number, z: number) => shadow(u + side * x, v + side * z)
      fine.quad(at(-0.28, 0.21), at(0.28, 0.21), at(0.43, 0.34), at(-0.43, 0.34), 0xaa967a, 1, 1, 0, 0, 0.52, 1)
      fine.quad(at(0.28, 0.21), at(0.28, -0.21), at(0.43, -0.34), at(0.43, 0.34), 0xaa967a, 1, 1, 0, 0, 0.52, 1)
      box(main, u + side * 0.211, v, y + 0.105, 0.044, 0.215, 0.33, iron)
      box(main, u, v + side * 0.181, y + 0.774, 0.56, 0.045, 0.039, iron)
      box(main, u + side * 0.26, v, y + 0.774, 0.04, 0.045, 0.34, iron)
      for (let i = 0; i < 7; i++) {
        box(fine, u + (i - 3) * 0.077, v + side * 0.177, y + 0.463, 0.067, 0.592, 0.03, wood[i % 4])
        if (i < 4)
          box(fine, u + side * 0.258, v + (i - 1.5) * 0.078, y + 0.463, 0.026, 0.59, 0.069, wood[(i + 1) % 4])
      }
    }
    patch(main, shadow, u, v, 0.56, 0.42, 0x675b4a)
    box(main, u, v, y + 0.453, 0.497, 0.58, 0.332, 0x332f2a)
  }
  bin(7.46, 4.86)
  bin(-13.2, 4.87)
  bin(1.18, 23.02)
  bin(14.29, 22.97)

  // Recessed fence. Keep the see-through bars in the shadow draw. Posts,
  // shoes and rails follow the change in level rather than floating over it.
  function fence(u: number, v: number, endU: number, endV: number) {
    const du = endU - u,
      dv = endV - v
    const length = Math.hypot(du, dv)
    const spans = Math.ceil(length / 2.36)
    const at = (t: number, h: number) => {
      const a = u + du * t,
        b = v + dv * t
      return point(a, b, height(a, b) + h)
    }
    for (let i = du === 0 ? 1 : 0; i <= spans; i++) {
      const t = i / spans
      const x = u + du * t,
        z = v + dv * t
      const y = height(x, z)
      const jamb = Math.abs(Math.abs(x - gate) - 1.36) < 0.01
      const width = jamb ? 0.133 : 0.077
      box(main, x, z, y + 0.636, width, 1.36, width, iron)
      box(fine, x, z, y + 1.33, width + 0.028, 0.034, width + 0.028, 0x526058)
      box(fine, x, z, y + 0.082, width + 0.053, 0.117, width + 0.053, 0x273b37)
      if (i === 0) continue
      const start = (i - 1) / spans
      for (const h of [0.19, 1.108]) bar(main, at(start, h), at(t, h), 0.045, iron)
      const n = Math.round(length / spans / 0.128)
      for (let j = 1; j < n; j++) {
        const s = mix(start, t, j / n),
          half = 0.014 / length
        main.quad(
          at(s - half, 0.098),
          at(s + half, 0.098),
          at(s + half, 1.249),
          at(s - half, 1.249),
          0x394e43,
          1,
          1,
          0,
          0,
          0.62,
          1.2,
        )
      }
    }
    const count = Math.ceil(length / 0.282)
    for (let i = du === 0 ? 1 : 0; i <= count; i++) {
      solids.push({ ...parkingPoint(u + (du * i) / count, v + (dv * i) / count), r: 0.166 })
    }
  }
  for (const side of [-1, 1]) {
    fence(gate + side * 1.36, 23.55, side * 19, 23.55)
    fence(side * 19, 23.55, side * 19, 27)
    const u = gate + side * 1.36
    const y = height(u, 23.55)
    // A pair of leaves folded back along the fence, clear of the path.
    const leaf = (t: number, h: number) => point(u + side * t, 23.43 - 0.19 * t, y + h)
    for (const h of [0.32, 1.05]) {
      box(fine, u, 23.47, y + h, 0.165, 0.075, 0.05, 0xa89470)
      bar(main, leaf(0, h), leaf(1.26, h), 0.046, iron)
    }
    bar(main, leaf(1.26, 0.12), leaf(1.26, 1.21), 0.06, iron)
    for (let j = 1; j < 10; j++) {
      const x = j * 0.126
      main.quad(
        leaf(x - 0.016, 0.15),
        leaf(x + 0.016, 0.15),
        leaf(x + 0.016, 1.18),
        leaf(x - 0.016, 1.18),
        0x456054,
      )
    }
    for (let i = 1; i <= 5; i++)
      solids.push({ ...parkingPoint(u + side * i * 0.252, 23.43 - 0.19 * i * 0.252), r: 0.15 })
  }

  // Storm-water grates cast into the margins of the new asphalt.
  for (const u of [-13.35, 11.4]) {
    for (const side of [-1, 1]) {
      const v = aisle + side * 2.77
      patch(main, paint, u, v, 0.71, 0.34, 0x4b4b45)
      for (let i = -5; i <= 5; i++) {
        patch(fine, (x, z) => low(x, z, 0.023), u + i * 0.057, v, 0.029, 0.242, 0x242522)
      }
    }
  }
  const plain = colorMaterial()
  const pavingMaterial = colorMaterial(grassGrid()),
    walkMaterial = colorMaterial(textures?.stone)
  paving.addTo(root, pavingMaterial)
  walk.addTo(root, walkMaterial)
  main.addTo(root, plain, true)
  const detailMesh = fine.addTo(root, plain)!
  root.visible = false
  const centre = parkingPoint(0, aisle)
  function update(
    x: number,
    z: number,
    _time: number,
    range: number,
    _evening: boolean,
    detail: number,
    wet = false,
  ) {
    const d2 = (x - centre.x) ** 2 + (z - centre.z) ** 2
    root.visible = d2 < (range + 26) ** 2
    detailMesh.visible = d2 < (detail + 26) ** 2
    if (root.visible) {
      pavingMaterial.color.setScalar(wet ? 0.67 : 1)
      walkMaterial.color.setScalar(wet ? 0.77 : 1)
    }
  }
  return { root, solids, update }
}
