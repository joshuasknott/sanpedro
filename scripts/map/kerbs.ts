// Run after updating the fitted fronts or surface.bin:
// node --experimental-strip-types scripts/map/kerbs.ts
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { world } from '../../src/azahar/site.ts'
import { enclosureAccess } from '../../src/azotea/enclosures.ts'
import { layout, type Gate } from '../../src/estates/layout.ts'
import type { Point } from '../../src/math.ts'
import { foot, tables } from '../../src/roads/tables.ts'
import { kerbWing } from '../../src/world/kerbs.ts'
import { pavingStyle } from '../../src/world/pavers.ts'
import type { Streets } from '../../src/world/town.ts'
import { loadMap } from './placements.ts'

function apron(a: Point, b: Point) {
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ux: (b.x - a.x) / w, uz: (b.z - a.z) / w, half: w / 2 }
}

// At paired entrances on a straight frontage (Calle 14), the two
// triangular returns would overlap and lower the same paving twice.
// Form one dropped kerb and validate the full span against the asphalt.
function joinAprons(mouths: ReturnType<typeof apron>[]) {
  const runs: typeof mouths = []
  for (const m of mouths) {
    const i = runs.findIndex((p) => {
      const dx = p.x - m.x,
        dz = p.z - m.z
      return (
        Math.abs(dx * m.uz - dz * m.ux) < 0.035 &&
        p.ux * m.ux + p.uz * m.uz > 0.99999 &&
        Math.abs(dx * m.ux + dz * m.uz) < p.half + m.half + 2 * kerbWing
      )
    })
    if (i < 0) {
      runs.push(m)
      continue
    }
    const p = runs[i]
    const d = (p.x - m.x) * m.ux + (p.z - m.z) * m.uz
    const start = Math.min(-m.half, d - p.half)
    const end = Math.max(m.half, d + p.half)
    const at = (u: number) => ({ x: m.x + m.ux * u, z: m.z + m.uz * u })
    runs[i] = apron(at(start), at(end))
  }
  return runs
}

// Follow a ray from pavement to asphalt. Return the last point on the cap.
function edge(kind: (d: number) => number, lo: number, hi: number, steps: number) {
  for (let j = 0; j < steps; j++) {
    const d = (lo + hi) / 2
    if (kind(d) === 1) hi = d
    else lo = d
  }
  return lo
}

const bendSamples = 40

// At a bend the road centreline is too coarse to orient a straight ramp.
// Anchor it at the actual gate-axis contact and fit a least-squares tangent
// to the asphalt across both returns. Symmetric samples have mean u = 0.
function bendApron(streets: Streets, gate: (typeof enclosureAccess)[number], ux: number, uz: number, half: number) {
  const hit = { kind: 0 }
  function kind(x: number, z: number) {
    streets.index!.sample(x, z, hit)
    return hit.kind
  }
  const d = edge((v) => kind(gate.x + gate.uz * v, gate.z - gate.ux * v), 0, 6, 19)
  const x = gate.x + gate.uz * d,
    z = gate.z - gate.ux * d
  for (let pass = 0; pass < 3; pass++) {
    let cross = 0,
      square = 0
    for (let j = -bendSamples; j <= bendSamples; j++) {
      const u = ((half + kerbWing) * j) / bendSamples
      const offset = edge((v) => kind(x + ux * u - uz * v, z + uz * u + ux * v), -1, 1, 19)
      cross += u * offset
      square += u * u
    }
    const slope = cross / square
    const c = 1 / Math.hypot(1, slope),
      s = c * slope
    const prev = ux
    ux = ux * c - uz * s
    uz = uz * c + prev * s
  }
  return { x, z, ux, uz, half }
}

// The golf car park meets Calle 9 on a compound bend. Keep a single
// mouth, with the ordinary five numbers describing the chord between the
// lip ends. Append the wall vertices from south to north, including both
// returns. The z stations are the changes of direction in surface.bin.
function golfEntrance(streets: Streets) {
  const hit = { kind: 0 }
  function contact(z: number) {
    const x = edge(
      (v) => {
        streets.index!.sample(v, z, hit)
        return hit.kind
      },
      -1421,
      -1413,
      20,
    )
    return { x, z }
  }
  const wall = [1686.85, 1684.9, 1683.6, 1681.5, 1680.35, 1680, 1675].map((v) => {
    const p = contact(v)
    return { x: Math.round(p.x * 20) / 20, z: v }
  })
  return curvedEntrance(streets, 'Calle 9', apron(contact(1684), contact(1677.45)), wall)
}

