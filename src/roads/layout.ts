import { Grid } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { ink, speeds } from './atlas.ts'
import { crossings } from './crossings.ts'
import { controls, junctions } from './junctions.ts'
import { distinct } from './spacing.ts'
import { Paint, yellow } from './paint.ts'
import { Track, shift } from './path.ts'
import type { Frame, Span } from './path.ts'
import { Sites, wayfinding } from './sites.ts'
import { bikeOne, bikeYield, lanes2, limits, nodeKey, quiet, unlined } from './survey.ts'

function gaps(t: Track) {
  const spans: Span[] = []
  let last = 0
  for (const b of t.breaks.sort((a, b) => a.start - b.start)) {
    if (b.start - last > 0.2) spans.push({ start: last, end: Math.min(t.length, b.start) })
    last = Math.max(last, b.end)
  }
  if (last < t.length) spans.push({ start: last, end: t.length })
  return spans
}

function strokes(t: Track, paint: Paint) {
  const { road: r, side, fast } = t
  if (!r.rank || quiet.has(r.id) || unlined.has(r.id)) return
  const spans = gaps(t)
  const dashed = (off: number, w: number, dash: number, pitch: number) => {
    for (const { start, end } of spans) {
      for (let a = Math.floor(start / pitch) * pitch; a < end; a += pitch) {
        const lo = Math.max(a, start),
          hi = Math.min(a + dash, end)
        if (hi - lo > 0.42) paint.line(t, lo, hi, off, w)
      }
    }
  }
  if (r.curve) {
    // Inside ring only. An outer ring would close every exit.
    if (t.lanes > 1) dashed(0, 0.115, 1.3, 3.1)
    if (side > 3.7) paint.line(t, 0, t.length, 0.31 - side, 0.13)
    return
  }
  if (r.one && t.lanes > 1) {
    for (let i = 1; i < t.lanes; i++) {
      dashed((i * r.width) / t.lanes - side, fast ? 0.15 : 0.115, fast ? 4 : 2, fast ? 12 : 5.25)
    }
  } else if (!r.one && r.width >= 6.5 && (r.rank > 1 || lanes2.has(r.id))) {
    dashed(0, r.rank > 1 ? 0.12 : 0.1, r.rank > 1 ? 2.2 : 1.65, r.rank > 1 ? 5.8 : 6.6)
  }
  if (fast || r.rank === 3) {
    for (const { start, end } of spans) {
      if (end - start < 2) continue
      paint.line(t, start, end, -side + (fast ? 0.87 : 0.36), fast ? 0.17 : 0.12)
      paint.line(t, start, end, side - (fast ? 1 : 0.36), fast ? 0.2 : 0.12)
    }
  }
}

function bicycles(streets: Streets, paint: Paint) {
  for (const [kind, ...p] of streets.data.paths) {
    if (kind !== 1 || p.length < 4) continue
    const one = bikeOne.has(nodeKey(p[0], p[1]))
    const t = new Track({ id: 0, name: '', rank: 0, p, one, width: 2.44, curve: false })
    for (const v of t.path)
      if (bikeYield.has(v.key)) {
        const s = Math.max(1, v.s - 1.3)
        if (t.free(s, 0.75)) {
          paint.print(t.tangent(s), 0.96, 1.35, ink.triangle, undefined, true)
          t.reserve(s - 1.7, s + 1.7)
        }
      }
    for (let s = 8; s < t.length - 3; s += one ? 48 : 37) {
      const dir = one || s % 74 < 37 ? 1 : -1
      if (!t.free(s, 2)) continue
      const f = t.tangent(s, dir)
      if ((streets.nearest(f.x, f.z)?.edge ?? Infinity) < 3.25) continue
      const lane = one ? 0 : 0.57
      paint.print(shift(f, lane), one ? 1.12 : 0.88, 1.37, ink.bicycle, undefined, true)
      paint.print(shift(f, lane, 1.55), 0.46, 1.05, ink.straight, undefined, true)
    }
    if (!one)
      for (let s = 1; s + 1 < t.length; s += 3.8) {
        if (t.free(s, 1.05)) paint.line(t, s, s + 1.05, 0, 0.075, undefined, true)
      }
  }
}

