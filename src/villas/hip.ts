import type { V } from '../world/batch.ts'

// Sweep eaves inwards at the same speed. The middle coordinate is horizontal
// run, converted to rise only when emitting tiles. Input is clockwise in XZ.
type Face = { a: V; b: V; c: V; d: V; ux: number; uz: number }
type Edge = { a: V; b: V; ux: number; uz: number }
type Corner = { x: number; z: number; vx: number; vz: number; e: Edge }
export interface Hip {
  faces: Face[]
  decks: V[][]
  ridges: [V, V][]
  peak: V
}

const epsilon = 1e-7

function corner(x: number, z: number, e: Edge): Corner {
  return { x, z, e, vx: 0, vz: 0 }
}

function point(p: Corner, t: number): V {
  return [p.x, t, p.z]
}

function area(ring: Corner[]) {
  let sum = 0,
    last = ring[ring.length - 1]
  for (const p of ring) {
    sum += p.x * last.z - p.z * last.x
    last = p
  }
  return sum * 0.5
}

// Record only the three faces affected by a collision. Unaffected corners
// keep travelling on their original bisectors, even across multiple events.
function finish(ring: Corner[], i: number, t: number, roof: Hip) {
  const l = ring[i],
    r = ring[(i + 1) % ring.length]
  const { a, b, ux, uz } = l.e
  const d = point(l, t),
    c = point(r, t)
  if (t > a[1] + epsilon) {
    roof.faces.push({ a, b, c, d, ux, uz })
    if (t > roof.peak[1]) roof.peak = d
  }
  l.e = { a: d, b: c, ux, uz }
}

function sweep(ring: Corner[], t: number, run: number, roof: Hip): boolean {
  events: for (;;) {
    const n = ring.length
    if (n < 3) return true
    const space = area(ring)
    if (space < -0.0001 || !Number.isFinite(space)) return false
    if (space < 0.0001 || t >= run - epsilon) {
      for (let i = 0; i < n; i++) finish(ring, i, t, roof)
      if (space >= 0.0001) roof.decks.push(ring.map((p) => point(p, t)))
      else {
        // End of a long wing: two wavefronts meet along a horizontal ridge.
        const farthest = (origin: Corner) => {
          let far = origin,
            d = 0
          for (const p of ring) {
            const r = (p.x - origin.x) ** 2 + (p.z - origin.z) ** 2
            if (r > d) {
              far = p
              d = r
            }
          }
          return far
        }
        const a = farthest(ring[0]),
          b = farthest(a)
        if (a !== b) roof.ridges.push([point(a, t), point(b, t)])
      }
      return true
    }

    let dt = run - t,
      hit = -1,
      split = -1
    for (let i = 0; i < n; i++) {
      const p = ring[i],
        a = ring[(i + n - 1) % n].e,
        b = p.e
      const k = 1 + a.ux * b.ux + a.uz * b.uz
      if (k < 1e-12) {
        // Two parallel eaves on a rectangular wing can meet along an
        // entire segment at once. Retire only the overlapping length.
        finish(ring, i, t, roof)
        finish(ring, (i + n - 1) % n, t, roof)
        const q = ring[(i + 1) % n],
          r = ring[(i + n - 1) % n]
        const remaining = (q.x - r.x) * a.ux + (q.z - r.z) * a.uz
        roof.ridges.push([point(p, t), point(remaining > 0 ? q : r, t)])
        if (remaining > -epsilon) finish(ring, (i + 1) % n, t, roof)
        if (remaining < epsilon) finish(ring, (i + n - 2) % n, t, roof)
        ring.splice(i, 1)
        if (Math.abs(remaining) < epsilon) ring.splice(ring.indexOf(r), 1)
        else if (remaining > 0) r.e.b = point(q, t)
        else r.e = { ...p.e, a: point(r, t) }
        continue events
      }
      p.vx = (a.uz + b.uz) / k
      p.vz = -(a.ux + b.ux) / k
    }
    // Closing edge. Prioritise a collapse over a simultaneous split.
    for (let i = 0; i < n; i++) {
      const p = ring[i],
        q = ring[(i + 1) % n],
        { ux, uz } = p.e
      const span = (q.x - p.x) * ux + (q.z - p.z) * uz
      const rate = (p.vx - q.vx) * ux + (p.vz - q.vz) * uz
      if (span < -0.0001) return false
      if (rate > epsilon && span < dt * rate) {
        dt = Math.max(0, span / rate)
        hit = i
      }
    }
    // A re-entrant corner may reach the interior of a non-adjacent eave
    // first. Both wings continue independently from the same intersection.
    for (let i = 0; i < n; i++) {
      const prev = ring[(i + n - 1) % n].e,
        p = ring[i]
      if (prev.ux * p.e.uz - prev.uz * p.e.ux <= epsilon) continue
      for (let j = 0; j < n; j++) {
        if (j === i || (j + 1) % n === i) continue
        const a = ring[j],
          b = ring[(j + 1) % n],
          { ux, uz } = a.e
        const rate = 1 - p.vx * uz + p.vz * ux
        if (rate <= epsilon) continue
        const d = ((p.x - a.x) * uz - (p.z - a.z) * ux) / rate
        if (d < -epsilon || d >= dt - 1e-10) continue
        const x = p.x + p.vx * d,
          z = p.z + p.vz * d
        if (
          (x - a.x - a.vx * d) * ux + (z - a.z - a.vz * d) * uz < -epsilon ||
          (x - b.x - b.vx * d) * ux + (z - b.z - b.vz * d) * uz > epsilon
        )
          continue
        dt = Math.max(0, d)
        hit = i
        split = j
      }
    }
    t += dt
    for (const p of ring) {
      p.x += p.vx * dt
      p.z += p.vz * dt
    }
    if (hit === -1) continue
    finish(ring, (hit + n - 1) % n, t, roof)
    finish(ring, hit, t, roof)
    if (split < 0) {
      finish(ring, (hit + 1) % n, t, roof)
      ring.splice(hit, 1)
    } else {
      finish(ring, split, t, roof)
      const s = (split + n - hit) % n
      const list = ring.slice(hit).concat(ring.slice(0, hit))
      const p = list[0],
        e = list[s].e
      const tail = corner(p.x, p.z, { ...e, a: point(p, t) })
      e.b = point(p, t)
      if (!sweep(list.slice(0, s + 1), t, run, roof)) return false
      ring = [tail, ...list.slice(s + 1)]
    }
  }
}

export function hip(p: number[], run: number): Hip | undefined {
  const ring: Corner[] = []
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    const x = p[i],
      z = p[i + 1],
      dx = p[j] - x,
      dz = p[j + 1] - z
    const w = Math.hypot(dx, dz)
    if (w < 0.01) return
    ring.push(corner(x, z, { a: [x, 0, z], b: [p[j], 0, p[j + 1]], ux: dx / w, uz: dz / w }))
  }
  const roof: Hip = { faces: [], decks: [], ridges: [], peak: [0, 0, 0] }
  if (sweep(ring, 0, run, roof) && roof.peak[1] > 0.2) return roof
}