// Calle 13 ends in a turning head. Project the clear jambs onto the lip
// along the through drive. Set the lip 1 cm inside each jamb so the first
// 1.95 m wing ends on the same facet, before the next turn of the bulb.
// Extending its plane around that turn would cut into the opposite wing.
function turningHead(streets: Streets, gate: Gate) {
  const hit = { kind: 0 }
  function contact(u: number) {
    const x = gate.x + gate.ux * u,
      z = gate.z + gate.uz * u
    const d = edge(
      (v) => {
        streets.index!.sample(x - gate.uz * v, z + gate.ux * v, hit)
        return hit.kind
      },
      0,
      5,
      20,
    )
    return { x: x - gate.uz * d, z: z + gate.ux * d }
  }
  const half = gate.half - gate.post / 2 - 0.01
  return curvedEntrance(streets, 'Calle 13', apron(contact(-half), contact(half)), [
    { x: -1044.6, z: 1492.15 },
    { x: -1043.85, z: 1493.3 },
    { x: -1043.6, z: 1494.65 },
    { x: -1043.9, z: 1496 },
    { x: -1044.7, z: 1497.15 },
    { x: -1045.75, z: 1497.85 },
    { x: -1050, z: 1499.75 },
  ])
}

function curvedEntrance(streets: Streets, street: string, chord: ReturnType<typeof apron>, wall: Point[]) {
  const { x, z, ux, uz, half } = chord
  const hit = { kind: 0 }
  // Check the retained 1.7 m footway and asphalt on the actual normals.
  for (let i = 1; i < wall.length; i++) {
    const a = wall[i - 1],
      b = wall[i]
    const t = apron(a, b)
    const count = Math.ceil(t.half * 20)
    for (let j = 0; j <= count; j++) {
      const u = t.half * ((2 * j) / count - 1)
      const px = t.x + t.ux * u,
        pz = t.z + t.uz * u
      if (tables.some((v) => Math.hypot(px - v.x, pz - v.z) < Math.hypot(foot, v.halfWidth) + 0.2))
        throw new Error(street + ' entrance overlaps a raised crossing')
      for (const [d, kind] of [
        [0.035, 1],
        [-0.12, 2],
        [-0.39, 5],
        [-1.36, 5],
      ]) {
        streets.index!.sample(px - t.uz * d, pz + t.ux * d, hit)
        if (hit.kind !== kind) throw new Error('Resurvey ' + street + ' kerb at ' + px + ',' + pz)
      }
    }
  }
  return [
    +x.toFixed(3),
    +z.toFixed(3),
    +ux.toFixed(7),
    +uz.toFixed(7),
    +half.toFixed(3),
    ...wall.flatMap((p) => [p.x, p.z]),
  ]
}

// Pairs of jambs in world metres, ordered so the normal faces the road.
// Only vehicle gates get a cut. In particular the Calle 8 wicket and
// transformer access are separate from the 4.32 m sliding gate.
function recentEntrances(streets: Streets) {
  const hit = { kind: 0 }
  function drive(ax: number, az: number, bx: number, bz: number, skew = 0) {
    const a = { x: ax, z: az },
      b = { x: bx, z: bz }
    const { ux, uz } = apron(a, b)
    // Project both sides along the tyre tracks to the compiled asphalt.
    const dx = -uz + skew * ux,
      dz = ux + skew * uz
    function contact(p: Point) {
      const d = edge(
        (t) => {
          streets.index!.sample(p.x + dx * t, p.z + dz * t, hit)
          return hit.kind
        },
        0,
        5,
        19,
      )
      return { x: p.x + dx * d, z: p.z + dz * d }
    }
    return apron(contact(a), contact(b))
  }
  return [
    drive(-1608.704, 1062.18, -1608.896, 1057.864), // 231, esquina
    // The Calle 7C delivery drive runs diagonally across the paved apron.
    drive(-1248.599, 884.424, -1246.536, 888.835, 0.57), // 455, seto
    drive(-891.085, 1123.251, -894.411, 1118.438), // 573, sur
    drive(-945.588, 1030.607, -942.888, 1033.894), // 596, norte
  ]
}

