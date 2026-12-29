import { DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { Group } from 'three'
import { axles } from './body.ts'
import { Batch, mix, sides, sum, tau } from './geometry.ts'
import type { V } from './geometry.ts'

type Ring = [radius: number, depth: number, color: number]
const radial = (r: number, x: number, t: number): V => [x, r * Math.cos(t * tau), r * Math.sin(t * tau)]

/** The same tooling is used on both axles. Depth is measured from the hub plane
 * outwards. Profiles run from the inboard bead, over the tread, to the face. */
function lathe(batch: Batch, rings: Ring[], n = 48) {
  batch.grid(
    n,
    rings.length - 1,
    (u, v) => {
      const [r, x] = rings[Math.round(v * (rings.length - 1))]
      return radial(r, x, u)
    },
    false,
    (_, v) => rings[Math.round(v * (rings.length - 1))][2],
    true,
  )
}

function tyre() {
  const rubber = new Batch()
  // Scrubbed tread and raised mouldings catch more light than the recessed
  // bead. Keep this variation on the existing rings so it is stable at speed.
  const tread = 0x383837,
    side = 0x2b2b2c,
    bead = 0x19191a,
    ridge = 0x3a3a39
  lathe(
    rubber,
    [
      [0.221, -0.091, bead],
      [0.268, -0.116, side],
      [0.302, -0.11, side],
      [0.32, -0.096, tread],
      [0.3264, -0.079, tread],
      [0.3264, 0.079, tread],
      [0.32, 0.096, tread],
      [0.307, 0.107, side],
      [0.297, 0.111, side],
      [0.292, 0.114, ridge],
      [0.286, 0.114, side],
      [0.266, 0.116, side],
      [0.255, 0.115, side],
      [0.251, 0.116, ridge],
      [0.247, 0.114, side],
      [0.238, 0.112, side],
      [0.229, 0.105, bead],
      [0.218, 0.104, bead],
    ],
    48,
  )
  // Moulded-in shoulder sipes and circumferential channels, visible on lock.
  for (const x of [-0.058, 0, 0.058]) {
    lathe(
      rubber,
      [
        [0.327, x - 0.004, bead],
        [0.327, x + 0.004, bead],
      ],
      48,
    )
  }
  for (let i = 0; i < 48; i++) {
    rubber.grid(
      1,
      3,
      (u, v) => {
        const [r, d] = [
          [0.327, 0.039],
          [0.327, 0.079],
          [0.3208, 0.096],
          [0.306, 0.108],
        ][Math.round(v * 3)]
        return radial(r, d, (i + 0.16 * u + 0.48 * v) / 48)
      },
      false,
      0x111215,
    )
  }
  return rubber.build()
}

function rim() {
  const metal = new Batch()
  const silver = 0xc1c5c8,
    glint = 0xf4f1eb,
    shadow = 0x44474c,
    dark = 0x1a1a1e
  lathe(
    metal,
    [
      [0.209, 0.087, shadow],
      [0.206, -0.105, dark],
      [0.227, -0.104, shadow],
      [0.23, 0.103, shadow],
      [0.229, 0.112, silver],
      [0.226, 0.114, glint],
      [0.219, 0.113, silver],
      [0.215, 0.106, silver],
      [0.213, 0.088, shadow],
      [0.206, 0.086, shadow],
    ],
    48,
  )
  // Vented disc, hat and concentric turned edges.
  lathe(
    metal,
    [
      [0.001, 0.024, dark],
      [0.171, 0.024, shadow],
      [0.171, 0.039, shadow],
      [0.168, 0.041, 0xaaa9a3],
      [0.104, 0.041, 0x777572],
      [0.092, 0.046, shadow],
      [0.081, 0.069, 0x363638],
      [0.015, 0.069, dark],
    ],
    40,
  )
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 3; j++) {
      const p = radial(0.118 + j * 0.019, 0.042, i / 18 + j * 0.007)
      metal.grid(5, 1, (u, v) => sum(p, radial(0.0042 * v, 0, u)), true, dark, true)
    }
  }
  // Five forged, split spokes with a radiused shoulder and a recessed hub.
  const blade = [
    [-1, -0.028],
    [-1, -0.006],
    [-0.79, 0],
    [0.55, 0.002],
    [1, -0.004],
    [1, -0.026],
  ]
  for (let i = 0; i < 5; i++) {
    const azimuth = i / 5
    for (const fork of sides) {
      metal.grid(
        blade.length - 1,
        5,
        (u, v) => {
          const [w, d] = blade[Math.round(u * (blade.length - 1))]
          const r = mix(0.046, 0.218, v)
          const x = 0.086 + 0.026 * Math.sin(v * 2.48) - 0.004 * v
          const separation = (0.009 + 0.034 * v * v) * fork
          const halfWidth = 0.0105 + 0.004 * v ** 4 - 0.003 * Math.sin(v * Math.PI)
          return radial(r, x + d, azimuth + (w * halfWidth + separation) / (r * tau) + 0.013 * v)
        },
        true,
        (u) => (u === 0 || u === 1 ? shadow : u < 0.3 ? glint : silver),
      )
    }
    const bolt = radial(0.045, 0.096, azimuth + 0.1)
    metal.grid(10, 1, (u, v) => sum(bolt, radial(0.012 * v, 0, u)), true, dark, true)
    metal.grid(6, 1, (u, v) => sum(bolt, radial(0.0075 * v, 0.004 - 0.003 * v, u)), true, silver, true)
  }
  lathe(
    metal,
    [
      [0.063, 0.061, shadow],
      [0.065, 0.082, shadow],
      [0.057, 0.094, silver],
      [0.029, 0.095, silver],
      [0.028, 0.095, dark],
      [0.026, 0.096, dark],
      [0.025, 0.101, glint],
      [0.021, 0.102, shadow],
      [0.0, 0.102, 0x303338],
    ],
    28,
  )
  return metal.build()
}

