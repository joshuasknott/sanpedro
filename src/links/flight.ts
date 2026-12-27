export type Point = { x: number; z: number }
export type Shot = {
  start: Point
  pin: Point
  yaw: number
  power: number
  club: number
  wind: Point
  tee: boolean
}

type Surface = { y: number; kind: number; dx: number; dz: number }
type Frame = Point & { y: number }

// Range includes the run on a level green in still air. Loft is the launch angle in degrees.
export const clubs = [
  { name: '5 iron', range: 175, loft: 18 },
  { name: '8 iron', range: 140, loft: 25 },
  { name: 'Wedge', range: 100, loft: 34 },
  { name: 'Lob wedge', range: 55, loft: 43 },
  { name: 'Chip', range: 25, loft: 19 },
  { name: 'Putter', range: 14, loft: 0 },
]

const dt = 1 / 120,
  g = 9.81,
  radius = 0.022
// Rough, fairway, tee, green, apron, sand, bunker rim, gravel.
const resistance = [3.6, 1.55, 1.7, 0.72, 1.1, 7, 4, 1.9]
const firmness = [0.53, 1.06, 1, 1, 0.97, 0.18, 0.4, 1.28]
const spin = [0.0032, 0.0036, 0.0038, 0.0033, 0.0018]
const skid = [0.14, 0.128, 0.11, 0.085, 0.253]
// Fit speed / sqrt(power) to level-green totals by inverting the integrator at
// 120 power settings per club. Avoid a trajectory search on every preview.
const launch = [
  [48.95202, 1.9774, 0.35554, 3.8883, -0.65175],
  [39.77007, 2.22102, 0.88096, 1.61813, -0.14827],
  [31.38424, 2.32307, 0.63275, 0.58154, -0.02176],
  [22.83657, 1.56313, 0.19729, 0.11124, -0.01079],
  [15.50876, 0.54068, 0.33672, -0.46591, 0.2084],
]

function bounded(value: number, min: number, max: number) {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0
}

