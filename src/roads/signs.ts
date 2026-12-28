import * as THREE from 'three'
import { Batch, colorMaterial } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { ink, streetPlate, uv } from './atlas.ts'
import { shift } from './path.ts'
import { bendFeet, type Post } from './sites.ts'

type Pair = [number, number]
const solid = uv(ink.plain, 0.5, 0.5)
const steel = 0x989e9d,
  zinc = 0xb7bcb8,
  rim = 0x747e7e,
  shadow = 0x555e5d
const square: Pair[] = [
  [0.045, 0],
  [0.955, 0],
  [1, 0.045],
  [1, 0.955],
  [0.955, 1],
  [0.045, 1],
  [0, 0.955],
  [0, 0.045],
]
const finger: Pair[] = [
  [0.214, 0],
  [0.981, 0],
  [1, 0.039],
  [1, 0.961],
  [0.981, 1],
  [0.214, 1],
  [0, 0.5],
]
const triangle: Pair[] = [
  [0.485, 0.026],
  [0.515, 0.026],
  [0.99, 0.97],
  [0.973, 1],
  [0.027, 1],
  [0.01, 0.97],
]
const warning: Pair[] = triangle.map(([u, v]) => [1 - u, 1 - v])
function ring(sides: number, phase = 0): Pair[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + phase) * Math.PI * 2) / sides,
      r = sides === 8 ? 0.5 / Math.cos(Math.PI / 8) : 0.5
    return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]
  })
}
const disc = ring(20),
  octagon = ring(8, 0.5)

function outline(slot: number) {
  if (slot === ink.stop) return octagon
  if (slot === ink.hotel || slot === ink.dining) return finger
  if (slot === ink.yield) return triangle
  if (slot === ink.works) return warning
  if (slot === ink.one || slot === ink.crossing || slot >= ink.guide) return square
  return disc
}

// Solid metal and the printed face can use the same batch. A dedicated
// constant-white area of the atlas gives the hardware pure vertex colours.
class Hardware extends Batch {
  override vertex(p: V, hex: number, _u = 0, _v = 0, light = 1) {
    return super.vertex(p, hex, solid[0], solid[1], light)
  }
  print(p: V, slot: number, u: number, v: number, colour: number) {
    const st = uv(slot, u, v)
    return super.vertex(p, colour, st[0], st[1])
  }
}

function level(s: Streets, x: number, z: number) {
  return s.surface?.(x, z) ?? s.height(x, z) + 0.135
}

// A positive depth is towards the approaching driver. The front has normal
// (-dx, 0, -dz), left-to-right text, a folded rim and a plain galvanised back.
function position(p: Post, y: number, across: number, depth: number): V {
  return [p.x - p.dz * across - p.dx * depth, y, p.z + p.dx * across - p.dz * depth]
}

function sign(batch: Hardware, p: Post, y: number, w: number, h: number, slot: number) {
  const shape = outline(slot)
  const led = p.extra === 'led'
  const plate = streetPlate(slot)
  const depth = plate ? 0.024 : led ? 0.145 : 0.112
  const back = plate ? -depth : led ? 0.051 : slot >= ink.guide ? 0.058 : 0.084
  const front: V[] = [],
    reverse: V[] = []
  for (const [u, v] of shape) {
    const yy = y + h * (v - 0.5),
      x = w * (u - 0.5)
    front.push(position(p, yy, x, depth))
    reverse.push(position(p, yy, x, back))
  }
  let face = 0
  for (let i = 0; i < shape.length; i++) {
    const [u, v] = shape[i]
    const j = batch.print(front[i], slot, u, v, led ? 0xffffff : 0xfaf9f5)
    if (!i) face = j
    if (i >= 2) batch.triangle(face, j - 1, j)
  }
  let rear = 0
  for (let i = 0; i < shape.length; i++) {
    // Print the reverse on the same shell with its own reading direction.
    const [u, v] = shape[i]
    const j =
      plate && shape !== finger
        ? batch.print(reverse[i], slot, 1 - u, v, 0xfaf9f5)
        : batch.vertex(reverse[i], slot >= ink.guide ? 0xa4aeaa : zinc)
    if (!i) rear = j
    if (i >= 2) batch.triangle(rear, j, j - 1)
  }
  for (let i = 0; i < shape.length; i++) {
    const j = (i + 1) % shape.length
    batch.quad(front[i], reverse[i], reverse[j], front[j], led ? 0x283536 : rim)
  }
  if (plate) return
  for (const fraction of [-0.195, 0.195]) {
    const [x, yy, z] = position(p, y + h * fraction, 0, (0.027 + back) / 2)
    const across = slot === ink.yield || slot === ink.works ? 0.26 : slot >= ink.guide ? 0.86 : 0.54
    batch.box(x, yy, z, w * across, 0.038, back - 0.021, steel, -p.dz, p.dx)
  }
  if (led) {
    const [x, yy, z] = position(p, y + h * 0.5 + 0.055, 0, 0.093)
    batch.box(x, yy, z, w * 0.84, 0.1, 0.095, 0x263333, -p.dz, p.dx, true)
    for (const d of [-1, 1]) {
      const [u, v, q] = position(p, yy, d * w * 0.32, 0.146)
      batch.box(u, v, q, 0.105, 0.065, 0.016, 0xffba36, -p.dz, p.dx)
    }
  }
}

