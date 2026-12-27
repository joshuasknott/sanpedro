import * as THREE from 'three'
import { cowl, deck, glassFoot, nose, screenFoot, wing } from '../car/body.ts'
import { Batch, aft, arc, between, mix, sides, sum, up } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'
import { addPane, createMirrors } from './mirrors.ts'
import { finish, frame, pad } from './trim.ts'
import type { Frame, Trim } from './trim.ts'

// Match the exterior's front wings and shut lines. The driver sits 346 mm
// left of the centreline, looking slightly down the bonnet.
function eye([x, y, z]: V): V {
  return [x + 0.346, (y - 1.097) * 0.999 - (z - 0.195) * 0.045, (z - 0.195) * 0.999 + (y - 1.097) * 0.045]
}

export const screenBase = (u: number) => eye(screenFoot(-1, 2 * u - 1))
export const wiperPivots = [0.446, 0.91] as const

function bonnet(paint: Batch, t: Trim) {
  paint.grid(
    36,
    20,
    (u, v) => {
      const s = mix(nose, cowl, v)
      return eye(deck(s, (u * 2 - 1) * glassFoot(s)))
    },
    up,
  )
  for (const side of sides) {
    paint.grid(22, 8, (u, v) => eye(wing(side, mix(nose, cowl, u), v)), up)
    const [x, , z] = screenFoot(-1, side * 0.85)
    t.resin.tube(
      (u) =>
        eye(deck(mix(-2.031, z, u), side * (mix(0.371, Math.abs(x), u) - 0.067 * Math.sin(u * Math.PI)), 0.001)),
      24,
      0.0027,
      0x231b1c,
    )
  }
  t.resin.tube(
    (u) => eye(deck(-2.031 - 0.018 * Math.sin(Math.PI * u), 0.371 * (u * 2 - 1), 0.001)),
    18,
    0.0027,
    0x231b1c,
  )
  t.resin.tube(screenBase, 36, 0.013, 0x101116, 8)
}

// Keep the parked blades in the existing two trim draws. Put their triangles
// first so the live pair can take their place without rebuilding the cabin.
function parkedWipers(t: Trim) {
  const ranges: { geometry: THREE.BufferGeometry; start: number }[] = []
  class Cowl extends Batch {
    private limit = 0
    endWipers() {
      this.limit = this.vertexCount
    }
    override build(smooth = false) {
      const geometry = super.build(smooth)
      const start = geometry.index!.array.findIndex((i) => i >= this.limit)
      ranges.push({ geometry, start })
      return geometry
    }
  }
  const resin = (t.resin = new Cowl())
  const alloy = (t.alloy = new Cowl())
  for (const pivotU of wiperPivots) {
    const start = pivotU - 0.409
    const blade = (u: number) => sum(screenBase(start + u * 0.405), [0, 0.047 - u * 0.022, 0.044 - 0.02 * u])
    const pivot = sum(screenBase(pivotU), [0, 0.008, 0.001])
    const mid = sum(blade(0.5), [0, 0.009, 0])
    t.resin.oval(pivot, [0.015, 0.013, 0.014], 0x141518, 0.64)
    t.resin.tube(blade, 16, 0.0061, 0x101116, 6)
    t.alloy.tube((u) => sum(blade(u), [0, 0.005, 0]), 16, 0.0018, 0x44444a)
    t.resin.tube((u) => sum(between(pivot, mid, u), up, 0.01 * Math.sin(u * Math.PI)), 8, 0.0044, 0x212227, 5)
    t.resin.oval(mid, [0.019, 0.007, 0.01], 0x1c1d20, 0.61)
  }
  resin.endWipers()
  alloy.endWipers()
  return (show: boolean) => {
    for (const { geometry, start } of ranges) geometry.setDrawRange(show ? 0 : start, Infinity)
  }
}