export function fitKerbs(streets: Streets) {
  // Ordered so (-uz,ux) points out towards the street. The through plot
  // replaces two ordinary fronts and has a wider apron at the Calle 16 end.
  const mouths = [apron(world(6.245, -1.93), world(6.17, -9.75)), apron(world(-41.69, -9.77), world(-42.31, -4.06))]
  const turning: number[][] = []
  for (const { gate } of layout([])) {
    if (!gate) continue
    if (gate.x === -1042.42 && gate.z === 1497.05) turning.push(turningHead(streets, gate))
    else mouths.push({ ...gate, half: gate.span - 0.15 })
  }
  const runs = joinAprons(mouths)
  const bends: typeof runs = []
  // The Azotea gates follow the walls, not the street. Intersect each
  // drive axis with the nominal road edge, then fit along the road tangent
  // to the compiled kerb below. Project the clear width onto that tangent.
  const narrow = new Map([
    [1, 1.1],
    [5, 0.96],
  ])
  for (const [i, gate] of enclosureAccess.entries()) {
    const snap = streets.nearest(gate.x, gate.z)
    if (!snap) continue
    const { dx, dz } = snap.segment
    const dot = dx * gate.ux + dz * gate.uz
    const alignment = Math.abs(dot)
    if (alignment < 0.9) continue
    const d = snap.edge / alignment
    const direction = dot > 0 ? -1 : 1
    // Narrow the lip at the first bend and next to the fourth return.
    // Keep both full 1.95 m wings and at least 19 cm outside each wheel.
    const half = narrow.get(i + 1)
    if (half !== undefined) {
      bends.push(bendApron(streets, gate, dx * direction, dz * direction, half))
      continue
    }
    runs.push({
      x: gate.x + gate.uz * d,
      z: gate.z - gate.ux * d,
      ux: dx * direction,
      uz: dz * direction,
      half: gate.width / (2 * alignment),
    })
  }
  const result = fitRows(streets, runs, bends)
  result.push(golfEntrance(streets))
  for (const row of [...fitRows(streets, recentEntrances(streets)), ...turning]) {
    const [x, z, , , half] = row
    if (result.some(([a, b, , , other]) => Math.hypot(x - a, z - b) <= half + other + 2 * kerbWing))
      throw new Error('Overlapping driveway returns at ' + x + ',' + z)
    result.push(row)
  }
  return result
}

function fitRows(streets: Streets, runs: ReturnType<typeof apron>[], bends: typeof runs = []) {
  const result: number[][] = []
  const hit = { kind: 0 }
  for (const run of [...runs, ...bends]) {
    const { x, z, ux, uz, half } = run
    const snap = streets.nearest(x, z)
    if (!snap || !pavingStyle(snap.segment)) continue
    // Fit the lip to the actual asphalt boundary, including its 5 cm
    // quantisation and simplification. Reject bends, junctions, narrow
    // footways and sites next to raised crossings across the entire splay.
    const offsets: number[] = []
    const bend = bends.includes(run)
    const samples = bend ? bendSamples : half > 4 ? Math.ceil((half + kerbWing) * 2) : 8
    for (let i = -samples; i <= samples; i++) {
      const u = ((half + kerbWing) * i) / samples
      const a = x + ux * u,
        b = z + uz * u
      const kind = (d: number) => {
        streets.index!.sample(a - uz * d, b + ux * d, hit)
        return hit.kind
      }
      const lo = edge(kind, snap.edge - 0.18, snap.edge + 0.18, bend ? 19 : 10)
      if (kind(lo + 0.035) !== 1 || kind(lo - 0.12) !== 2 || kind(lo - 0.39) !== 5 || kind(lo - 1.36) !== 5) break
      if (
        tables.some((t) => Math.hypot(a - uz * lo - t.x, b + ux * lo - t.z) < Math.hypot(foot, t.halfWidth) + 0.2)
      )
        break
      offsets.push(lo)
    }
    if (offsets.length !== 2 * samples + 1) continue
    const left = Math.min(...offsets),
      right = Math.max(...offsets)
    if (right - left > 0.065) continue
    const d = (left + right) / 2
    result.push([
      +(x - uz * d).toFixed(3),
      +(z + ux * d).toFixed(3),
      +ux.toFixed(7),
      +uz.toFixed(7),
      +half.toFixed(3),
    ])
  }
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = fitKerbs(loadMap().streets)
  const file = 'src/world/kerbs.json'
  const { format, resolveConfig } = await import('prettier')
  writeFileSync(file, await format(JSON.stringify(rows), { ...(await resolveConfig(file)), filepath: file }))
  console.log(rows.length, 'fitted driveway mouths')
}
