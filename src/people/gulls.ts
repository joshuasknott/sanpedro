import * as THREE from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { colours, Model } from './mesh.ts'
import type { Cast } from './mesh.ts'
import { shorebirds } from './shorebirds.ts'

const plumage = colours(0xf4f3ed, 0x9da7ae, 0x393d43, 0xe0ad53)
function gull() {
  const m = new Model(1)
  m.oval(0, 0, [0, 0, 0.015], 0.087, 0.083, 0.223, 9)
  m.oval(0, 0, [0, 0.044, -0.178], 0.06, 0.064, 0.095)
  m.tube(0, 3, [0, 0.037, -0.246], [0, 0.025, -0.331], 0.019, 0.006, 5)
  m.form(
    0,
    0,
    [
      [-0.002, 0.11, 0.11, 0.204],
      [0.022, 0.096, 0.127, 0.206],
    ],
    7,
  )
  wings(m)
  return m.finish()
}

function wings(m: Model) {
  for (let i = 0; i < 2; i++) {
    const sign = i ? 1 : -1,
      joint = 1 + i * 2
    // A gull's long primaries sweep aft from the wrist, with dark tips
    // and a small pale mirror. Both faces have camber, even in a glide.
    let prev: number[] = []
    function section(bone: number, x: number, lead: number, trail: number, y: number, tint: number) {
      const mid = lead + (trail - lead) * 0.36,
        h = 0.088 * (trail - lead)
      const next = [
        [lead, y],
        [mid, y + h],
        [trail, y - 0.007],
        [mid, y - h * 0.42],
      ].map(([z, a], k) => m.vertex([sign * x, a, z], bone, k === 3 && tint === 1 ? 0 : tint))
      if (prev.length)
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4
          if (sign === 1) m.quad(prev[j], next[j], next[k], prev[k])
          else m.quad(prev[k], next[k], next[j], prev[j])
        }
      prev = next
    }
    section(joint, 0, -0.097, 0.124, 0, 1)
    section(joint, 0.187, -0.09, 0.129, 0.012, 1)
    section(joint, 0.355, -0.165, 0.021, 0, 1)
    section(joint + 1, 0.107, -0.142, 0.03, 0, 1)
    section(joint + 1, 0.213, -0.082, 0.057, -0.013, 2)
    section(joint + 1, 0.29, 0.006, 0.079, -0.027, 2)
    section(joint + 1, 0.307, 0.041, 0.083, -0.03, 0)
    section(joint + 1, 0.329, 0.099, 0.098, -0.032, 2)
  }
}

export function gulls(cast: Cast, s: Streets) {
  const mesh = cast.add(gull(), 'Gaviotas', false)
  const shore = shorebirds(cast, s, wings)
  const rand = random(39450)
  const flocks = [-1860, -1540, -1340, -1110, -703, -270, 101, 338, 600, 860, 1090].map((x) => {
    const coast = s.shore(x)
    const tangent = (s.shore(x + 45) - s.shore(x - 45)) / 90
    return { x, z: coast + 24, theta: Math.atan(tangent), y: 8 + rand() * 11, n: 2 + Math.floor(rand() * 3) }
  })
  for (const [x, z] of [
    [-1460, 1620],
    [-1350, 1910],
    [-258, -92],
    [81, 411],
    [115, -390],
  ]) {
    flocks.push({ x, z, theta: rand() * Math.PI, y: s.height(x, z) + 25 + rand() * 8, n: 2 })
  }
  const birds = flocks.flatMap((f) =>
    Array.from({ length: f.n }, () => ({
      f,
      radius: 65 + rand() * 49,
      phase: rand() * 0.77,
      h: rand() * 5,
      speed: 0.078 + rand() * 0.018,
      span: 0.89 + rand() * 0.25,
      seed: rand() * 213,
    })),
  )
  const matrix = new THREE.Matrix4(),
    euler = new THREE.Euler()
  const dimensions = new THREE.Vector3()
  return (x: number, z: number, t: number, range: number) => {
    for (const b of birds) {
      const { f, radius, phase, h, speed, span, seed } = b
      if ((f.x - x) ** 2 + (f.z - z) ** 2 > (range + 130) ** 2) continue
      const angle = speed * t + phase + f.x,
        along = radius * Math.sin(angle),
        out = 38 * Math.cos(angle)
      const u = Math.cos(f.theta),
        v = Math.sin(f.theta)
      const px = f.x + u * along - v * out,
        pz = f.z + v * along + u * out
      if ((px - x) ** 2 + (pz - z) ** 2 > range * range) continue
      const flap = clamp(3 * (Math.sin(t * 0.86 + seed) - 0.49))
      const beat = (t * (3.1 + phase * 0.25) + seed) * TAU
      const py =
        f.y +
        h +
        2.15 * Math.sin(angle * 2 + phase) +
        0.43 * Math.sin(t * 0.77 + seed) +
        flap * 0.069 * Math.cos(beat)
      const yaw = Math.atan2(-radius * Math.cos(angle), 38 * Math.sin(angle)) - f.theta
      const bank = 0.18 + 0.43 * Math.sin(angle) ** 4 + 0.128 * Math.sin(t * 0.51 + seed)
      matrix.makeRotationFromEuler(euler.set(0.045 * Math.cos(2 * angle + phase), yaw, bank, 'YXZ'))
      matrix.scale(dimensions.setScalar(span)).setPosition(px, py, pz)
      if (!cast.start(mesh, matrix, plumage)) continue
      cast.joint(0, matrix.identity())
      for (let i = 0; i < 2; i++) {
        const d = i ? 1 : -1,
          shoulder = 0.154 + 0.62 * flap * Math.sin(beat)
        const tip = -0.146 + flap * 0.87 * Math.sin(beat - 1.02)
        cast.joint(1 + 2 * i, matrix.makeRotationZ(d * shoulder).setPosition(0.045 * d, 0.018, 0))
        cast.joint(
          2 + 2 * i,
          matrix
            .makeRotationZ(d * tip)
            .setPosition(d * (0.045 + 0.355 * Math.cos(shoulder)), 0.018 + 0.355 * Math.sin(shoulder), 0),
        )
      }
    }
    shore(x, z, t, range)
  }
}