export function simulate(shot: Shot, sample: (x: number, z: number) => Surface) {
  const club = Math.trunc(bounded(shot.club, 0, clubs.length - 1))
  const { range, loft } = clubs[club]
  const p = bounded(shot.power, 0, 1)
  let x = Number.isFinite(shot.start.x) ? shot.start.x : 0
  let z = Number.isFinite(shot.start.z) ? shot.start.z : 0
  // Treat invalid terrain like the edge of the course, including missing elevations.
  function read(x: number, z: number) {
    const s = sample(x, z)
    return Number.isFinite(s.y + s.dx + s.dz) && Number.isInteger(s.kind) ? s : { y: 0, dx: 0, dz: 0, kind: -1 }
  }
  let ground = read(x, z)
  let y = ground.y + (shot.tee ? 0.038 : radius)
  const frames: Frame[] = [{ x, y, z }]
  const result = { frames, firstBounce: 0, holed: false, hazard: false }
  if (!p || ground.kind < 0 || ground.kind >= 8) {
    result.hazard = ground.kind >= 8
    return result
  }

  const yaw = Number.isFinite(shot.yaw) ? shot.yaw : 0
  const fx = -Math.sin(yaw),
    fz = -Math.cos(yaw)
  const wx = bounded(shot.wind.x, -30, 30),
    wz = bounded(shot.wind.z, -30, 30)
  const lie = shot.tee ? 2 : ground.kind
  let rolling = loft === 0
  let vx: number,
    vz: number,
    vy = 0
  if (rolling) {
    // v² = 2ad. Use the green speed even off the green so the fringe can slow a putt.
    const speed = Math.sqrt(2 * resistance[3] * range * p)
    vx = fx * speed
    vz = fz * speed
  } else {
    const [a, b, c, d, e] = launch[club]
    const strike = lie === 5 ? (loft >= 30 ? 0.88 : 0.76) : lie === 6 ? 0.89 : lie === 0 ? 0.96 : 1
    const speed = Math.sqrt(p) * (a + p * (b + p * (c + p * (d + p * e)))) * strike
    const angle = (loft * Math.PI) / 180
    vx = fx * speed * Math.cos(angle)
    vz = fz * speed * Math.cos(angle)
    vy = speed * Math.sin(angle)
  }

  let impacts = 0,
    rim = false
  const maxCaptureSpeed = Math.min(1.68, 1 + 0.1 * Math.hypot(shot.pin.x - x, shot.pin.z - z))
  for (let i = 1; i <= 18 * 120; i++) {
    if (!rolling) {
      // Quadratic drag in moving air. Backspin lifts about the original transverse axis.
      const u = vx - wx,
        w = vz - wz
      const air = Math.sqrt(u * u + vy * vy + w * w)
      const drag = 0.0046 * air,
        lift = impacts ? 0 : spin[club] * air
      const ax = -drag * u - lift * vy * fx
      const az = -drag * w - lift * vy * fz
      const ay = -g - drag * vy + lift * (u * fx + w * fz)
      const mx = dt * (vx + (ax * dt) / 2),
        mz = dt * (vz + (az * dt) / 2)
      const my = dt * (vy + (ay * dt) / 2)
      const next = read(x + mx, z + mz)
      const gap = y - ground.y - radius
      const endGap = y + my - next.y - radius
      // Resolve first contact within the tick, even at iron speeds.
      const hit = endGap <= 0
      const step = hit && gap > 0 ? gap / (gap - endGap) : 1
      x += step * mx
      z += step * mz
      y += step * my
      vx += step * dt * ax
      vy += step * dt * ay
      vz += step * dt * az
      ground = hit ? read(x, z) : next
      if (hit) {
        y = ground.y + radius
        if (!impacts) result.firstBounce = i
        const { kind, dx, dz } = ground
        if (kind >= 0 && kind < 8) {
          // Split into normal rebound and tangential skid. Soft lies absorb both.
          const normal = Math.max(0, (dx * vx + dz * vz - vy) / (1 + dx * dx + dz * dz))
          const keep = impacts ? 1 - 0.04 * Math.min(normal, 3) : skid[club] * firmness[kind]
          const hop = normal * (impacts ? 0.21 : 0.115) * firmness[kind]
          rolling = ++impacts >= 3 || hop < (g * dt) / 2
          const rebound = rolling ? 0 : hop
          vx = keep * (vx - dx * normal) - dx * rebound
          vz = keep * (vz - dz * normal) - dz * rebound
          vy = vx * dx + vz * dz + rebound * (1 + dx * dx + dz * dz)
        }
      }
    } else {
      const { dx, dz, kind } = ground
      // Gravitational acceleration of a rolling sphere projected onto the turf.
      const slope = ((5 / 7) * g) / (1 + dx * dx + dz * dz)
      const speed = Math.sqrt(vx * vx + vz * vz)
      const decel = resistance[kind]
      const h = Math.min(dt, speed / decel)
      const ux = vx - slope * dx * h,
        uz = vz - slope * dz * h
      const scale = Math.max(0, 1 - (decel * h) / Math.max(1e-9, Math.sqrt(ux * ux + uz * uz)))
      const mx = (h * (vx + ux * scale)) / 2,
        mz = (h * (vz + uz * scale)) / 2
      vx = ux * scale
      vz = uz * scale
      x += mx
      z += mz
      ground = read(x, z)
      y = ground.y + radius
    }

    frames.push({ x, y, z })
    if (y <= ground.y + radius && (ground.kind < 0 || ground.kind >= 8)) {
      result.hazard = ground.kind >= 8
      break
    }
    if (!rolling) continue
    const speed = Math.sqrt(vx * vx + vz * vz)
    const px = shot.pin.x - x,
      pz = shot.pin.z - z
    const r2 = px * px + pz * pz
    if (!rim && r2 < 0.13 ** 2 && (px * vx + pz * vz <= 0 || speed < 0.02)) {
      // Evaluate at closest approach. A dying putt gets a little help at the edge.
      const capture = 0.12 - 0.034 * speed
      if (speed <= maxCaptureSpeed && r2 <= capture * capture) {
        const bottom = read(shot.pin.x, shot.pin.z).y - 0.08
        for (let j = 1; j <= 22; j++) {
          const t = j / 22
          frames.push({ x: x + px * t, z: z + pz * t, y: y + (bottom - y) * t * t })
        }
        result.holed = true
        break
      }
      rim = true
      if (r2 < 0.095 ** 2 && speed >= 0.02 && speed < 3) {
        const turn = ((vx * pz - vz * px) * 8) / speed
        const damp = 0.8 / Math.sqrt(1 + turn * turn)
        const oldX = vx
        vx = damp * (vx - turn * vz)
        vz = damp * (vz + turn * oldX)
      }
    }
    if (speed < 0.02) break
  }
  return result
}