function speedSigns(tracks: Track[], sites: Sites, paint: Paint) {
  const seen = new Grid<Frame>(65)
  for (const t of tracks) {
    const r = t.road,
      speed = limits.get(r.id)
    if (!speed || t.length < 48 || r.curve) continue
    const i = speeds.indexOf(speed)
    if (i < 0) continue
    for (const dir of r.one ? [1] : [1, -1]) {
      const first = speed > 50 ? 61 : 15
      for (let delta = first; delta < t.length - 12; delta += speed > 50 ? 430 : 248) {
        if (r.id === 63223349 && delta !== first) break
        let s = dir > 0 ? delta : t.length - delta
        for (let k = 0; k < 6 && !t.free(s, 2); k++) s += dir * 3.5
        if (!t.free(s, 2)) continue
        const f = t.at(s, dir)
        const between = speed > 50 ? 290 : 115
        if (
          seen
            .at(f.x, f.z)
            .some((g) => (g.x - f.x) ** 2 + (g.z - f.z) ** 2 < between ** 2 && g.dx * f.dx + g.dz * f.dz > 0.65)
        )
          continue
        if (!sites.beside(t, s, dir, ink.speed + i, undefined, speed > 50 ? 1.28 : 0.96)) continue
        seen.add(f.x, f.z, f, between)
        const at = s + dir * 3.2
        if (speed <= 40 && t.free(at, 2.3)) {
          const centre = t.centres().at(-1)!
          paint.print(shift(t.tangent(at, dir), centre), 1.65, 2.95, ink.pace + i)
          t.reserve(at - 3, at + 3, false)
        }
      }
    }
  }
}

function oneWay(t: Track, sites: Sites, paint: Paint) {
  const r = t.road
  if (!r.one || r.curve || !r.rank || t.fast || quiet.has(r.id)) return
  const loop = r.id === 63223349,
    pair = r.id === 1379142743 || r.id === 1379142741
  if (r.rank === 1 && r.name && t.length > 68) {
    const entrance = t.path[0].key,
      exit = t.path.at(-1)!.key
    if (entrance !== exit || loop) {
      if (!loop) sites.beside(t, 7, 1, ink.one, undefined, 0.88)
      sites.beside(t, t.length - 7.5, -1, ink.closed, undefined, 0.92)
    }
  }
  // Paint follows one-way loops through their bends. Avoid arrows spanning
  // two radically different tangents or appearing on the roundabout island.
  if (unlined.has(r.id)) return
  const interval = loop ? 85 : r.rank === 1 ? 137 : 150
  const start = pair ? 15 : loop ? 33 : 30
  for (let s = start; s < t.length - (pair ? 6 : 17); s += interval) {
    if (!t.free(s, 5.5)) continue
    const p = t.at(s - 2),
      q = t.at(s + 2)
    if (p.dx * q.dx + p.dz * q.dz < 0.905) continue
    for (const c of t.centres()) {
      paint.print(shift(t.tangent(s), c), r.rank >= 2 ? 1.08 : 0.94, r.rank >= 2 ? 4.3 : 3.35, ink.straight)
    }
    t.reserve(s - 4, s + 4, false)
  }
}

