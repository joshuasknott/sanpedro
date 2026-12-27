import { clamp, distance, ease, Grid, heading, inside, mix, random } from '../math.ts'
import type { Point } from '../math.ts'
import { isLandmarkArea } from '../landmarks/sites.ts'
import type { Streets } from '../world/town.ts'

export type Activity = 'walk' | 'jog' | 'ride'
export interface Path {
  nodes: Point[]
  length: number
  step: number
  bike: boolean
  promenade: boolean
  avenue: boolean
  verge: boolean
  turnRadius?: number
}
export interface Traveller {
  path: Path
  mode: Activity
  offset: number
  lane: number
  speed: number
  seed: number
  singleFile?: boolean
}

// Use the same path classes as the paving compiler. Areas (3) are outlines,
// not centrelines. Split ways at junctions, ramps, buildings and water features.
function obstacles(s: Streets) {
  const grid = new Grid<number[]>(20)
  for (const p of [...s.data.pools, ...s.data.pitches, ...s.data.parking]) {
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i])
      x1 = Math.max(x1, p[i])
      z0 = Math.min(z0, p[i + 1])
      z1 = Math.max(z1, p[i + 1])
    }
    grid.add(x0, z0, p, 3, x1, z1)
  }
  function close(p: number[], x: number, z: number, radius: number) {
    if (inside(x, z, p)) return true
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const u = p[i] - p[j],
        v = p[i + 1] - p[j + 1],
        a = x - p[j],
        b = z - p[j + 1]
      const t = clamp((a * u + b * v) / (u * u + v * v || 1))
      if ((a - t * u) ** 2 + (b - t * v) ** 2 < radius * radius) return true
    }
    return false
  }
  return (x: number, z: number, pad: number, verge: boolean) => {
    if (isLandmarkArea(x, z, pad)) return true
    for (const p of grid.at(x, z)) if (close(p, x, z, pad)) return true
    for (const { p } of s.lots.at(x, z)) if (close(p, x, z, pad)) return true
    for (const f of s.data.fountains) if ((x - f[0]) ** 2 + (z - f[1]) ** 2 < (f[2] + pad + 1) ** 2) return true
    for (const road of s.roads.at(x, z)) {
      const a = x - road.x,
        b = z - road.z,
        t = clamp(a * road.dx + b * road.dz, 0, road.length)
      if (
        (a - t * road.dx) ** 2 + (b - t * road.dz) ** 2 <
        (road.road.width * 0.5 + (verge ? 0.86 : pad + 1.15)) ** 2
      )
        return true
    }
    return false
  }
}

function pathLength(p: number[], first: number) {
  let length = 0
  for (let i = first + 2; i < p.length; i += 2) length += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
  return length
}

function samples(p: number[], first: number, length = pathLength(p, first)) {
  const count = Math.ceil(length / 2),
    step = length / count
  const centre: Point[] = []
  let start = 0
  for (let j = first + 2; j < p.length; j += 2) {
    const dx = p[j] - p[j - 2],
      dz = p[j + 1] - p[j - 1],
      d = Math.hypot(dx, dz)
    if (!d) continue
    for (; centre.length <= count && centre.length * step <= start + d + 0.0001;) {
      const t = (centre.length * step - start) / d
      centre.push({ x: p[j - 2] + t * dx, z: p[j - 1] + t * dz })
    }
    start += d
  }
  return { centre, step }
}