function surround(t: Trim, paint: Batch) {
  for (const side of sides) {
    const left = side < 0
    // The inner liner is a tapered oval, bounded by separate window seals.
    const post = (u: number, v: number): V => {
      const [a, b] = arc(u, 0.71)
      const x = left ? mix(-0.399, -0.294, v) : mix(1.072, 0.955, v)
      return [
        x + a * (0.036 - 0.007 * v + 0.025 * (1 - v) ** 8),
        -0.313 + 0.559 * v - b * 0.024,
        mix(left ? -0.919 : -1.045, -0.311, v) - Math.sin(v * Math.PI) * 0.054 + b * 0.019,
      ]
    }
    t.hide.grid(14, 18, post, true, (u, v) => (v < 0.08 ? 0x262429 : u < 0.28 ? 0x464347 : 0x37353a), true)
    for (const edge of [0, 0.5]) {
      t.resin.tube((v) => post(edge, v), 20, 0.0105, 0x101116, 7)
      paint.tube((v) => sum(post(edge, v), [edge ? -0.009 : 0.009, 0.005, -0.004]), 20, 0.005, 0xffffff, 6)
    }
    t.resin.tube((v) => post(left ? 0.12 : 0.38, v), 16, 0.0017, 0x1a191b, 5)
    const sill = (u: number): V => [0.346 + side * (0.761 - 0.018 * u), -0.279 - 0.025 * u, -0.96 + 0.83 * u]
    t.hide.grid(
      18,
      5,
      (u, v) => sum(sill(u), [-side * 0.044, -0.43, 0], v),
      [-side, 0, 0],
      (_, v) => (v > 0.1 && v < 0.65 ? 0x643d2e : 0x211c1c),
    )
    t.hide.tube(sill, 12, 0.036, 0x302e31, 12)
    t.resin.tube((u) => sum(sill(u), [0.012 * side, 0.032, 0]), 12, 0.009, 0x121215, 6)
    t.alloy.tube((u) => sum(sill(u), [-0.026 * side, -0.036, 0]), 12, 0.004, 0x978777, 6)
    const pull = frame(...sum(sill(0.43), [-0.04 * side, -0.094, 0]), 0, -side * 1.44)
    pad(t.resin, pull, 0.189, 0.076, 0.042, 0.025, 0x18171a)
    pad(t.alloy, (x, y, z) => pull(x, y + x * side * 0.09, z + 0.016), 0.144, 0.028, 0.019, 0.012, 0xbba993)
    t.resin.grid(
      10,
      2,
      (u, v) => between(post(left ? 0.5 : 0, 0.22 * u), sill(0.23 * u), v),
      [-side, 0, 0],
      0x19191d,
    )
  }
  const roof = (u: number): V => [
    mix(-0.321, 0.988, u),
    0.227 + 0.031 * Math.sin(Math.PI * u),
    -0.352 - 0.071 * Math.sin(Math.PI * u),
  ]
  t.hide.grid(24, 4, (u, v) => sum(roof(u), [0, 0.088, 0.21], v), [0, -1, 0], 0x222127)
  t.resin.tube(roof, 24, 0.013, 0x14151a, 8)
}

function mirrors(t: Trim, paint: Batch, glass: Batch) {
  const uv: number[] = []
  function housing(f: Frame, w: number, h: number, side: number) {
    const door = side !== 0
    const shell = (u: number, r: number, z: number): V => {
      const [x, y] = arc(u, door ? 0.64 : 0.38)
      return f(x * w * r, (y * h + (door ? x * 0.005 : 0)) * r, z)
    }
    const body = door ? paint : t.resin
    body.grid(
      40,
      7,
      (u, v) => shell(u, Math.sin(v * 1.66), -(door ? 0.098 : 0.037) * Math.cos((v * Math.PI) / 2)),
      [0, 0, -1],
      door ? 0xffffff : 0x27282b,
      true,
    )
    t.resin.grid(
      40,
      3,
      (u, v) => shell(u, mix(1, 0.853, v), 0.007 * Math.sin(v * Math.PI * 0.9)),
      aft,
      (_, v) => (v === 0 ? 0x383638 : 0x131417),
      true,
    )
    addPane(glass, uv, (u, v) => shell(u, 0.863 * v, (door ? 0.006 : 0.0025) * (1 - v * v)), side)
  }
  for (const side of sides) {
    const x = 0.346 + 0.925 * side
    const door = frame(x, -0.153, -0.698, -0.116, side < 0 ? 0.432 : -0.625)
    housing(door, 0.102, 0.056, side)
    const foot: V = [0.346 + 0.756 * side, -0.244, -0.747]
    t.resin.tube((u) => between(foot, door(-side * 0.067, -0.027, -0.025), u), 4, 0.023, 0x17181c, 9)
    t.resin.oval(sum(foot, [0.005 * side, 0.013, -0.015]), [0.031, 0.051, 0.088], 0x19191d, 0.63)
  }
  const rear = frame(0.361, 0.267, -0.512, 0.209, -0.296)
  housing(rear, 0.122, 0.035, 0)
  t.resin.tube((u) => between(rear(0, 0.025, -0.021), [0.346, 0.327, -0.415], u), 3, 0.011, 0x1c1c21, 9)
  pad(t.resin, (x, y, z) => rear(x, y - 0.038, z - 0.002), 0.043, 0.011, 0.013, 0.004, 0x16171b)
  return new THREE.Float32BufferAttribute(uv, 2)
}

export function coachwork(root: THREE.Group, t: Trim) {
  const paint = new Batch(),
    glass = new Batch()
  const parked = parkedWipers(t)
  bonnet(paint, t)
  surround(t, paint)
  const uv = mirrors(t, paint, glass)
  const enamel = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.51,
    roughness: 0.25,
    clearcoat: 0.95,
    clearcoatRoughness: 0.105,
  })
  paint.mount(root, enamel, 'Bonnet, mirror housing and window reveals', true)
  const panes = glass.mount(root, finish(0.096, 0.985), 'Convex mirror glass')
  panes.geometry.setAttribute('uv', uv)
  return { enamel, mirrors: createMirrors(root, panes), parked }
}
