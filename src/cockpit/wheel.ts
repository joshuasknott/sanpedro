import * as THREE from 'three'
import { aft, arc, sides, tau } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'
import { Trim, frame, lathe, offset, pad, seam, stitches } from './trim.ts'
import type { Frame } from './trim.ts'
import { print } from './printing.ts'
import type { Labels } from './printing.ts'

const tilt = -0.35
const centre: V = [0, -0.272, -0.508]
const column = frame(...centre, tilt)

function rim(t: Trim) {
  // Elliptical section with a swell by each thumb and shallow finger scallops
  // on the back. Angles are measured around the wheel, then around the hide.
  function grip(a: number, b: number, lift = 0): V {
    const thumb = Math.exp(-(((Math.sin(a) - 0.265) / 0.139) ** 2))
    const finger = 0.0013 * Math.cos(a * 36) * Math.max(0, -Math.sin(b))
    const side = Math.min(1, Math.abs(Math.cos(a)) ** 6 * 1.5)
    const r = 0.171 - 0.0028 * thumb + (0.0187 + 0.002 * side + 0.004 * thumb + lift) * Math.cos(b)
    return [r * Math.cos(a), r * Math.sin(a), (0.021 + 0.002 * side + finger + lift) * Math.sin(b)]
  }
  t.hide.grid(
    20,
    120,
    (u, v) => grip(v * tau, u * tau),
    true,
    (u, v) => (Math.abs(Math.cos(v * tau)) > 0.84 ? 0x2b2929 : u > 0.37 && u < 0.45 ? 0x1d1919 : 0x353235),
    true,
  )
  for (const b of [2.22, 2.48]) {
    stitches(t.thread, (a) => grip(a * tau, b, 0.0005), 166, 0.00085, 0xbf8958)
  }
  t.resin.tube((u) => grip(u * tau, 2.35, 0.00025), 100, 0.00064, 0x0d0c0d, 4, true)
  for (const a of [-0.62, 0.62, Math.PI - 0.62, Math.PI + 0.62, Math.PI / 2 - 0.044, Math.PI / 2 + 0.044]) {
    t.resin.tube((u) => grip(a, u * tau, 0.00055), 20, 0.00078, 0x121113, 4, true)
  }
  // The centre stripe turns with the rim, including at full steering lock.
  t.hide.grid(20, 4, (u, v) => grip(Math.PI / 2 + 0.085 * (v - 0.5), u * tau, 0.00082), true, 0xc28c57, true)
  for (const s of sides)
    for (let i = -15; i <= 15; i++)
      for (let j = -3; j <= 3; j++) {
        const a = (s > 0 ? 0 : Math.PI) + (i + 0.5 * (j & 1)) * 0.035
        const b = 1.32 + j * 0.216
        t.resin.grid(1, 1, (u, v) => grip(a + 0.0105 * (u - 0.5), b + 0.09 * (v - 0.5), 0.0004), false, 0x111114)
      }
}