export function paths(s: Streets) {
  const blocked = obstacles(s),
    results: Path[] = [],
    occupied = new Grid<Point>(8)
  // On the three Guadalmina sidewalks, stop between lamp columns on the
  // pavement clear of the player trail. Keep the original way lengths as
  // sort keys so the shorter runs don't reseed other streets.
  const ways: { p: number[]; priority: number; verge: boolean }[] = [
    { p: [0, -1402.96, 1203.25, -1413.22, 1245.45], priority: 233.26, verge: true }, // Calle 15
    { p: [0, -1453.61, 1829.14, -1468.73, 1869.68], priority: 128.38, verge: true }, // Calle 9
    { p: [0, -1402.89, 1594.74, -1363.45, 1584.17], priority: 121.74, verge: true }, // Calle 8
  ]
  for (const p of s.data.paths) {
    const k = p[0]
    if (k === 3 || p[1] < -2080 || p[2] < -1150 || p[1] > 1250) continue
    // Leave the hotel construction compound and private courtyards quiet.
    if (Math.hypot(p[1] + 1284.4, p[2] - 1902.98) < 1) continue
    if (k === 0 && ((p[1] < -970 && p[2] < 1350) || (p[1] > 110 && p[2] > 120 && p[2] < 600))) continue
    const length = pathLength(p, 1)
    if (length > [95, 150, 66][k]) ways.push({ p, priority: length, verge: false })
  }

  // Prefer continuous avenues where two mapped ways coincide or overlap.
  ways.sort((a, b) => b.priority - a.priority)
  for (const { p, priority, verge } of ways) {
    const length = verge ? pathLength(p, 1) : priority
    const bike = p[0] === 1,
      avenue = p[0] === 2
    const promenade = avenue && s.shore(p[1]) - p[2] < 140 && p[2] > 0
    const pad = verge ? 0.74 : promenade ? 2.5 : bike ? 1.85 : avenue ? 1.5 : 1.08
    const { centre, step } = samples(p, 1, length)
    const min = verge ? 23 : bike ? 135 : avenue ? 62 : 80
    // The OSM line through the sand precedes the post-and-rope enclosures,
    // loungers and rescue post. Walk round their ends, including the return lane.
    function dodge(x: number, z: number, r: number, dx: number, dz: number) {
      for (const v of centre) {
        const t = ease(1 - Math.hypot(v.x - x, v.z - z) / r)
        v.x += dx * t
        v.z += dz * t
      }
    }
    if (p[1] < -1500 && p[2] > 2200 && length > 1600) {
      dodge(-1467, 2104, 15, -0.72, -1.27)
      dodge(-1369, 1999, 14, 0.63, 1.01)
      dodge(-1186, 1836, 47, -0.77, -0.86)
      dodge(-1059, 1740, 15, -1.69, -2.28)
    }
    if (bike && p[1] > 420 && p[2] < -250) dodge(560, -411, 9, 0.44, 0.53)
    let run: Point[] = []
    function finish() {
      if (run.length * step > min + 8) {
        const nodes = run.slice(2, -2)
        results.push({ nodes, length: (nodes.length - 1) * step, step, bike, promenade, avenue, verge })
        for (const n of nodes) occupied.add(n.x, n.z, n, 2.5)
      }
      run = []
    }
    for (let i = 1; i < centre.length - 1; i++) {
      const a = centre[i - 1],
        b = centre[i],
        c = centre[i + 1]
      const x = (a.x + 2 * b.x + c.x) / 4,
        z = (a.z + 2 * b.z + c.z) / 4
      if (
        distance(a, c) < step * (bike ? 1.95 : 1.8) ||
        z >= s.shore(x) - 16 ||
        x < -2050 ||
        x > 1260 ||
        z < -1120 ||
        blocked(x, z, pad, verge) ||
        blocked((x + a.x) / 2, (z + a.z) / 2, pad, verge) ||
        occupied.at(x, z).some((n) => (n.x - x) ** 2 + (n.z - z) ** 2 < 5)
      )
        finish()
      else run.push({ x, z })
    }
    finish()
  }
  return results
}

