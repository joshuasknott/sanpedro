import * as THREE from 'three'
import { mix } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import { overpassPlan, type Section } from './overpass-walk.ts'

const concrete = 0xd7d1c3,
  soffit = 0x9b988e,
  kerb = 0xeee6d4,
  iron = 0x37555a,
  enamel = 0x507478,
  zinc = 0xabc1bb,
  joint = 0x545651

function at(p: Section, side: number, h: number): V {
  return [p.x + side * p.nx, p.y + h, p.z + side * p.nz]
}

// Extrude a band between matching cross sections. The same mitres close
// the slab, kerbs and both rails, even around the very short return.
function band(batch: Batch, a: Section, b: Section, u: number, w: number, h: number, depth: number, tint: number) {
  const l = u - w / 2,
    r = u + w / 2,
    y = h - depth
  batch.quad(at(a, r, h), at(b, r, h), at(b, l, h), at(a, l, h), tint)
  batch.quad(at(a, l, y), at(b, l, y), at(b, r, y), at(a, r, y), tint)
  batch.quad(at(a, r, y), at(b, r, y), at(b, r, h), at(a, r, h), tint, 1, 1, 0, 0, 0.8)
  batch.quad(at(b, l, y), at(a, l, y), at(a, l, h), at(b, l, h), tint, 1, 1, 0, 0, 0.8)
}

export function overpass(surface: (x: number, z: number) => number, material: THREE.Material) {
  const { line, panels, piers } = overpassPlan(surface)
  const root = new THREE.Group()
  root.name = 'Pasarela de Guadalmina · A-7'
  const body = new Batch(),
    detail = new Batch()
  const first = panels[0].start,
    last = panels.at(-1)!.end

  for (const { start: a, end: b, span, dx, dz, length } of panels) {
    band(body, a, b, 0, 2, 0, 0.28, concrete)
    band(body, a, b, 0, 1.29, -0.28, 0.26, soffit)
    for (const side of [-1, 1]) {
      // Stepped fascia, raised kerb and a recessed drip line.
      band(body, a, b, side * 0.94, 0.12, 0.115, 0.115, kerb)
      band(body, a, b, side * 0.82, 0.18, -0.28, 0.065, soffit)
      if (span) {
        const cx = (a.x + b.x) / 2 - side * dz * 0.46,
          cz = (a.z + b.z) / 2 + side * dx * 0.46
        body.box(cx, a.y - 0.735, cz, length, 0.39, 0.23, soffit, dx, dz)
        body.box(cx, a.y - 0.9725, cz, length, 0.085, 0.39, concrete, dx, dz, true)
      }
      const rail = side * 0.94
      band(body, a, b, rail, 0.066, 0.245, 0.051, iron)
      band(body, a, b, rail, 0.088, 1.23, 0.073, enamel)
      band(detail, a, b, rail, 0.065, 1.241, 0.011, zinc)
      band(detail, a, b, side * 0.89, 0.059, 0.945, 0.052, iron)

      // Count bays along each edge independently. Inner and outer edges
      // differ in length by nearly four metres at the switchback.
      const [x, , z] = at(a, rail, 0),
        [xx, , zz] = at(b, rail, 0)
      const run = Math.hypot(xx - x, zz - z)
      const bays = Math.ceil(run / 1.76)
      for (let j = 0; j < bays; j++) {
        const t = j / bays,
          px = mix(x, xx, t),
          pz = mix(z, zz, t),
          y = mix(a.y, b.y, t)
        if (j > 0 || a !== first) {
          body.box(px, y + 0.63, pz, 0.077, 1.1, 0.082, iron, dx, dz)
          detail.box(px, y + 0.132, pz, 0.15, 0.034, 0.12, enamel, dx, dz)
        }
        // Thin vertical pickets are double-sided ribbons in the near batch.
        const count = Math.ceil(run / bays / 0.145)
        for (let k = 1; k < count; k++) {
          const u = (j + k / count) / bays,
            cx = mix(x, xx, u),
            cz = mix(z, zz, u),
            h = mix(a.y, b.y, u)
          const tip = (d: number, v: number): V => [cx + d * dx, h + v, cz + d * dz]
          detail.quad(tip(-0.011, 0.24), tip(0.011, 0.24), tip(0.011, 1.16), tip(-0.011, 1.16), enamel)
        }
      }
    }
    // Contraction cuts in the walking surface and elastomer expansion
    // joints with galvanised nosings at the foot of each landing.
    const cuts = Math.ceil(length / 2.6)
    for (let j = 1; j < cuts; j++) {
      const t = j / cuts
      detail.box(mix(a.x, b.x, t), mix(a.y, b.y, t) + 0.003, mix(a.z, b.z, t), 0.024, 0.008, 1.76, 0x948f85, dx, dz)
    }
    if (a.y !== b.y) {
      for (const p of [a, b]) {
        if (p === first || p === last || (p === b && piers.includes(p))) continue
        detail.box(p.x, p.y + 0.003, p.z, 0.09, 0.018, 1.76, joint, dx, dz)
        for (const t of [-0.055, 0.055])
          detail.box(p.x + t * dx, p.y + 0.007, p.z + t * dz, 0.022, 0.02, 1.76, zinc, dx, dz)
      }
    }
  }

  for (const p of piers) {
    const { x, y, z, nx, nz } = p
    const ground = surface(x, z)
    const head = y - (p.bearing ? 1.015 : 0.54)
    if (head < ground + 0.9) {
      body.cylinder(x, ground - 0.25, z, 0.46, 0.42, head - ground + 0.36, 12, soffit)
      continue
    }
    body.cylinder(x, ground - 0.23, z, 0.45, 0.43, 0.48, 12, soffit)
    body.cylinder(x, ground + 0.25, z, 0.335, 0.31, head - 0.85 - ground, 12, concrete, false)
    body.cylinder(x, head - 0.6, z, 0.31, 0.49, 0.31, 12, concrete, false)
    body.box(x, head - 0.19, z, 1.53, 0.24, 0.97, concrete, nx, nz, true)
    for (const v of [-0.46, 0.46]) body.box(x + v * nx, head - 0.035, z + v * nz, 0.29, 0.09, 0.47, joint, nx, nz)
  }

  // Follow the pavement all the way to the ground route. The inland end
  // flares towards Calle 19B, the southern one runs into the park path.
  for (const north of [true, false]) {
    const p = north ? first : last
    const q = north ? line[0] : line.at(-1)!
    const tile = (t: number, side: number): V => {
      const x = mix(p.x, q.x, t) + side * p.nx,
        z = mix(p.z, q.z, t) + side * p.nz
      return [x, surface(x, z) + 0.021, z]
    }
    for (let i = 0; i < 9; i++) {
      const t = i / 6,
        u = (i + 1) / 6
      const left = north && i >= 4 ? -2.3 : -1
      body.quad(
        tile(t, left),
        tile(u, left),
        tile(u, 1),
        tile(t, 1),
        i === 1 ? 0xcaa16c : i % 2 ? 0xd6cfc0 : concrete,
      )
    }
    body.quad(at(p, -1, -0.28), at(p, 1, -0.28), at(p, 1, 0), at(p, -1, 0), soffit)
    for (const s of [-1, 1]) {
      const [x, y, z] = at(p, s * 0.94, 0)
      body.box(x, y + 0.61, z, 0.11, 1.26, 0.13, iron, p.nz, -p.nx)
      detail.box(x, y + 1.16, z, 0.124, 0.062, 0.14, 0xf3c260, p.nz, -p.nx)
    }
  }
  body.addTo(root, material, true)
  const close = detail.addTo(root, material)!
  return { root, close }
}