function spokes(t: Trim) {
  for (const angle of [-0.098, Math.PI + 0.098, -Math.PI / 2]) {
    // Two flanges around an open slot. The edges turn under into the slot,
    // and the metal dishes away from the driver towards the rim.
    const point: Frame = (x, y, z) => [
      x * Math.cos(angle) - y * Math.sin(angle),
      y * Math.cos(angle) + x * Math.sin(angle),
      z + 0.018 - 0.022 * ((x - 0.04) / 0.127) ** 1.45,
    ]
    const at = (u: number, v: number, z: number): V => {
      const x = 0.04 + 0.126 * u,
        outer = 0.018 + 0.012 * (2 * u - 1) ** 2
      const slot = Math.sqrt(Math.max(0, 1 - ((u - 0.51) / 0.292) ** 6)) * 0.006
      return point(x, Math.sign(v) * (slot + (outer - slot) * (Math.abs(v) - 1)), z)
    }
    for (const s of sides) {
      t.alloy.grid(24, 2, (u, v) => at(u, (1 + v) * s, 0.0015 * Math.sin(v * Math.PI)), aft, 0x9e9a91)
      t.alloy.grid(24, 1, (u, v) => at(u, s, -0.005 * v), s < 0, 0x393737)
      t.alloy.grid(12, 1, (u, v) => at(u, s * 2, -0.005 * v), s > 0, 0x3d3c3d)
    }
    pad(t.hide, (x, y, z) => point(x + 0.149, y, z + 0.011), 0.029, 0.057, 0.024, 0.011, 0x2a292c, 0.005)
  }
  const hub = frame(0, 0, 0)
  lathe(
    t.hide,
    hub,
    [
      [0.055, -0.021],
      [0.056, 0.012],
      [0.055, 0.023],
      [0.051, 0.032],
      [0.045, 0.033],
      [0.043, 0.03],
      [0, 0.03],
    ],
    0x2a292b,
    56,
  )
  seam(t.resin, offset(hub, 0, 0, 0.033), 0.047, 0x101012)
  lathe(
    t.alloy,
    hub,
    [
      [0.044, 0.03],
      [0.042, 0.035],
      [0.029, 0.035],
      [0.028, 0.032],
    ],
    0x716d64,
    56,
  )
  for (let i = 0; i < 6; i++) {
    const [x, y] = arc((i + 0.5) / 6)
    const bolt = frame(x * 0.036, y * 0.036, 0.035)
    lathe(
      t.alloy,
      bolt,
      [
        [0.0045, 0],
        [0.0038, 0.0018],
        [0.002, 0.0018],
        [0.0016, 0],
      ],
      0xd5cebf,
      12,
    )
    lathe(
      t.resin,
      bolt,
      [
        [0.0019, 0.0014],
        [0, 0.0014],
      ],
      0x101013,
      6,
    )
  }
  lathe(
    t.resin,
    hub,
    [
      [0.028, 0.03],
      [0.028, 0.036],
      [0.025, 0.041],
      [0, 0.043],
    ],
    0x151518,
    48,
  )
  seam(t.alloy, frame(0, 0, 0.0415), 0.024, 0xbb9d70)
  // An original pair of polished sails over a curved sheer line.
  for (const s of sides) {
    t.alloy.grid(
      6,
      1,
      (u, v) => [
        s * (0.001 + u * v * (s > 0 ? 0.011 : 0.014)),
        (s < 0 ? 0.016 : 0.011) * (1 - v) - 0.006 * v,
        0.0437 + 0.0008 * Math.sin(Math.PI * u),
      ],
      aft,
      0xe5cb95,
    )
  }
  t.alloy.tube((u) => [(u - 0.5) * 0.033, -0.008 - Math.sin(u * Math.PI) * 0.002, 0.0436], 10, 0.0011, 0xddc79b)
}

export function steering(root: THREE.Group, trim: Trim, labels: Labels, skin: THREE.MeshStandardMaterial) {
  const axis = new THREE.Group(),
    wheel = new THREE.Group()
  axis.position.set(...centre)
  axis.rotation.x = tilt
  axis.add(wheel)
  root.add(axis)
  wheel.name = 'Steering wheel'
  const moving = new Trim()
  rim(moving)
  spokes(moving)
  moving.mount(wheel, skin, 'Steering wheel')
  // The stalks and telescoping shroud stay fixed to the column.
  lathe(
    trim.resin,
    column,
    [
      [0.048, -0.235],
      [0.051, -0.105],
      [0.049, -0.09],
      [0.047, -0.09],
      [0.046, -0.024],
      [0, -0.024],
    ],
    0x1c1d22,
  )
  for (const s of sides) {
    const end = column(0.207 * s, 0.025, -0.087)
    trim.resin.tube(
      (u) => column(s * (0.035 + 0.17 * u), 0.025 * u ** 1.5, -0.122 + u * 0.035),
      8,
      0.009,
      0x13151a,
      10,
    )
    const handle = frame(...end, tilt, -s * 0.26)
    pad(trim.resin, handle, 0.096, 0.033, 0.03, 0.009, 0x343435, 0.004)
    labels.add(offset(handle, -s * 0.006, 0, 0.0005), 0.032, 0.015, s < 0 ? print.arrows : print.wipers)
    for (let k = 0; k < 6; k++) {
      pad(
        trim.resin,
        offset(handle, s * (0.021 + k * 0.0036), 0, 0.0012),
        0.0018,
        0.029,
        0.005,
        0.0007,
        k === 0 ? 0xbcae99 : 0x17171a,
      )
    }
  }
  return wheel
}
