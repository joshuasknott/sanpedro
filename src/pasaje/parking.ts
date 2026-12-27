import { Group, type MeshLambertMaterial } from 'three'
import { finish, Work } from '../estates/finishes.ts'
import { bar, type Solid } from '../heritage/site.ts'
import { mix, random } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { calle3, frontage, pitch, pockets } from './parkingSite.ts'

const wire = 0x38594f,
  cap = 0xd9c6ab

// The three short insets leave the kerb, lamps, two carobs and the whole
// south-side route to the baths on their original terrain. Use the same
// raised surface as the traffic renderer at all four wheel contact points.
export function courtFrontage({ streets, textures }: Assets, solids: Solid[], material: MeshLambertMaterial) {
  const root = new Group()
  root.name = 'Calle 3 · Aparcamiento de las pistas'
  const body = new Work(),
    tar = new Batch()
  const tone = random(1382762082)
  function point(u: number, v: number, h = 0): V {
    const { x, z } = frontage(u, v)
    return [x, streets.surface(x, z) + h, z]
  }
  function run(a: number, b: number, v: number, d: number, colour: number, strip: number, h: number) {
    const n = Math.ceil((b - a) / 1.5),
      m = Math.ceil((d - v) / 1.08)
    for (let i = 0; i < n; i++) {
      const x = mix(a, b, i / n),
        next = mix(a, b, (i + 1) / n)
      for (let j = 0; j < m; j++) {
        const z = mix(v, d, j / m),
          back = mix(v, d, (j + 1) / m)
        body.face(
          point(x, z, h),
          point(next, z, h),
          point(next, back, h),
          point(x, back, h),
          colour,
          strip,
          (next - x) / 2.1,
          x / 2.1,
          j === 0 ? 0.72 : 0.97,
          j === m - 1 ? 0.79 : 1,
        )
      }
    }
  }
  // Narrow strips of repaired tarmac. Shared longitudinal edges carry the
  // worn tyre bands, shallow drainage lip and recessed shadow of the kerb.
  for (const { start, count } of pockets) {
    const rows = [5.2, 5.35, 6.51, 7.84, 9.13, 10.02, 10.32]
    const cols = count * 4
    for (let i = 0; i <= cols; i++) {
      const u = start + (i * pitch) / 4
      for (let j = 0; j < rows.length; j++) {
        const v = rows[j]
        const [x, y, z] = point(u, v, 0.016)
        const edge = i === 0 || i === cols
        const shade = edge ? 0.76 : j === 6 ? 0.49 : j === 0 ? 0.8 : i % 2 ? 0.93 : 1
        const a = tar.vertex([x, y, z], 0xf4f6f9, u * 0.19, v * 0.19, (1.43 + 0.15 * tone()) * shade)
        if (i && j) {
          const b = a - rows.length
          tar.triangle(b - 1, a - 1, a)
          tar.triangle(b - 1, a, b)
        }
      }
    }
    // Interpret the pale ticks by the tyres as short, worn bay markings.
    for (let i = 1; i < count; i++) {
      if ((i + count) % 4 === 0) continue
      const u = start + i * pitch
      const z = 5.42 + tone() * 0.09,
        back = z + 0.28 + tone() * 0.41
      body.quad(
        point(u - 0.039, z, 0.022),
        point(u + 0.039, z, 0.022),
        point(u + 0.039, back, 0.022),
        point(u - 0.039, back, 0.022),
        0xbdbcb1,
      )
    }
  }
  // Tan footway behind the cars. The red clay landings follow the three
  // distinctly coloured breaks in the strip between it and the fences.
  run(8.92, 72.5, 10.32, 12.04, 0xdcceb5, finish.pavers, 0.036)
  run(46.75, 49.75, 5.21, 10.32, 0xd6c5a8, finish.pavers, 0.026)
  for (const [a, b] of [
    [5.6, 13.34],
    [25.98, 33.94],
    [55.1, 66.32],
  ]) {
    run(a, b, 12.04, 15.38, 0xb9735b, finish.pavers, 0.024)
  }
  for (let i = 0; i < 64; i++) {
    const a = 8.92 + i * 0.993,
      b = a + 0.982
    const h = a > 46.7 && b < 50 ? 0.04 : 0.123
    const tint = [0xbfb8a9, 0xb5ae9f, 0xc9c2b0][i % 3]
    const low = (u: number) => point(u, 10.29, -0.028)
    const lip = (u: number) => point(u, 10.29, h - 0.024)
    const top = (u: number) => point(u, 10.33, h)
    const back = (u: number) => point(u, 10.48, h)
    body.face(low(a), low(b), lip(b), lip(a), tint, finish.lime, 0.44, 0, 0.46, 0.9)
    body.quad(lip(a), lip(b), top(b), top(a), cap)
    body.quad(top(a), top(b), back(b), back(a), tint)
    body.quad(back(a), back(b), point(b, 10.48, 0.02), point(a, 10.48, 0.02), 0x978877)
  }

  // PNOA resolves long courts and transverse end-wall shadows. Infer the
  // stepped returns and openings from padel proportions, only along the
  // first bank inside the mapped sports area.
  function boundary(u: number, v: number, x: number, z: number, wall: number, height: number) {
    const length = Math.hypot(x - u, z - v)
    const n = Math.ceil(length / 2.55),
      count = Math.ceil(length / 0.36)
    const du = (x - u) / length,
      dv = (z - v) / length
    const at = (t: number, h: number, offset = 0) =>
      point(mix(u, x, t) - dv * offset, mix(v, z, t) + du * offset, h)
    for (let i = 0; i <= count; i++)
      solids.push({ ...frontage(mix(u, x, i / count), mix(v, z, i / count)), r: 0.21 })
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n
      if (wall) {
        const tint = wall < 1 ? 0xd0bea8 : 0xa7ac8c
        for (const side of [-0.108, 0.108]) {
          body.face(
            at(a, -0.14, side),
            at(b, -0.14, side),
            at(b, wall, side),
            at(a, wall, side),
            tint,
            finish.lime,
            length / n / 2.8,
            i * 0.8,
            0.52,
            1,
          )
        }
        body.quad(at(a, wall, -0.108), at(b, wall, -0.108), at(b, wall, 0.108), at(a, wall, 0.108), cap)
        for (const t of [a, b]) {
          if (t !== 0 && t !== 1) continue
          body.quad(at(t, -0.12, -0.108), at(t, -0.12, 0.108), at(t, wall, 0.108), at(t, wall, -0.108), tint)
        }
      }
      if (height > wall) {
        body.face(at(a, wall), at(b, wall), at(b, height), at(a, height), wire, finish.mesh, length / n / 2.45)
        bar(body, at(a, height), at(b, height), 0.047, wire)
        for (const t of [a, b]) {
          if (t === b && b !== 1) continue
          // The adjoining section already has a post at each corner.
          if (t === 0 && v === z) continue
          const [px, py, pz] = at(t, wall)
          body.box(px, py + (height - wall) / 2, pz, 0.071, height - wall + 0.14, 0.071, wire, calle3.ux, calle3.uz)
        }
      }
    }
  }
  for (const start of [0.57, 20.9]) {
    const end = start + 19.35,
      mid = (start + end) / 2
    const front = 15.41,
      back = 25.13
    run(start, end, front, back, 0x99a58c, finish.lime, 0.037)
    for (const u of [start, end]) {
      const sign = u === start ? 1 : -1
      boundary(u, front, u, back, 3, 4)
      for (const v of [front, back]) {
        boundary(u, v, u + sign * 2, v, 3, 4)
        boundary(u + sign * 2, v, u + sign * 4, v, 2, 3)
        boundary(u + sign * 4, v, mid - sign * 1.06, v, 0.1, 3)
      }
    }
    const net = (v: number, h: number) => point(mid, v, 0.887 + 0.045 * ((v - 20.27) / 4.86) ** 2 + h)
    for (let j = 0; j < 8; j++) {
      const a = mix(front, back, j / 8),
        b = mix(front, back, (j + 1) / 8)
      body.face(
        point(mid, a, 0.055),
        point(mid, b, 0.055),
        net(b, -0.047),
        net(a, -0.047),
        0x263a34,
        finish.mesh,
        0.51,
      )
      body.quad(net(a, -0.047), net(b, -0.047), net(b, 0), net(a, 0), 0xe5decb)
    }
    for (let j = 0; j <= 30; j++) solids.push({ ...frontage(mid, mix(front, back, j / 30)), r: 0.18 })
    for (const v of [front, back]) bar(body, point(mid, v, 0), point(mid, v, 1.04), 0.085, wire)
  }
  // Keep the edge low along the open hardstand, clear of the broad clay
  // landing and the view through the bend towards the public passage.
  boundary(41, 15.43, 55.1, 15.26, 0.39, 0.39)
  boundary(66.32, 15.12, 75.7, 15.02, 0.39, 0.39)

  const asphalt = colorMaterial(textures.worn)
  asphalt.polygonOffset = true
  asphalt.polygonOffsetFactor = asphalt.polygonOffsetUnits = -1
  tar.addTo(root, asphalt)
  body.addTo(root, material, true)
  return root
}