// IGN PNOA MA: the five white bars south of the Calle 5 island. Shorten
// them against the larger, more northerly kerb in the compiled street mesh.
function calle5Island(five: Track, paint: Paint) {
  for (const [x, z, length] of [
    [-1409.54, 895.71, 0.85],
    [-1408.81, 895.99, 1.04],
    [-1408.1, 895.98, 1.36],
    [-1407.28, 895.8, 1.94],
    [-1406.65, 896.07, 1.24],
  ]) {
    paint.print({ x, z, dx: 0.23, dz: -0.9732 }, 0.3, length)
  }
  // Beyond the merge the fan tapers into the two-way centre line.
  const base = five.at(five.length - 1.35, -1)
  const tip = five.at(five.length - 7.45, -1)
  paint.marks.push({
    a: base,
    b: { ...tip, dx: tip.dx * 0.16, dz: tip.dz * 0.16 },
    width: 0.56,
    slot: ink.plain,
    colour: 0xe6e3d9,
    cycle: false,
  })

  // The northbound give-way dashes follow the diagonal edge of Calle 4.
  // Retain the control station, warning triangle and sign from controls().
  const edge = { x: -1403.23, z: 885.06, dx: -0.66856, dz: -0.74366 }
  const dashes = paint.marks.filter(
    ({ a, slot }) => slot === ink.plain && Math.abs(a.x - edge.x) < 2.5 && Math.abs(a.z - edge.z) < 0.6,
  )
  if (dashes.length !== 5) return
  for (const [i, dash] of dashes.entries()) {
    const offset = (i - 2) * 1.36
    dash.a = shift(edge, offset, -0.195)
    dash.b = shift(edge, offset, 0.195)
    dash.width = 0.84
  }
}

// Field-specific treatments on the two split islands, beach loop and golf
// crossing. Keep the general villa lanes free of motorway edge lines.
function guadalmina(tracks: Track[], sites: Sites, paint: Paint) {
  const byId = new Map(tracks.map((t) => [t.road.id, t]))
  const five = byId.get(63225157)
  if (five && byId.has(454601381) && byId.has(454601382)) calle5Island(five, paint)
  const split = byId.get(1379142743)
  if (!split) return
  for (const [x, z, dx, dz] of [
    [-1420.15, 1769.7, -0.02, 1],
    [-1422, 1773.4, 0.35, -0.94],
  ]) {
    const n = Math.hypot(dx, dz)
    sites.place({ x, z, dx: dx / n, dz: dz / n }, ink.keep, undefined, 0.88)
  }
  const loop = byId.get(63223349)
  if (loop) sites.beside(loop, 7.3, 1, ink.one, undefined, 0.88)
  // The small island survives only in the middle of the split. Trace its
  // kerb from surface.bin, carrying the end tangents around the closed seam.
  const island = [
    -1420.8, 1766.95, -1419.55, 1767.1, -1418.8, 1768.15, -1418.4, 1770.4, -1418.7, 1771.65, -1421.15, 1774.9,
    -1422.4, 1775.6, -1423.6, 1775.55, -1424.4, 1774.65, -1424.4, 1773.45, -1421.8, 1767.75,
  ]
  const ring = new Track({ ...split.road, p: [...island.slice(-2), ...island, ...island.slice(0, 4)] })
  paint.line(ring, ring.path[1].s, ring.path.at(-2)!.s, -0.195, 0.115, yellow)
  const lengths = [
    [576772587, 34, 45, 1],
    [1379142742, 8, 18, -1],
    [63223349, 116, 124, 1],
    [63223349, 152, 175, 1],
  ]
  for (const [id, start, end, side] of lengths) {
    const t = byId.get(id)
    if (t && t.free((start + end) / 2, (end - start) / 2)) {
      paint.line(t, start, end, side * (t.side - 0.23), 0.115, yellow)
    }
  }
}

export function layout(streets: Streets, occupied?: (x: number, z: number) => boolean) {
  const tracks = streets.data.roads.map((r) => new Track(r)).filter((t) => t.length >= 0.1)
  const paint = new Paint(),
    sites = new Sites(streets, occupied)
  const arms = junctions(tracks)
  crossings(tracks, paint, sites)
  controls(arms, paint, sites)
  wayfinding(tracks, sites)
  speedSigns(tracks, sites, paint)
  guadalmina(tracks, sites, paint)
  for (const t of tracks) {
    oneWay(t, sites, paint)
    strokes(t, paint)
  }
  bicycles(streets, paint)
  return { marks: distinct(paint.marks), posts: sites.posts, solids: sites.solids }
}
