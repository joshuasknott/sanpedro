import * as THREE from 'three'
import { clamp, damp, ease, heading, mix, TAU, turn } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { colours, Model, type Cast } from './mesh.ts'

// Winter plumage, with a dark ear spot behind the eye and a fine red bill.
const plumage = colours(0xf4f3ed, 0xa5afb8, 0x30343b, 0xa7432a, 0x151615, 0x686563)
function standingGull(wings: (m: Model) => void) {
  const m = new Model(1)
  m.oval(0, 0, [0, 0, 0.008], 0.088, 0.088, 0.197, 10)
  m.oval(0, 1, [0, 0.048, 0.045], 0.079, 0.048, 0.173)
  m.form(
    0,
    0,
    [
      [0, 0.073, 0.117, 0.176],
      [0.023, 0.069, 0.12, 0.178],
    ],
    8,
  )
  wings(m)
  // Pivot at the breast. The neck reaches forward as the bill dips.
  m.tube(5, 0, [0, -0.008, 0.031], [0, 0.042, -0.113], 0.067, 0.05, 9)
  m.oval(5, 0, [0, 0.042, -0.115], 0.055, 0.058, 0.069, 10)
  m.tube(5, 3, [0, 0.03, -0.166], [0, 0.024, -0.219], 0.014, 0.007)
  m.tube(5, 2, [0, 0.024, -0.219], [0, 0.019, -0.231], 0.007, 0.002)
  for (const d of [-1, 1]) {
    m.oval(5, 5, [d * 0.052, 0.05, -0.098], 0.005, 0.014, 0.013, 6)
    m.oval(5, 4, [d * 0.048, 0.055, -0.145], 0.007, 0.008, 0.008, 6)
    const x = d * 0.036
    m.tube(6, 3, [x, -0.05, 0], [x, -0.118, 0.034], 0.009, 0.006)
    m.tube(6, 3, [x, -0.118, 0.034], [x, -0.19, 0.003], 0.006, 0.004)
    m.form(
      6,
      3,
      [
        [-0.198, 0.023, 0.034, -0.02, 0.66, 0, x],
        [-0.187, 0.007, 0.01, 0, 1, 0, x],
      ],
      5,
    )
  }
  return m.finish()
}

// Paired resting sites along the upper edge of the wet sand. Even fully
// constructive interference in waves.ts tops out at 0.382 m here.
const sites = [
  // x, shore offset, alternate x and offset, individual phase
  [-1466.8, 4.9, -1475.6, 5.6, 0.13],
  [-1468.2, 5.45, -1477.3, 5.9, 0.52],
  [-1469.4, 5.7, -1478.6, 5.75, 0.94],
  [-1110.7, 5.95, -1125.3, 5.8, 0.29],
  [-1112.3, 5.72, -1127.5, 5.6, 0.78],
]