export function travellers(routes: readonly Path[]) {
  const people: Traveller[] = [],
    rand = random(823)
  for (let path of routes) {
    const { bike, promenade, length, nodes, avenue } = path
    const { x, z } = nodes[nodes.length >> 1]
    const central = Math.abs(z + x * 0.72 + 260) < 100 && x > -530 && x < 340
    const busy = avenue && x > -350 && x < 130 && z < -350
    const spacing = bike
      ? central
        ? 140
        : 200
      : promenade
        ? 33
        : busy
          ? 38
          : central
            ? 56
            : avenue
              ? 95
              : x < -960
                ? 260
                : 145
    const jogging = !bike && ((path.verge && z < 1450) || (!avenue && !central && x > -980 && rand() < 0.36))
    const mode = bike ? 'ride' : jogging ? 'jog' : 'walk'
    // The pedestrian block of Marqués del Duero has room for companions.
    // Use one return duration even on the inside line, so the walkers stay
    // together around both ends and never catch the group in front.
    const duero =
      avenue &&
      distance(nodes[0], { x: -89.2, z: -382.3 }) < 3 &&
      distance(nodes[nodes.length - 1], { x: -118, z: -526.5 }) < 3
    const count = duero ? 4 : path.verge ? 1 : Math.max(1, Math.round(length / spacing))
    if (duero) path = { ...path, turnRadius: 1.65 }
    // A lane shares its mean pace. Small independent speed changes keep
    // neighbours from marching in step without accumulating overtakes.
    function lane(activity: Activity, side: number, n: number, speed: number) {
      const shift = rand(),
        turn = turnLength(activity, path.turnRadius ?? side, speed)
      // Leave every third slot free for a pair on the avenue.
      const circuit = 2 * (length + turn),
        slots = duero ? n + 2 : n
      for (let i = 0; i < n; i++) {
        const slot = duero ? i + Math.floor(i / 2) : i
        const typical = ((slot + shift + (rand() - 0.5) * 0.4) * circuit) / slots
        const offset = path.verge && activity === 'jog' ? length * 0.69 : typical
        const seed = rand()
        people.push({ path, mode: activity, lane: side, offset, speed, seed })
      }
      if (duero) {
        for (const [slot, inner, outer] of [
          [2.4, 0.09, 0.29],
          [5.6, 0.04, 0.07],
        ]) {
          const offset = (slot * circuit) / slots
          people.push(
            { path, mode: 'walk', lane: 0.65, offset, speed, seed: inner },
            { path, mode: 'walk', lane: 1.65, offset: offset + 0.25, speed, seed: outer },
          )
        }
      }
    }
    lane(
      mode,
      path.verge ? (mode === 'jog' ? 0.41 : 0.19) : bike ? 0.69 : avenue ? 0.63 : 0.44,
      count,
      mode === 'ride' ? 3.6 + rand() : mode === 'jog' ? 2.48 + rand() * 0.48 : 1.13 + rand() * 0.32,
    )
    if (promenade) lane('jog', 1.75, Math.max(1, Math.round(length / 108)), 2.62 + rand() * 0.18)
  }
  // Plaza de la Iglesia: cross in front of the church steps and follow
  // the clear strip between the northern pergola and the fountain jets.
  function plaza(u: number, v: number, endU: number, endV: number, phase: number, seed: number) {
    const point = (u: number, v: number) => ({
      x: -141.62 + u * Math.cos(0.202) + v * Math.sin(0.202),
      z: -757.14 - u * Math.sin(0.202) + v * Math.cos(0.202),
    })
    const nodes = [point(u, v), point(endU, endV)],
      length = distance(nodes[0], nodes[1])
    const path: Path = { nodes, length, step: length, bike: false, promenade: false, avenue: true, verge: false }
    const speed = 1.07 + seed * 0.31
    people.push(
      { path, mode: 'walk', lane: 0.59, offset: phase, speed, seed },
      { path, mode: 'walk', lane: 0.59, offset: phase + length * 0.81, speed, seed: seed + 0.11 },
    )
  }
  plaza(-18, 10, -18, -15, 8, 0.09)
  plaza(-13, -4.48, 16, -4.48, 18, 0.04)

  // Dry sand on opposite flanks of the two boardwalks. Leave the approaches
  // and the views down both throwing lanes open, even on the return arcs.
  function beach(from: Point, to: Point, turnRadius: number): Path {
    const length = distance(from, to)
    return {
      nodes: [from, to],
      length,
      step: length,
      bike: false,
      promenade: false,
      avenue: false,
      verge: false,
      turnRadius,
    }
  }
  const playa = beach({ x: -1399, z: 2086 }, { x: -1451, z: 2116 }, 1.82)
  const calle12 = beach({ x: -1157, z: 1851 }, { x: -1116, z: 1824 }, 0.94)
  // The companions share the outer lane's turn time, as on Marqués del Duero.
  const offset = playa.length - 9
  people.push(
    { path: playa, mode: 'walk', lane: 0.74, offset, speed: 1.13, seed: 0.02 },
    { path: playa, mode: 'walk', lane: 1.82, offset: offset + 0.17, speed: 1.13, seed: 0.16 },
    { path: calle12, mode: 'walk', lane: 0.94, offset: calle12.length - 15, speed: 1.32, seed: 0.07 },
  )
  people.push(...neighbours())
  return people
}

