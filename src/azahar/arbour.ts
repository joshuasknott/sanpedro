import { bar, frame, tri, type Frame, type Site } from '../heritage/site.ts'
import type { V } from '../world/batch.ts'
import { emitContact } from './shade.ts'

const enamel = 0xedece4,
  steel = 0x9a9d9b,
  graphite = 0x3e444a

// The little square above the western return has a centre cap and a
// short arm on the lawn side. Its shade is cooler than the pool canvas.
// The shape of the runner and the seating under it are estimates.
function parasol(site: Site, y: number) {
  const { main, fine } = site
  const p = frame(-35.12, 10.46, 0.065)
  const mast = -1.81
  const [x, , z] = p(mast, 0, 0)
  const base = site.ground(x, z)
  main.box(x, base + 0.025, z, 0.53, 0.19, 0.57, 0xc6c4be)
  site.solid(x, z, 0.297)
  const joint = p(mast, y + 2.81, 0)
  bar(main, p(mast, base + 0.119, 0), joint, 0.078, enamel)
  main.box(x, y + 2.34, z, 0.102, 0.16, 0.119, steel, 1, 0, true)
  bar(main, p(mast, y + 2.34, 0), p(-1.24, y + 2.77, 0), 0.044, steel)
  bar(main, joint, p(0, y + 2.7, 0), 0.071, enamel)
  bar(main, p(0, y + 2.73, 0), p(0, y + 2.33, 0), 0.108, steel)
  fine.cylinder(x, base + 0.108, z, 0.097, 0.074, 0.116, 8, steel)
  // A shallow hipped cover. Dip the cloth between the ribs and
  // leave an open seam under the small raised vent at the peak.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a)
    const panel = (u: number, h: number, r: number) => p(r * (c - u * s), y + h, r * (s + u * c))
    const eave = (u: number, d = 0) => panel(u, 2.219 - d - (Math.abs(u) === 0.5 ? 0.068 : 0), 1.49)
    for (let j = 0; j < 4; j++) {
      const u = j * 0.5 - 1,
        v = u + 0.5
      main.quad(
        eave(v),
        eave(u),
        panel(u, 2.54, 0.23),
        panel(v, 2.54, 0.23),
        i % 2 ? 0x969ca2 : 0xa3a7a8,
        1,
        1,
        0,
        0,
        0.89,
        1.16,
      )
      main.quad(eave(u), eave(v), eave(v, 0.048), eave(u, 0.048), 0x858b91, 1, 1, 0, 0, 1, 0.56)
      if (j % 2) continue
      tri(main, panel(u + 1, 2.557, 0.29), panel(u, 2.557, 0.29), p(0, y + 2.656, 0), 0xa5abaf)
      bar(fine, p(0, y + 2.574, 0), eave(u, 0.033), 0.023, 0xd2d1c7)
      const end = panel(u, 2.445, 0.54)
      fine.quad(p(0, y + 2.347, 0), p(0, y + 2.374, 0), end, [end[0], end[1] - 0.027, end[2]], steel)
    }
  }
}