function semaphore(b: Hardware, p: Post, y: number) {
  const [x, yy, z] = position(p, y, 0, 0.115)
  b.box(x, yy, z, 0.32, 0.88, 0.19, 0x152828, -p.dz, p.dx, true)
  b.box(x, yy, z, 0.346, 0.91, 0.03, 0x344843, -p.dz, p.dx, true)
  for (const dy of [0.272, 0, -0.272]) {
    // Recessed optics, visor open below the lens, blackened underside.
    for (let i = 0; i < 8; i++) {
      const curve = (a: number, depth: number) => {
        const t = (Math.PI * a) / 8
        return position(p, y + dy + 0.121 * Math.sin(t), 0.121 * Math.cos(t), depth)
      }
      b.quad(curve(i, 0.209), curve(i, 0.365), curve(i + 1, 0.365), curve(i + 1, 0.209), 0x101819)
    }
  }
  const [u, v, q] = position(p, y - 1.52, 0, 0.055)
  b.box(u, v, q, 0.135, 0.225, 0.09, 0xe9ad24, -p.dz, p.dx, true)
  const [xx, y1, zz] = position(p, v, 0, 0.105)
  b.box(xx, y1, zz, 0.075, 0.075, 0.018, 0x303837, -p.dz, p.dx)
}

// The upper enamel blade hangs from the side of its mast. The two
// lower arrows have separate feet and their points overlap in projection.
function directions(b: Hardware, p: Post, streets: Streets) {
  const base = level(streets, p.x, p.z)
  for (const offset of bendFeet) {
    const q = shift(p, offset)
    const y = level(streets, q.x, q.z) - 0.035
    const tall = offset < 0
    const top = base + (tall ? 2.78 : 1.98)
    b.cylinder(q.x, y, q.z, 0.038, 0.032, top - y, 8, 0x5278a8)
    b.cylinder(q.x, y, q.z, 0.06, 0.047, 0.121, 8, shadow)
    if (tall) {
      b.cylinder(q.x, top, q.z, 0.039, 0.023, 0.055, 8, zinc)
      sign(b, { ...p, ...shift(p, offset - 0.412) }, base + 2.51, 0.808, 0.5, ink.bend)
    } else {
      const hotel = offset === 0
      const frame = { ...p, ...shift(p, offset - 0.105, hotel ? -0.05 : 0) }
      sign(b, frame, base + 1.993, hotel ? 1.01 : 0.927, 0.529, hotel ? ink.hotel : ink.dining)
      for (const height of [1.875, 2.1]) {
        const [x, y, z] = position(frame, base + height, 0.105, -0.036)
        b.box(x, y, z, 0.297, 0.037, 0.105, steel, -p.dz, p.dx)
      }
    }
  }
}

export function* buildPosts(parent: THREE.Group, posts: Post[], streets: Streets, material: THREE.Material) {
  const b = new Hardware()
  let count = 0
  for (const p of posts) {
    if (count && count % 4 === 0) yield
    count++
    const { slot, size, span } = p
    if (slot === ink.bend) {
      directions(b, p, streets)
      continue
    }
    const signal = p.extra === 'signal',
      circle = p.extra === 'circle'
    const plate = streetPlate(slot)
    const blade = plate || slot === ink.walk
    const large = slot >= ink.guide && slot < ink.street
    const h = signal
      ? 0.88
      : large
        ? span * 0.413
        : slot === ink.walk
          ? 0.46 * size
          : blade
            ? 0.31
            : slot === ink.yield || slot === ink.works
              ? (span * Math.sqrt(3)) / 2
              : span
    const base = level(streets, p.x, p.z)
    const clearance = slot === ink.keep ? 0.62 : large ? 1.52 : slot === ink.walk ? 1.89 : 2.06
    const center = base + clearance + h / 2 + (circle ? 0.65 * size : 0)
    // Socket the blade directly into the head. A full-height pole would mask the lettering.
    const top = plate ? center - h * 0.5 + 0.012 : center + h * 0.23
    const foot = large ? span * 0.305 : 0
    for (const side of large ? [-foot, foot] : [0]) {
      const { x, z } = shift(p, side)
      const low = level(streets, x, z) - 0.035
      const radius = signal ? 0.059 : large ? 0.05 : 0.037
      const bluePost = plate || (slot === ink.stop && Math.hypot(p.x + 622, p.z - 1276) < 12)
      const colour = signal ? 0x26423e : bluePost ? 0x265f98 : blade ? 0x37494a : steel
      b.cylinder(x, low, z, radius, radius, top - low, 7, colour)
      b.cylinder(x, low, z, radius + 0.026, radius + 0.014, 0.143, 7, shadow)
    }
    if (signal) semaphore(b, p, center)
    else sign(b, p, center, span, h, slot)
    // Back-to-back pedestrian arrows, clear of the fastening rails.
    if (slot === ink.walk) sign(b, { ...p, dx: -p.dx, dz: -p.dz }, center, span, h, ink.walkBack)
    if (circle) sign(b, p, base + clearance + 0.276 * size, 0.55 * size, 0.55 * size, ink.round)
  }
  const obj = b.addTo(parent, material, true)
  if (obj) obj.name = 'Señales y báculos'
}

