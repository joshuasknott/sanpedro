import * as THREE from 'three'
import type { Streets } from '../world/town.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import type { V } from '../world/batch.ts'

// Pull-offs beside surveyed cart paths. Two at the club, none on the
// pitch-and-putt. Headings measured east towards south, in radians.
const parking = [
  [-1412.53, 1990.52, -2.59],
  [-1534.04, 1922.99, -1.58],
  [-1480.5, 1821.29, 1.09],
  [-1620.74, 1522.25, -1.89],
  [-1706.37, 1193.87, -1.22],
  [-1614.74, -60.73, -1.17],
  [-1597.33, -42.98, 2.82],
  [-1523.82, -98.13, 0.78],
]

const rubber = 0x202426,
  frame = 0x34393b,
  chrome = 0xb3bab9,
  shell = 0x1f5247
const trim = 0xdaa955,
  vinyl = 0xdec9a2,
  lid = 0xf6f1df

// Local +Z is the nose. The whole set shares one indexed cart and one pane.
function buggy() {
  const b = new Batch()
  function rod(from: V, to: V, thickness: number, color: number) {
    const [x, y, z] = from,
      [xx, yy, zz] = to
    const h = thickness * 0.5
    const axis = (px: number, py: number, pz: number) => {
      const s = h / Math.hypot(px, py, pz)
      return [px * s, py * s, pz * s]
    }
    const dx = xx - x,
      dy = yy - y,
      dz = zz - z
    const [u, v, w] = dx || dz ? axis(dz, 0, -dx) : [h, 0, 0]
    const [i, j, k] = axis(dy * w - dz * v, dz * u - dx * w, dx * v - dy * u)
    const ring = (a: V, p: number, q: number): V => [
      a[0] + p * u + q * i,
      a[1] + p * v + q * j,
      a[2] + p * w + q * k,
    ]
    for (const [p, q] of [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      b.quad(ring(from, p, q), ring(from, -q, p), ring(to, -q, p), ring(to, p, q), color)
    }
  }
  // Flared body panels between cross sections [z, half width, sill, top].
  function body(sections: number[][], color: number, bottom = frame) {
    for (let i = 1; i < sections.length; i++) {
      const [z, w, l, y] = sections[i - 1],
        [zz, ww, ll, yy] = sections[i]
      b.quad([-w, y, z], [-ww, yy, zz], [ww, yy, zz], [w, y, z], color)
      b.quad([-w, l, z], [w, l, z], [ww, ll, zz], [-ww, ll, zz], bottom)
      for (const s of [-1, 1]) {
        b.quad([s * w, l, z], [s * ww, ll, zz], [s * ww, yy, zz], [s * w, y, z], color, 1, 1, 0, 0, 0.71)
      }
    }
    for (const [z, w, l, y] of [sections[0], sections[sections.length - 1]]) {
      b.quad([-w, l, z], [w, l, z], [w, y, z], [-w, y, z], color)
    }
  }
  function wheel(x: number, z: number, s: number) {
    const circle = (u: number, r: number, a: number): V => [x + s * u, 0.227 + Math.sin(a) * r, z + Math.cos(a) * r]
    const profile = [
      [-0.103, 0.191],
      [-0.071, 0.227],
      [0.07, 0.227],
      [0.108, 0.191],
      [0.108, 0.127],
      [0.12, 0.102],
      [0.103, 0.045],
      [0.126, 0],
    ]
    for (let j = 0; j < 14; j++) {
      const a = (j * Math.PI) / 7,
        c = ((j + 1) * Math.PI) / 7
      b.triangle(
        b.vertex(circle(-0.103, 0, a), frame),
        b.vertex(circle(-0.103, 0.191, c), frame),
        b.vertex(circle(-0.103, 0.191, a), frame),
      )
      for (let i = 1; i < profile.length; i++) {
        const [dx, r] = profile[i - 1],
          [xx, rr] = profile[i]
        const color = i < 5 ? rubber : i === 6 && j % 2 ? frame : chrome
        if (rr === 0) {
          b.triangle(
            b.vertex(circle(xx, rr, a), color),
            b.vertex(circle(dx, r, a), color),
            b.vertex(circle(dx, r, c), color),
          )
        } else {
          b.quad(circle(dx, r, a), circle(dx, r, c), circle(xx, rr, c), circle(xx, rr, a), color)
        }
      }
    }
  }

  b.box(0, 0.252, 0, 1.04, 0.098, 1.89, rubber, 1, 0, true)
  b.box(0, 0.311, 0.087, 1.135, 0.041, 0.88, frame)
  body(
    [
      [-0.986, 0.479, 0.403, 0.597],
      [-0.92, 0.583, 0.445, 0.667],
      [-0.6, 0.588, 0.46, 0.675],
      [-0.35, 0.574, 0.383, 0.66],
      [-0.307, 0.554, 0.309, 0.653],
    ],
    shell,
  )
  body(
    [
      [0.493, 0.56, 0.32, 0.78],
      [0.626, 0.574, 0.438, 0.802],
      [0.96, 0.59, 0.47, 0.685],
      [1.103, 0.523, 0.417, 0.615],
      [1.142, 0.419, 0.354, 0.54],
    ],
    shell,
  )
  b.box(0, 0.36, 1.119, 1.045, 0.114, 0.131, rubber)
  b.box(0, 0.332, -1.03, 1.09, 0.105, 0.39, rubber)
  b.box(0, 0.47, -0.464, 1.069, 0.306, 0.31, shell)
  body(
    [
      [-0.752, 0.515, 0.645, 0.746],
      [-0.69, 0.558, 0.64, 0.759],
      [-0.291, 0.558, 0.643, 0.757],
      [-0.244, 0.533, 0.65, 0.746],
      [-0.224, 0.502, 0.669, 0.723],
    ],
    vinyl,
    0x9e8a68,
  )
  b.box(0, 0.988, -0.775, 1.086, 0.277, 0.103, vinyl)
  b.box(0, 0.972, -0.838, 1.011, 0.2, 0.025, shell)
  b.box(0, 0.674, 0.51, 1.071, 0.186, 0.125, frame)
  // A single chamfered shell keeps the soffit inside the roof line.
  body(
    [
      [-1.032, 0.497, 1.695, 1.741],
      [-1.003, 0.572, 1.698, 1.772],
      [-0.94, 0.626, 1.7, 1.786],
      [0.746, 0.627, 1.7, 1.786],
      [0.865, 0.582, 1.698, 1.76],
      [0.899, 0.5, 1.69, 1.735],
    ],
    lid,
    0xd0c4aa,
  )
  b.box(0, 1.692, 0.705, 1.159, 0.024, 0.036, frame)
  rod([0, 1.692, 0.701], [0, 1.578, 0.688], 0.026, frame)
  b.box(0, 1.554, 0.686, 0.182, 0.071, 0.036, frame)
  b.box(0, 1.555, 0.665, 0.159, 0.05, 0.006, chrome)

  for (const s of [-1, 1]) {
    wheel(0.485 * s, 0.808, s)
    wheel(0.485 * s, -0.723, s)
    b.box(s * 0.537, 0.354, 0.077, 0.084, 0.046, 0.78, rubber)
    b.box(s * 0.522, 0.382, 0.077, 0.031, 0.012, 0.684, chrome)
    b.box(s * 0.352, 0.552, 1.119, 0.221, 0.086, 0.025, frame)
    b.box(s * 0.352, 0.557, 1.138, 0.195, 0.058, 0.02, 0xfff3c9)
    b.box(s * 0.478, 0.557, 1.122, 0.041, 0.055, 0.032, 0xffa72d)
    b.box(s * 0.449, 0.535, -0.994, 0.113, 0.067, 0.027, 0xac2c25)
    b.box(s * 0.54, 0.92, -0.506, 0.044, 0.046, 0.386, frame)
    b.box(s * 0.54, 0.816, -0.325, 0.04, 0.191, 0.04, frame)
    b.box(s * 0.507, 1.189, -0.78, 0.048, 1.044, 0.05, frame)
    rod([s * 0.53, 0.757, 0.685], [s * 0.545, 1.709, 0.567], 0.047, frame)
    rod([s * 0.523, 1.203, 0.627], [s * 0.523, 1.214, 0.626], 0.045, chrome)
    b.box(s * 0.57, 1.697, -0.083, 0.022, 0.023, 1.69, 0x988e78)
    rod([s * 0.385, 0.98, -1.205], [s * 0.43, 1.038, -0.817], 0.034, frame)
    rod([s * 0.385, 0.98, -1.205], [s * 0.39, 0.649, -0.912], 0.033, frame)
    rod([s * 0.5, 1.65, -0.775], [s * 0.5, 1.65, 0.567], 0.028, frame)
    rod([s * 0.49, 1.65, 0.567], [s * 0.544, 1.65, 0.57], 0.028, frame)
    // Padded carry bags, side pockets, retaining strap and angled irons.
    const x = s * 0.216,
      color = s < 0 ? 0x344761 : 0x853c37
    b.cylinder(x, 0.382, -1.06, 0.13, 0.149, 0.862, 10, color)
    b.cylinder(x, 0.431, -1.06, 0.145, 0.145, 0.072, 10, rubber)
    b.cylinder(x, 1.19, -1.06, 0.159, 0.159, 0.06, 10, vinyl)
    b.cylinder(x, 1.248, -1.06, 0.136, 0.136, 0.006, 10, rubber)
    b.box(x, 0.726, -1.197, 0.203, 0.357, 0.08, color)
    b.box(x, 0.839, -1.241, 0.182, 0.014, 0.01, trim)
    for (let j = -2; j <= 2; j++) {
      const top = 1.39 + 0.045 * Math.abs(j) + 0.042 * ((j + 2) % 2)
      const xx = x + 0.066 * j,
        z = -1.06 + 0.052 * (j % 2)
      rod([x + 0.037 * j, 1.25, z], [xx, top, z - 0.038], 0.013, chrome)
      b.box(xx + 0.021 * s, top, z - 0.038, 0.088, 0.043, 0.037, j === -2 ? rubber : chrome, 0.92, 0.392)
    }
  }
  b.box(0, 0.98, -1.207, 0.781, 0.048, 0.041, rubber)
  for (const s of [-1, 1]) b.box(s * 0.318, 0.98, -1.232, 0.039, 0.056, 0.017, chrome)
  b.box(0, 1.211, 0.63, 1.067, 0.018, 0.016, frame)
  b.box(0, 0.456, 1.146, 0.294, 0.078, 0.025, 0x102321)
  b.box(0, 0.459, 1.16, 0.09, 0.037, 0.018, trim)
  rod([0.271, 0.633, 0.483], [0.271, 0.956, 0.292], 0.046, rubber)
  const rim = (a: number): V => [
    0.271 + 0.149 * Math.cos(a),
    0.956 + 0.077 * Math.sin(a),
    0.292 + 0.128 * Math.sin(a),
  ]
  for (let j = 0; j < 12; j++) {
    rod(rim((j * Math.PI) / 6), rim(((j + 1) * Math.PI) / 6), 0.022, rubber)
    if (j % 4 === 0) rod([0.271, 0.956, 0.292], rim((j * Math.PI) / 6), 0.022, frame)
  }
  return b.build()
}

export function createCarts(streets: Streets, solids: { x: number; z: number; r: number }[]) {
  const root = new THREE.Group()
  const poses = parking.map(([x, z, a]) => {
    const fx = Math.cos(a),
      fz = Math.sin(a)
    const h = (u: number, v: number) => streets.surface(x + u * fz + v * fx, z - u * fx + v * fz)
    const right = new THREE.Vector3(fz, (h(0.49, 0) - h(-0.49, 0)) / 0.98, -fx).normalize()
    const front = new THREE.Vector3(fx, (h(0, 0.81) - h(0, -0.72)) / 1.53, fz).normalize()
    const up = new THREE.Vector3().crossVectors(front, right).normalize()
    right.crossVectors(up, front)
    const y = (h(0.49, 0.81) + h(-0.49, 0.81) + h(0.49, -0.72) + h(-0.49, -0.72)) * 0.25 + 0.007
    for (const d of [-0.64, 0.6]) solids.push({ x: x + fx * d, z: z + fz * d, r: 0.68 })
    return new THREE.Matrix4().makeBasis(right, up, front).setPosition(x, y, z)
  })
  const pane = new THREE.PlaneGeometry(1.025, 0.823)
  pane.rotateX(-0.122)
  pane.translate(0, 1.216, 0.627)
  const glass = new THREE.MeshBasicMaterial({
    color: 0xa3c9ce,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  })
  glass.forceSinglePass = true
  const bodies = new THREE.InstancedMesh(buggy(), colorMaterial(), parking.length)
  const panes = new THREE.InstancedMesh(pane, glass, parking.length)
  bodies.name = 'Guadalmina · carros de golf'
  bodies.castShadow = bodies.receiveShadow = true
  root.add(bodies, panes)
  let previous = -1
  function update(x: number, z: number, distance: number) {
    let mask = 0
    for (let i = 0; i < parking.length; i++) {
      if ((parking[i][0] - x) ** 2 + (parking[i][1] - z) ** 2 < distance ** 2) mask |= 1 << i
    }
    if (mask === previous) return
    previous = mask
    root.visible = !!mask
    let count = 0
    for (let i = 0; i < poses.length; i++) {
      if (!(mask & (1 << i))) continue
      bodies.setMatrixAt(count, poses[i])
      panes.setMatrixAt(count++, poses[i])
    }
    for (const m of [bodies, panes]) {
      m.count = count
      m.instanceMatrix.needsUpdate = true
      m.boundingSphere = null
    }
  }
  return { root, update }
}