function bistro(site: Site, y: number) {
  const { main, fine } = site
  // Pale landing flush with the end wall. Set the bottom into the
  // falling turf, leaving a clear strip along the sliding window.
  // Pitch the outer course down to the grass. Keep even the downhill
  // edge within a few centimetres of the surveyed ground underfoot.
  const slab = (u: number, v: number, h = 0): V => [u, y + h + Math.min(u + 35.8, 0) * 0.081, v]
  for (const [a, b] of [
    [-36.6, -35.8],
    [-35.8, -33.4],
  ]) {
    main.quad(slab(a, 7.8), slab(a, 10.96), slab(b, 10.96), slab(b, 7.8), 0xd9d2c5)
    for (const v of [7.8, 10.96]) main.quad(slab(a, v, -0.13), slab(b, v, -0.13), slab(b, v), slab(a, v), 0xb3a899)
    for (const v of [8.59, 9.38, 10.17])
      fine.quad(
        slab(a, v, 0.003),
        slab(a, v + 0.008, 0.003),
        slab(b, v + 0.008, 0.003),
        slab(b, v, 0.003),
        0xbdb5a7,
      )
  }
  for (const u of [-36.6, -33.4])
    main.quad(slab(u, 7.8, -0.13), slab(u, 10.96, -0.13), slab(u, 10.96), slab(u, 7.8), 0xb3a899)
  for (const u of [-35.8, -35, -34.2])
    fine.quad(
      slab(u, 7.8, 0.002),
      slab(u, 10.95, 0.002),
      slab(u + 0.009, 10.95, 0.002),
      slab(u + 0.009, 7.8, 0.002),
      0xbdb5a7,
    )
  const x = -35.02,
    z = 10.02
  const p = frame(x, z, 0)
  emitContact(site, (u, h, d) => p(u, h + y, d), 1.21, 1.03, 0.32)
  main.cylinder(x, y - 0.007, z, 0.264, 0.212, 0.054, 10, graphite)
  main.cylinder(x, y + 0.044, z, 0.045, 0.039, 0.668, 8, steel, false)
  main.box(x, y + 0.724, z, 0.706, 0.041, 0.652, 0xe7e4d9, 1, 0, true)
  site.solid(x, z, 0.333)
  for (const side of [-1, 1]) {
    const cx = x + side * 0.762,
      cz = z + (side < 0 ? 0.048 : -0.061)
    const chair = frame(cx, cz, side * 1.32)
    const q: Frame = (u, h, d) => chair(u, y + h, d)
    emitContact(
      site,
      (u, h, d) => {
        const [a, , b] = q(u, h, d)
        return slab(a, b, h)
      },
      0.96,
      0.93,
      0.31,
    )
    site.solid(cx, cz, 0.316)
    // Folding chairs with dark canvas between the two narrow X frames.
    for (const u of [-0.253, 0.253]) {
      bar(main, q(u, -0.036, -0.23), q(u, 0.447, 0.215), 0.026, steel)
      bar(main, q(u, -0.036, 0.23), q(u, 0.459, -0.201), 0.026, steel)
      bar(main, q(u, 0.4, -0.185), q(u, 0.862, -0.29), 0.028, steel)
      bar(fine, q(u, 0.44, 0.146), q(u, 0.621, 0.159), 0.024, steel)
      bar(fine, q(u, 0.62, 0.174), q(u, 0.62, -0.246), 0.033, graphite)
    }
    for (const s of [-1, 1]) {
      const u = 0.251 * s
      main.quad(q(u, 0.449, -0.21), q(u, 0.449, 0.219), q(0, 0.418, 0.219), q(0, 0.418, -0.21), 0x434749)
      main.quad(q(u, 0.517, -0.215), q(u, 0.852, -0.291), q(0, 0.852, -0.311), q(0, 0.517, -0.235), graphite)
    }
    bar(main, q(-0.26, 0.437, 0.21), q(0.26, 0.437, 0.21), 0.032, graphite)
    bar(main, q(-0.264, 0.854, -0.29), q(0.264, 0.854, -0.29), 0.029, graphite)
  }
}