// Footways in Guadalmina Baja (© OpenStreetMap contributors, ODbL).
// Use fixed phases so adding a local trip never reseeds the existing avenues.
export function neighbours() {
  const locals: Traveller[] = []
  function outing(mode: 'walk' | 'jog', speed: number, seed: number, offset: number, line: number[], lane = 0.215) {
    const { centre, step } = samples(line, 0)
    const path: Path = {
      nodes: centre,
      length: (centre.length - 1) * step,
      step,
      bike: false,
      promenade: false,
      avenue: false,
      verge: true,
    }
    locals.push({ path, mode, speed, seed, offset, lane, singleFile: true })
  }

  // East path from the chapel past the play area. Turn before the fork.
  outing(
    'walk',
    1.09,
    0.2,
    92,
    [
      -1404.44, 841.65, -1399.94, 840.39, -1391.05, 835.17, -1384.71, 831.93, -1379.64, 826.92, -1375.06, 817.43,
      -1372.16, 804.88, -1372.01, 791.99, -1373.99, 777.73, -1373.21, 763.36, -1369.61, 755.32, -1362.51, 742.87,
      -1350.86, 733.64,
    ],
  )
  // Calle 16 has an unusually wide north pavement. Keep well inside the
  // player's outer line and finish the run before the road curves away.
  outing('walk', 1.27, 0.44, 199, [-1437.65, 934.22, -1350.16, 1052.93])
  outing('jog', 2.58, 0.28, 72, [-1331.58, 1071, -1163.01, 1213.73])
  // Calle 8 at the north entrance and on the western pavement by the fairway.
  // One walker here replaces the second runner on the short Calle 15 circuit.
  outing('walk', 1.39, 0.72, 42, [-1598.61, 1048.28, -1594.1, 1149.94], 0.13)
  outing('walk', 1.25, 0.76, 17, [-1579.77, 1339.89, -1576.39, 1391.57], 0.18)
  // The long return on Calle 11 avoids both entrances.
  outing('jog', 2.83, 0.16, 118, [-1264.81, 1654.94, -1320.21, 1573.59])
  // At the beach end of Calle 12, turn tightly between the wall and kerb.
  outing('walk', 1.12, 0.08, 103, [-1181.83, 1666.69, -1148.56, 1722.24], 0.12)
  // Calle 13's eastern pavement leaves the opposite side free for the
  // walking directions to the beach. Pueblo already has a walker at its gate.
  outing('walk', 1.18, 0.68, 50, [-1081.32, 1570.34, -1055.46, 1627.47], 0.18)
  // Back towards Calle 13 from the east side of Calle 8.
  outing('walk', 1.32, 0.96, 54, [-1164.72, 1399.75, -1115.88, 1349.23])
  // Skirt the lamp columns on Calles 14 and 5.
  outing(
    'jog',
    2.38,
    0.52,
    48,
    [
      -1373.44, 1142.63, -1385.66, 1121.51, -1387.4, 1117.89, -1389.43, 1114.44, -1391.73, 1111.16, -1403.25,
      1091.71,
    ],
  )
  outing(
    'walk',
    1.21,
    0.36,
    15,
    [
      -1151.43, 1125.71, -1168.66, 1111.24, -1171.92, 1108.89, -1174.97, 1106.3, -1177.81, 1103.47, -1195.66,
      1088.18,
    ],
  )
  // On Calle 6A the wall leaves no room to pass the first lamp.
  outing('jog', 2.76, 0.4, 22, [-608.79, 1286.43, -591.54, 1310.51])

  // Public pavement outside the Calle 10 works. Follow the inside of
  // both bends and turn short of the apartment parking entrance.
  outing(
    'walk',
    1.16,
    0.52,
    46,
    [
      -1386.85, 1704.26, -1364.6, 1713.26, -1362.33, 1714.09, -1360.44, 1715.53, -1351.6, 1722.73, -1349.83,
      1724.17, -1348.6, 1726.02, -1345.99, 1730.93, -1341.15, 1739.18,
    ],
    0.16,
  )
  // The west pavement of Calle 3 continues uninterrupted across the bend.
  outing('walk', 1.36, 0.24, 55, [-759.71, 963.39, -704.39, 1038.88], 0.16)
  // South side of Calle 6. Bow out towards the garden to pass the lamp.
  outing(
    'walk',
    1.28,
    0.56,
    13,
    [
      -766.39, 1306.67, -786.18, 1301.87, -788.72, 1301.48, -790.86, 1301.37, -794.39, 1300.7, -806.42, 1300.03,
      -807.61, 1300.01, -814.18, 1302.02,
    ],
    0.16,
  )
  return locals
}