function caliper() {
  const block = new Batch()
  block.oval([0.034, 0, 0.16], [0.036, 0.089, 0.031], 0xc18432, 0.54, 12, 8, ([x, y, z]) => [
    x,
    y,
    z - y * y * 2.75,
  ])
  for (const k of sides) {
    block.oval([0.067, k * 0.045, 0.153], [0.004, 0.023, 0.023], 0xb57327, 0.8, 8, 4)
  }
  return block.build()
}

export function wheelGeometry() {
  return { tyre: tyre(), rim: rim(), caliper: caliper() }
}

export function wheels(parent: Group, geometry: ReturnType<typeof wheelGeometry>) {
  const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75 })
  const rubber = new MeshStandardMaterial({ vertexColors: true, roughness: 0.71 })
  const ceramic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.32 })
  const tyres = new InstancedMesh(geometry.tyre, rubber, 4)
  const rims = new InstancedMesh(geometry.rim, metal, 4)
  const calipers = new InstancedMesh(geometry.caliper, ceramic, 4)
  tyres.name = 'Tyres'
  rims.name = 'Alloys and discs'
  calipers.name = 'Calipers'
  for (const mesh of [tyres, rims, calipers]) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.receiveShadow = true
    parent.add(mesh)
  }
  const transform = new Object3D()
  const spin = [0, 0]
  let lastYaw: number | undefined
  let lastReplay: number | undefined
  // Suspension settles even at rest. Remember values, since the player
  // reuses the same four offsets from frame to frame.
  const lastTravel = [0, 0, 0, 0]
  return (distance: number, yaw: number, travel?: readonly number[], replayDistance?: number) => {
    let moved = yaw !== lastYaw
    for (let i = 0; i < 4; i++) {
      const offset = travel?.[i] ?? 0
      if (Math.abs(offset - lastTravel[i]) > 1e-6) {
        lastTravel[i] = offset
        moved = true
      }
    }
    if (!distance && !moved && lastReplay === replayDistance) return
    lastReplay = replayDistance
    let i = 0
    for (let axle = 0; axle < axles.length; axle++) {
      const a = axles[axle]
      // Reviewing a race never turns the parked result's wheels.
      if (replayDistance === undefined) spin[axle] = (spin[axle] - distance / a.radius) % tau
      const phase = replayDistance === undefined ? spin[axle] : (-replayDistance / a.radius) % tau
      for (const side of sides) {
        // Turn left-hand wheels around instead of using a negative instance
        // scale. Spin about each local axle before applying the steering yaw.
        transform.position.set(a.halfTrack * side, a.radius + lastTravel[i], a.z)
        transform.scale.set(a.width / 0.232, a.radius / 0.327, a.radius / 0.327)
        const angle = (axle === 0 ? yaw : 0) + (side < 0 ? Math.PI : 0)
        if (moved) {
          transform.rotation.set(a.z * side > 0 ? Math.PI : 0, angle, 0, 'YXZ')
          transform.updateMatrix()
          calipers.setMatrixAt(i, transform.matrix)
        }
        transform.rotation.set(phase * side, angle, 0, 'YXZ')
        transform.updateMatrix()
        rims.setMatrixAt(i, transform.matrix)
        tyres.setMatrixAt(i++, transform.matrix)
      }
    }
    rims.instanceMatrix.needsUpdate = true
    tyres.instanceMatrix.needsUpdate = true
    if (moved) calipers.instanceMatrix.needsUpdate = true
    lastYaw = yaw
  }
}