// The lawn falls about 16 cm along each bed. Follow it at the feet
// and use a single tilted frame for the sling, hinge and raised back.
function recliner(site: Site, x: number, z: number, turn: number, rake: number, tint: number) {
  const { main, fine } = site
  const place = frame(x, z, turn)
  const soil = (d: number) => {
    const [u, , v] = place(0, 0, d)
    return site.ground(u, v)
  }
  const rear = soil(-0.8),
    front = soil(0.8)
  const soilLevel = (front + rear) / 2,
    slope = (front - rear) / 1.6
  const p: Frame = (u, h, d) => place(u, soilLevel + slope * d + h, d)
  const hinge = -0.29
  const back = (u: number, t: number, h = 0) => {
    const d = hinge - t * Math.cos(rake) + h * Math.sin(rake)
    return p(u, 0.347 + t * Math.sin(rake) + h * Math.cos(rake), d)
  }
  for (const d of [-0.62, 0, 0.65]) {
    const [a, , b] = p(0, 0, d)
    site.solid(a, b, 0.36)
  }
  emitContact(
    site,
    (u, h, d) => {
      const [a, , b] = p(u, h, d)
      return [a, site.ground(a, b) + h + 0.006, b]
    },
    1.13,
    2.41,
    0.38,
  )
  for (const u of [-0.345, 0.345]) {
    for (const d of [-0.76, 0.79]) {
      const [a, , b] = p(u, 0, d)
      bar(main, [a, site.ground(a, b) - 0.032, b], p(u, 0.248, d), 0.044, enamel)
    }
    bar(main, p(u, 0.255, -0.935), p(u, 0.255, 0.98), 0.053, enamel)
    bar(main, back(u, 0, -0.077), back(u, 0.701, -0.077), 0.042, enamel)
    bar(main, p(u, 0.255, -0.827), back(u, 0.427, -0.08), 0.027, steel)
  }
  for (const d of [-0.909, 0.952]) bar(main, p(-0.34, 0.25, d), p(0.34, 0.25, d), 0.041, enamel)
  // Rolled side seams and alternating lit and shaded channels across
  // the head section. Keep the same off-white fabric as the deck pair.
  const panel = (at: (u: number, d: number, h: number) => V, length: number, n: number) => {
    for (const u of [-0.326, 0.326]) {
      main.quad(at(u, 0, -0.084), at(u, length, -0.084), at(u, length, 0), at(u, 0, 0), tint, 1, 1, 0, 0, 0.42, 1)
      bar(fine, at(u, 0, -0.003), at(u, length, -0.003), 0.014, enamel)
    }
    main.quad(
      at(-0.326, length, -0.084),
      at(0.326, length, -0.084),
      at(0.326, length, 0),
      at(-0.326, length, 0),
      tint,
      1,
      1,
      0,
      0,
      0.58,
      1,
    )
    main.quad(
      at(-0.326, 0, -0.084),
      at(0.326, 0, -0.084),
      at(0.326, length, -0.084),
      at(-0.326, length, -0.084),
      0xb5b3a6,
    )
    const edge = (s: number, i: number) => at(s * 0.326, (length * i) / n, 0)
    for (let i = 0; i < n; i++)
      main.quad(
        edge(-1, i),
        edge(1, i),
        edge(1, i + 1),
        edge(-1, i + 1),
        tint,
        1,
        1,
        0,
        0,
        i % 2 ? 1 : 0.8,
        i % 2 ? 0.8 : 1,
      )
  }
  panel((u, d, h) => p(u, 0.347 + h, hinge + d), 1.25, 6)
  panel(back, 0.698, 10)
  // Fine transverse straps tie the back to the metal rails.
  for (const d of [0.113, 0.356, 0.593])
    fine.quad(
      back(-0.34, d, -0.086),
      back(0.34, d, -0.086),
      back(0.34, d + 0.039, -0.086),
      back(-0.34, d + 0.039, -0.086),
      enamel,
    )
}

export function arbour(site: Site) {
  const y = site.ground(-35.02, 10.02) + 0.014
  parasol(site, y)
  bistro(site, y)
  // A second, close-spaced pair just inside the west hedge, with the
  // foot ends turned slightly towards the south end of the long pool.
  recliner(site, -37.24, 17.36, -1.456, 0.327, 0xe9e8df)
  recliner(site, -37.296, 18.31, -1.403, 0.413, 0xe1e1d9)
  const x = -37.87,
    z = 16.56,
    h = site.ground(x, z)
  site.solid(x, z, 0.291)
  site.main.box(x, h + 0.386, z, 0.545, 0.045, 0.513, enamel, 1, 0, true)
  for (const a of [-0.235, 0.235])
    for (const b of [-0.22, 0.22])
      bar(site.main, [x + a, site.ground(x + a, z + b) - 0.023, z + b], [x + a, h + 0.38, z + b], 0.034, enamel)
  for (let j = 0; j < 5; j++)
    site.fine.box(x, h + 0.413, z + (j - 2) * 0.084, 0.46, 0.013, 0.079, j % 2 ? 0xa87a4f : 0xbd9061)
}