// Spend more time in the semicircular returns. Use a smooth derivative
// at both ends of the bend so the rider brakes before reversing course.
function turnLength(mode: Activity, lane: number, speed: number) {
  return Math.max(1.35 * speed, Math.PI * lane * (mode === 'ride' ? speed / 0.87 : mode === 'jog' ? 1.8 : 1.12))
}
export function travel(actor: Traveller, time: number) {
  const { path, mode, offset, lane, speed, seed } = actor
  const { length, nodes, step } = path
  const arc = Math.PI * lane,
    turn = turnLength(mode, path.turnRadius ?? lane, speed),
    half = length + turn
  const clock = speed * time + offset + 0.35 * Math.sin(time * 0.31 + seed * 29)
  const lap = Math.floor(clock / half),
    elapsed = clock - lap * half,
    sign = lap % 2 ? -1 : 1
  const bend = clamp((elapsed - length) / turn)
  const near = Math.min(elapsed, length - elapsed),
    slow = mode === 'ride' ? 8 : 2
  const brake = Math.max(0, near) * (1 - arc / turn) * clamp(1 - near / slow) ** 2
  const along = Math.min(length, elapsed) + (elapsed < length / 2 ? -brake : brake)
  const f = (sign === 1 ? along : length - along) / step
  const i = clamp(Math.floor(f), 0, nodes.length - 2)
  const a = nodes[i],
    b = nodes[i + 1],
    prev = nodes[Math.max(i - 1, 0)],
    next = nodes[Math.min(i + 2, nodes.length - 1)]
  const u = mix(b.x - prev.x, next.x - a.x, f - i),
    v = mix(b.z - prev.z, next.z - a.z, f - i)
  const inv = sign / Math.hypot(u, v),
    dx = u * inv,
    dz = v * inv
  const angle = Math.PI * bend
  // The Calle 15 runner needs room just before each tight turn.
  // Solo trips retrace one line past lamps and widen out for the turn.
  const wander = 0.055 * Math.sin(clock * 0.27 + seed * 52)
  let lateral = lane + wander
  if (actor.singleFile) lateral *= 1 - ease(near / 7)
  else if (path.verge && mode === 'jog')
    lateral = mix(0.32, lane + (wander - 0.23) * ease(near / 12), ease(near / 1.25))
  const side = lateral * Math.cos(angle)
  const forward = lane * Math.sin(angle)
  return {
    x: mix(a.x, b.x, f - i) - dz * side + dx * forward,
    z: mix(a.z, b.z, f - i) + dx * side + dz * forward,
    yaw: heading(dx, dz) + angle,
    distance: lap * (length + arc) + along + arc * bend,
    turning: Math.sin(angle),
  }
}
