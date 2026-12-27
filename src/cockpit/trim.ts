import * as THREE from 'three'
import { Batch, aft, arc, between, sum, tau } from '../car/geometry.ts'
import type { Tint, V } from '../car/geometry.ts'

export type Frame = (x: number, y: number, z: number) => V

/** XY is the trim face. Positive local Z points out of the panel. */
export function frame(x: number, y: number, z: number, pitch = 0, yaw = 0): Frame {
  const a = Math.cos(pitch),
    b = Math.sin(pitch),
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  return (u, v, w) => {
    const d = v * b + w * a
    return [x + u * c + d * s, y + v * a - w * b, z - u * s + d * c]
  }
}

export function offset(f: Frame, x: number, y: number, z: number): Frame {
  return (u, v, w) => f(u + x, v + y, w + z)
}

// A return, a rolled bevel and a flat top. Keep the corners round even on
// very wide pieces such as the cassette slot.
export function pad(b: Batch, f: Frame, w: number, h: number, d: number, r: number, color: number, bevel = 0.0015) {
  const lip = Math.min(bevel, d * 0.8, r * 0.9)
  const ring = (t: number, inset: number, z: number): V => {
    const k = Math.floor(t * 16 + 1e-6) % 16,
      q = Math.floor(k / 4)
    const a = ((q + (k % 4) / 3) * Math.PI) / 2
    return f(
      (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r) + Math.cos(a) * (r - inset),
      (q < 2 ? 1 : -1) * (h / 2 - r) + Math.sin(a) * (r - inset),
      z,
    )
  }
  b.grid(16, 2, (u, v) => ring(u, v === 1 ? lip : 0, v === 0 ? -d : v === 1 ? 0 : -lip), false, color, true)
  b.grid(16, 1, (u, v) => between(ring(u, lip, 0), f(0, 0, 0), v), false, color, true)
}

/** Turn a radial profile, listed from the outer wall towards the centre. */
export function lathe(b: Batch, f: Frame, section: [number, number][], color: Tint, n = 40) {
  b.grid(
    n,
    section.length - 1,
    (u, v) => {
      const [r, z] = section[Math.round(v * (section.length - 1))]
      const [x, y] = arc(u)
      return f(x * r, y * r, z)
    },
    false,
    color,
    true,
  )
}

export function stitches(b: Batch, path: (t: number) => V, count: number, width = 0.00067, color = 0xc4996e) {
  // One curved ribbon per stitch. The thread sits proud of the hide.
  for (let i = 0; i < count; i++) {
    const a = path((i + 0.12) / count),
      c = path((i + 0.85) / count)
    const x = c[0] - a[0],
      y = c[1] - a[1],
      k = width / (Math.hypot(x, y) || 1)
    b.grid(2, 1, (u, v) => sum(between(a, c, u), [-y * k, x * k, 0], v - 0.5), aft, color)
  }
}

export class Trim {
  hide = new Batch()
  resin = new Batch()
  alloy = new Batch()
  thread = new Batch()

  mount(parent: THREE.Group, skin: THREE.MeshStandardMaterial, name: string) {
    const mapGrain = (mesh: THREE.Mesh, across: number, along: number) => {
      const pos = mesh.geometry.getAttribute('position')
      const uv = new Float32Array(pos.count * 2)
      for (let i = 0; i < pos.count; i++) {
        uv[2 * i] = (pos.getX(i) + pos.getZ(i) * 0.28) * across
        uv[2 * i + 1] = (pos.getY(i) - pos.getZ(i) * 0.84) * along
      }
      mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    }
    mapGrain(this.hide.mount(parent, skin, name + ' · leather', true), 8, 8)
    this.resin.mount(parent, finish(0.59, 0.08), name + ' · mouldings', true)
    // Stretch the same noise into the fine directional polishing on the alloy.
    const satin = finish(0.39, 0.72)
    satin.roughnessMap = skin.map
    mapGrain(this.alloy.mount(parent, satin, name + ' · satin metal', true), 0.8, 12)
    this.thread.mount(
      parent,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      name + ' · topstitch',
    )
  }
}

export const finish = (roughness: number, metalness: number) =>
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness,
  })

// A seamless pebbled grain, with creases both in the dye and in the normals.
// The same 12.5 cm patch is shared by the dashboard, doors and wheel.
export function leather() {
  const size = 256,
    cells = 32,
    heights = new Float32Array(size ** 2)
  const normal = new Uint8Array(size ** 2 * 4),
    diffuse = new Uint8Array(normal.length)
  let seed = 1992
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const points = Array.from({ length: cells ** 2 }, () => [noise(), noise()])
  const at = (x: number, y: number) => (y & 255) * size + (x & 255)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i * cells) / size,
        y = (j * cells) / size
      let first = 4,
        second = 4
      for (let a = Math.floor(x) - 1; a <= Math.floor(x) + 1; a++)
        for (let b = Math.floor(y) - 1; b <= Math.floor(y) + 1; b++) {
          const p = points[(a & 31) + cells * (b & 31)]
          const d = (x - a - p[0]) ** 2 + (y - b - p[1]) ** 2
          if (d < first) {
            second = first
            first = d
          } else if (d < second) second = d
        }
      const k = at(i, j),
        h = Math.min(1, (second - first) * 4) * 0.58 + noise() * 0.42
      heights[k] = h
      const c = 188 + Math.floor(h * 65)
      diffuse.set([c, c, c, 255], k * 4)
    }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = heights[at(x - 1, y)] - heights[at(x + 1, y)]
      const dy = heights[at(x, y - 1)] - heights[at(x, y + 1)]
      normal.set([128 + 72 * dx, 128 + 72 * dy, 255, 255], at(x, y) * 4)
    }
  function tile(data: Uint8Array) {
    const tex = new THREE.DataTexture(data, size, size)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.magFilter = THREE.LinearFilter
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.generateMipmaps = tex.needsUpdate = true
    tex.anisotropy = 4
    return tex
  }
  const map = tile(diffuse)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    map,
    normalMap: tile(normal),
    normalScale: new THREE.Vector2(0.58, 0.58),
    roughness: 0.69,
    envMapIntensity: 0.62,
  })
}

export function seam(b: Batch, f: Frame, r: number, color: number) {
  b.tube((t) => f(Math.cos(t * tau) * r, Math.sin(t * tau) * r, 0), 40, 0.0008, color, 5, true)
}