export function signMaterial(map: THREE.Texture) {
  const m = colorMaterial(map)
  m.emissiveMap = map
  m.name = 'Lámina retrorreflectante y chapa galvanizada'
  return m
}

// Crosswalk heads facing opposite ways must agree, including through a
// 2-carriageway boulevard. The four stations around José Echegaray share
// one cycle with interlocked greens and an all-red clearance either side.
export function signalLens(x: number, z: number, time: number) {
  const intersection = Math.abs(x + 464) < 30 && Math.abs(z - 467) < 32
  if (intersection) {
    const phase = time % 58
    // Include the lateral displacement from the mapped node to its mast.
    // Two Calle Lyon heads are farther south than the northbound side arm.
    const sideStreet = z < 452 || (z > 480 && x > -470)
    if (sideStreet) return phase < 36 || phase >= 55 ? 0 : phase < 52 ? 2 : 1
    return phase < 30 ? 2 : phase < 33 ? 1 : 0
  }
  const offset = x < -560 ? 26 : x < -188 ? 19 : x < -80 ? 12 : x < 79 ? 0 : x < 150 ? 20 : 33
  const phase = (time + offset) % 52
  return phase < 38 ? 2 : phase < 41 ? 1 : 0
}

/** A single instanced batch for every animated optic. Update lens colours only
 * at phase changes. Instanced world transforms use the same pole datum. */
export function lamps(posts: Post[], streets: Streets) {
  const list = posts.filter((p) => p.extra === 'signal')
  const lenses = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.097, 20),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    list.length * 3,
  )
  lenses.name = 'Ópticas semafóricas'
  const mat = new THREE.Matrix4(),
    old = new Int8Array(list.length).fill(-3)
  const lit = [new THREE.Color(0xff3625), new THREE.Color(0xffb51d), new THREE.Color(0x22f68a)]
  const dark = [new THREE.Color(0x441d17), new THREE.Color(0x3c2e11), new THREE.Color(0x0c3630)]
  const transforms: THREE.Matrix4[] = []
  list.forEach((p, i) => {
    mat.makeRotationY(Math.atan2(-p.dx, -p.dz))
    const y = level(streets, p.x, p.z) + 2.5
    for (let j = 0; j < 3; j++) {
      mat.setPosition(...position(p, y + (1 - j) * 0.272, 0, 0.213))
      transforms.push(mat.clone())
      lenses.setMatrixAt(i * 3 + j, mat)
    }
  })
  // Keep the all-stations sphere for culling when only a subset of
  // stations is active. A hidden head must not leave three floating dots.
  lenses.computeBoundingSphere()
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  return {
    lenses,
    update(x: number, z: number, time: number, range: number) {
      let dirty = false,
        moved = false
      for (let i = 0; i < list.length; i++) {
        const p = list[i]
        const active = (x - p.x) ** 2 + (z - p.z) ** 2 < range * range
        const next = active ? signalLens(p.x, p.z, time) : -1
        if (old[i] === next) continue
        if (old[i] < 0 !== next < 0 || old[i] === -3) {
          for (let k = 0; k < 3; k++) lenses.setMatrixAt(i * 3 + k, active ? transforms[i * 3 + k] : hidden)
          moved = true
        }
        old[i] = next
        for (let k = 0; k < 3; k++) lenses.setColorAt(i * 3 + k, k === next ? lit[k] : dark[k])
        dirty = true
      }
      if (moved) lenses.instanceMatrix.needsUpdate = true
      if (dirty && lenses.instanceColor) lenses.instanceColor.needsUpdate = true
      lenses.visible = old.some((s) => s >= 0)
    },
  }
}
