import * as THREE from 'three'
import { TAU, mix } from '../math.ts'
import { Place, point, polar, type Plan } from './model.ts'
import type { V } from '../world/batch.ts'

const pale = 0xe3d9bd
const tile = 0x367e87
const foam = 0xc2e9ef

export function ellipse(x: number, z: number, radius: number, count: number) {
  return Array.from({ length: count }, (_, i) => polar(x, z, radius, (i * TAU) / count)).flat()
}

export function lineSolids(s: Place, a: Plan, b: Plan, r: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / (r * 1.39)))
  for (let i = 0; i <= n; i++) s.solid(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), r)
}

function ring(p: number[]) {
  const q = []
  for (let i = 0; i < p.length; i += 2) q.push(new THREE.Vector2(p[i], p[i + 1]))
  if (!THREE.ShapeUtils.isClockWise(q)) q.reverse()
  return q
}

// A horizontal body of water over a sloping survey. Individual terraces
// are level. Only the foot of the retaining wall follows the ground.
export function basin(site: Place, p: number[], rise = 0.126, width = 0.24, blue = 0x379f9c, coping = pale) {
  const q = ring(p),
    n = q.length,
    { stone, water, near } = site
  const normals: THREE.Vector2[] = []
  let high = -Infinity
  for (let i = 0; i < n; i++) {
    const a = q[i],
      b = q[(i + 1) % n],
      length = b.distanceTo(a)
    normals.push(new THREE.Vector2(b.y - a.y, a.x - b.x).normalize())
    const count = Math.ceil(length / 2.4)
    for (let k = 0; k < count; k++) {
      high = Math.max(high, site.floor(mix(a.x, b.x, k / count), mix(a.y, b.y, k / count)))
    }
  }
  const y = high + rise,
    top = y + Math.min(0.124, width * 0.54)
  const edges = q.map((p, i) => {
    const last = normals[(i + n - 1) % n],
      next = normals[i]
    const dir = next
      .clone()
      .add(last)
      .divideScalar(Math.max(0.5, 1 + last.dot(next)))
    const factor = Math.min(
      1,
      p.distanceTo(q[(i + 1) % n]) / (width * 1.8),
      p.distanceTo(q[(i + n - 1) % n]) / (width * 1.8),
    )
    const at = (r: number, y: number): V => [p.x + dir.x * r * factor, y, p.y + dir.y * r * factor]
    return [
      at(0.008, site.floor(p.x, p.y) - 0.18),
      at(0.008, top - 0.086),
      at(0, top - 0.073),
      at(0, top - 0.022),
      at(0.019, top),
      at(width - 0.015, top),
      at(width, top - 0.019),
      at(width, y - 0.042),
    ]
  })
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const a = edges[i],
      b = edges[j],
      length = q[i].distanceTo(q[j])
    const cuts = Math.ceil(length / 2.75)
    const along = (id: number, t: number, dy = 0): V => [
      mix(a[id][0], b[id][0], t),
      mix(a[id][1], b[id][1], t) + dy,
      mix(a[id][2], b[id][2], t),
    ]
    let prev = a[0]
    for (let k = 1; k <= cuts; k++) {
      const v = along(0, k / cuts)
      v[1] = site.floor(v[0], v[2]) - 0.18
      stone.quad(prev, v, along(1, k / cuts), along(1, (k - 1) / cuts), 0xbeb9a6, 1, 1, 0, 0, 0.39, 0.94)
      prev = v
    }
    for (let k = 1; k < a.length - 1; k++) {
      const tint = k === 1 ? 0x786f60 : k === 6 ? tile : coping
      stone.quad(a[k], b[k], b[k + 1], a[k + 1], tint, 1, 1, 0, 0, k === 2 ? 0.72 : 1, k === 6 ? 0.54 : 1)
    }
    const joints = Math.max(1, Math.round(length / 1.05))
    for (let k = 0; k < joints; k++) {
      const t = k / joints,
        next = (k + 0.014) / joints
      near.quad(along(4, t, 0.003), along(4, next, 0.003), along(5, next, 0.003), along(5, t, 0.003), 0x82796c)
    }
  }
  // The water finishes inside the wall. Keep a small overlap beneath the
  // coping, so the blue surface never pokes out through the outer bevel.
  const pool = edges.map((e) => new THREE.Vector2(e[4][0], e[4][2]))
  const ids = pool.map((p) => water.vertex([p.x, y, p.y], blue))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pool, [])) {
    // Three triangulates in XY. Here the second coordinate is world Z.
    water.triangle(ids[c], ids[b], ids[a])
  }
  return y
}