export function shorebirds(cast: Cast, s: Streets, wings: (m: Model) => void) {
  const mesh = cast.add(standingGull(wings), 'Gaviotas de orilla', true)
  const hit = { kind: 0 }
  function perch(x: number, offset: number) {
    const z = s.shore(x) - offset
    const y = s.index?.sample(x, z, hit)
    if (y === undefined || hit.kind !== 9 || y < 0.39) return
    return { x, y, z }
  }
  const birds = sites.flatMap(([x, depth, xx, other, seed]) => {
    const a = perch(x, depth),
      b = perch(xx, other)
    if (!a || !b) return []
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    return [
      {
        pair: [a, b],
        seed,
        length,
        duration: length / (6.1 + seed * 0.64),
        rest: heading(b.x - a.x, b.z - a.z) + (seed - 0.5) * 0.85,
        start: Infinity,
        at: 0,
        alert: 0,
        divert: Infinity,
        airborne: 0,
      },
    ]
  })
  const root = new THREE.Matrix4(),
    joint = new THREE.Matrix4(),
    body = new THREE.Matrix4()
  const euler = new THREE.Euler(),
    size = new THREE.Vector3(),
    wrist = new THREE.Vector3()
  let last = -Infinity
  return (x: number, z: number, t: number, range: number) => {
    const dt = t - last
    last = t
    for (const bird of birds) {
      const { pair, seed, length, duration, rest } = bird
      // Camera cuts never simulate a path across the intervening beach.
      const distant = (pair[0].x - x) ** 2 + (pair[0].z - z) ** 2 > 66 ** 2
      if (dt < 0 || (dt > 0 && distant)) {
        bird.start = Infinity
        bird.at = bird.alert = 0
        bird.divert = Infinity
        bird.airborne = 0
      }
      if (distant) continue
      if (dt > 0) {
        if (t >= bird.start + duration) {
          bird.at = 1 - bird.at
          const end = bird.start + duration
          bird.airborne = ease((end - bird.divert) / 0.55)
          bird.start = bird.divert < Infinity ? end : Infinity
          bird.divert = Infinity
        }
        const a = pair[bird.at],
          b = pair[1 - bird.at]
        const distance = Math.hypot(a.x - x, a.z - z)
        if (bird.start === Infinity && distance < 4.6 + 0.7 * seed) {
          bird.start = t + 0.12 + (bird.at ? seed : 1 - seed) * 0.42
        }
        bird.alert = damp(bird.alert, t < bird.start ? ease((10 - distance) / 4) : 0, 10, dt)
        // If the walker cuts across the landing point, fly through the
        // turn and come back around instead of touching down at their feet.
        if (t >= bird.start + duration * 0.5 && Math.hypot(b.x - x, b.z - z) < 6.5) {
          bird.divert = Math.min(bird.divert, t)
        }
      }
      const a = pair[bird.at],
        b = pair[1 - bird.at]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const u = clamp((t - bird.start) / duration)
      const arc = Math.sin(Math.PI * u),
        along = (1 - Math.cos(Math.PI * u)) * 0.5
      const bend = (5.3 - seed * 3.1) / length
      const px = mix(a.x, b.x, along) + dz * bend * arc,
        pz = mix(a.z, b.z, along) - dx * bend * arc
      if ((px - x) ** 2 + (pz - z) ** 2 > Math.min(range, 46) ** 2) continue
      const lift = mix(arc, 1, u < 0.5 ? bird.airborne : ease((t - bird.divert) / 0.55))
      const spread = ease(lift * 5)
      const beat = TAU * (3.7 + seed * 0.57) * u * duration + 0.7
      const flap = 1 - 0.84 * ease((lift - 0.68) * 4)
      const scale = 0.78 + 0.085 * seed
      const py = mix(a.y, b.y, along) + scale * 0.194 + lift * (1.83 + seed * 0.62 + flap * 0.048 * Math.cos(beat))
      const tangent = 2 * bend * Math.cos(Math.PI * u)
      const yaw = rest + ease(lift * 2.2) * turn(heading(dx * arc + dz * tangent, dz * arc - dx * tangent) - rest)
      root.makeRotationY(yaw).scale(size.setScalar(scale)).setPosition(px, py, pz)
      if (!cast.start(mesh, root, plumage, 0)) continue

      const phase = t * (1.18 + seed * 0.38) + seed * 19
      const peck = ease((Math.sin(phase) - 0.85) / 0.15) * (1 - bird.alert) * (1 - spread)
      const pitch = -0.28 * peck + spread * (0.22 - 0.15 * arc)
      body.makeRotationFromEuler(euler.set(pitch, 0, -0.22 * arc))
      cast.joint(0, body)
      const look = (0.33 * Math.sin(phase * 1.7) + 0.16 * Math.cos(phase * 0.77)) * (1 - peck) * (1 - spread)
      joint.makeRotationFromEuler(euler.set(0.34 + 0.29 * bird.alert - 1.26 * peck - 0.38 * spread, look, 0, 'YXZ'))
      cast.joint(5, joint.setPosition(0, 0.045, -0.119).premultiply(body))
      cast.joint(6, joint.makeRotationX(-1.38 * spread))
      // Sweep and roll the same cambered feathers onto the back. Compute
      // the wrist from the posed upper wing so the primaries stay attached.
      const shoulder = 0.18 + 0.7 * flap * Math.sin(beat)
      const tip = -0.09 + 0.96 * flap * Math.sin(beat - 1.02)
      const folded = 1 - spread
      size.set(1 - 0.41 * folded, 1, 1 - 0.51 * folded)
      for (let d = -1; d <= 1; d += 2) {
        joint.makeRotationFromEuler(euler.set(-1.33 * folded, -d * 1.58 * folded, d * shoulder * spread, 'YXZ'))
        joint.scale(size).setPosition(d * (0.045 + 0.03 * folded), 0.018, -0.111 * folded)
        wrist.set(d * 0.355, 0, 0).applyMatrix4(joint)
        cast.joint(d < 0 ? 1 : 3, joint.premultiply(body))
        joint.makeRotationFromEuler(euler.set(-1.33 * folded, -d * 1.78 * folded, d * tip * spread, 'YXZ'))
        cast.joint(d < 0 ? 2 : 4, joint.scale(size).setPosition(wrist).premultiply(body))
      }
    }
  }
}