function splash(site: Place, x: number, y: number, z: number, radius: number) {
  const { spray } = site
  const centre = spray.vertex([x, y + 0.012, z], 0xffffff, 0, 3)
  let last = -1
  for (let i = 0; i <= 10; i++) {
    const t = (i * TAU) / 10
    const k = spray.vertex(point(polar(x, z, radius, t), y + 0.012), foam, Math.sin(t), 3 + Math.cos(t))
    if (i > 0) spray.triangle(centre, last, k)
    last = k
  }
}

/** Two ribbons tracing a ballistic stream. Time scrolls through the jet's
 * length and then radially across the receiving water, all in one draw. */
export function jet(s: Place, y: number, start: Plan, end: Plan, height: number, size = 0.043, dry = false) {
  const { spray, near } = s,
    [x, z] = start,
    [xx, zz] = end
  const angle = Math.atan2(zz - z, xx - x),
    cx = Math.cos(angle),
    cz = Math.sin(angle)
  const distance = Math.hypot(xx - x, zz - z)
  // Reserve a four-unit band of U per phase. Unpack in the vertex shader
  // before interpolation. Every vertex of one stream then moves in sync.
  const band = Math.floor(31.5 + 31.5 * Math.sin(11.7 * x + 3.21 * z)) * 4
  const segments = height < 0.95 ? 6 : 10
  let prev = [0, 0, 0, 0]
  for (let i = 0; i <= segments; i++) {
    const t = i / segments,
      up = 4 * height * (1 - 2 * t)
    const norm = Math.hypot(distance, up)
    const r = size * (0.62 + t * 1.11)
    const px = mix(x, xx, t),
      pz = mix(z, zz, t),
      py = y + 4 * height * t * (1 - t)
    const v = (dx: number, dy: number, dz: number, sign: number) =>
      spray.vertex([px + sign * dx * r, py + sign * dy * r, pz + sign * dz * r], foam, band + sign, t)
    const curr = [-1, 1].map((sign) => v(-cz, 0, cx, sign))
    for (const sign of [-1, 1]) curr.push(v((cx * up) / norm, -distance / norm, (cz * up) / norm, sign))
    if (i > 0) {
      for (const k of [0, 2]) {
        spray.triangle(prev[k], prev[k + 1], curr[k + 1])
        spray.triangle(prev[k], curr[k + 1], curr[k])
      }
    }
    prev = curr
  }
  near.cylinder(x, y - 0.024, z, size * 1.6, size, 0.056, 6, 0x867966)
  splash(s, xx, dry ? y - 0.006 : y, zz, dry ? 0.17 : Math.min(0.86, size * 8.7 + 0.1))
}

export function crown(s: Place, y: number, x: number, z: number, radius: number, height: number, n: number) {
  jet(s, y, [x, z], [x + 0.09, z + 0.07], 1.19 * height, 0.103)
  for (let i = 0; i < n; i++) {
    const t = (TAU * i) / n
    jet(s, y, polar(x, z, radius, t), polar(x, z, 0.19 * radius, t), height * (0.76 + 0.06 * (i % 2)))
  }
}

export function row(s: Place, y: number, a: Plan, b: Plan, n: number, height: number, dx: number, dz: number) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      x = mix(a[0], b[0], t),
      z = mix(a[1], b[1], t)
    jet(s, y, [x, z], [x + dx, z + dz], height * (0.72 + 0.28 * Math.sin(t * Math.PI)), 0.052)
  }
}
