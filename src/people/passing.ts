import type { Collision } from '../game/collision.ts'
import type { Walker } from '../game/session.ts'
import { clamp, ease, type Pose } from '../math.ts'
import type { Traveller } from './routes.ts'

const hit = { kind: 0 }

// Refine only the last few centimetres at a pavement edge so passing
// walkers don't change lanes in visible increments as the player moves.
function limit(start: number, end: number, clear: (d: number) => boolean) {
  for (let step = 0; step < 5; step++) {
    const mid = (start + end) / 2
    if (clear(mid)) start = mid
    else end = mid
  }
  return start
}

// Work in the pavement frame at the player, not the walker's changing
// heading. In particular, the passing side must survive a U-turn and a
// replay seek. Only solitary verge routes have both sides to themselves.
export function pass(
  actor: Traveller,
  point: Pose & { distance: number },
  player: Pick<Walker, 'x' | 'z' | 'yaw' | 'speed'>,
  physics: Collision,
  umbrella: boolean,
) {
  const { nodes } = actor.path
  const surface = physics.streets.index
  const dx = point.x - player.x,
    dz = point.z - player.z
  if (!actor.path.verge || !surface || dx * dx + dz * dz > 16) return
  let near = Infinity,
    nx = 0,
    nz = 0,
    centre = 0
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1],
      b = nodes[i]
    const x = b.x - a.x,
      z = b.z - a.z
    const u = player.x - a.x,
      v = player.z - a.z
    const length = Math.hypot(x, z)
    if (!length) continue
    const t = clamp((u * x + v * z) / (length * length))
    const d2 = (u - x * t) ** 2 + (v - z * t) ** 2
    if (d2 >= near) continue
    near = d2
    nx = -z / length
    nz = x / length
    centre = -(u * nx + v * nz)
  }
  // Pass across the relative line of motion. A player crossing the pavement
  // should keep the same passing side as they cross the walker's centreline.
  // Regularise the angle for two neighbours moving at the same speed.
  const tangent = Math.cos(point.yaw) * nx - Math.sin(point.yaw) * nz
  const vx = -Math.sin(player.yaw) * player.speed,
    vz = -Math.cos(player.yaw) * player.speed
  const closing = actor.speed * tangent - (vx * nz - vz * nx)
  const lateral = vx * nx + vz * nz
  const inverse = closing / (closing * closing + 0.04)
  const slope = lateral * inverse
  const c = 1 / Math.hypot(1, slope),
    s = slope * c
  const ux = c * nx + s * nz,
    uz = c * nz - s * nx
  const along = dx * uz - dz * ux
  const across = dx * ux + dz * uz
  centre += across - (dx * nx + dz * nz)
  const encounter = -along * inverse * c
  const span = actor.mode === 'jog' ? 3.7 : 3.1
  const gap = umbrella ? 0.91 : 0.78
  // On the chapel bend a walker can be clear now but headed straight at
  // the player. Ease out from the start of the pass even on that approach.
  if (Math.abs(along) >= span || (Math.abs(across) >= gap && (!actor.singleFile || Math.abs(centre) >= gap))) return

  // Reserve the width of both shoes on the paving and a wider envelope
  // at shoulder height. The world already indexes gates, trunks and lamps.
  const radius = umbrella ? 0.69 : 0.38
  const clear = (x: number, z: number) => {
    if (physics.test(x, z, radius, false)) return false
    surface.sample(x - nx * 0.17, z - nz * 0.17, hit)
    if (hit.kind !== 5) return false
    surface.sample(x + nx * 0.17, z + nz * 0.17, hit)
    return hit.kind === 5
  }
  // Check a short corridor either side of the closest approach before
  // committing to a passing line. Prefer the smaller deviation if tied.
  function corridor(x: number, z: number, d: number) {
    return clear(x + nz * d, z - nx * d) && clear(x - nz * d, z + nx * d)
  }
  function room(d: number) {
    const x = player.x + vx * encounter + ux * d,
      z = player.z + vz * encounter + uz * d
    return clear(x, z) && corridor(x, z, 0.48) && (actor.singleFile || corridor(x, z, 1.25))
  }
  let target = 0
  // On a near head-on crossing, yield behind the player rather than
  // choosing by centimetres of drift in the predicted meeting point.
  const crossing = Math.abs(s) > 0.35 && Math.abs(centre) < 0.29
  const preferred = crossing ? (s * tangent > 0 ? -1 : 1) : centre > -0.0001 ? 1 : -1
  for (const side of [preferred, -preferred]) {
    if (side !== preferred && (Math.abs(centre) > 0.29 || crossing)) break
    for (let d = gap; d > Math.abs(target) + 0.001; d -= 0.05) {
      if (!room(side * d)) continue
      target = d === gap ? side * d : limit(side * d, side * (d + 0.05), room)
      break
    }
  }
  if (!target || (target - across) * target <= 0) return
  const t = Math.abs(along) / span
  const offset = (target - across) * (1 - ease(t))
  // Tight curves can leave less space than at the centre of the pass.
  // Clip the sweep before the first obstacle, even when the far side is clear.
  let available = 0
  const safe = (d: number) => clear(point.x + ux * d, point.z + uz * d)
  const count = Math.ceil(Math.abs(offset) / 0.12)
  for (let i = 1; i <= count; i++) {
    const d = (offset * i) / count
    if (!safe(d)) {
      available = limit(available, d, safe)
      break
    }
    available = d
  }
  point.x += ux * available
  point.z += uz * available
  point.distance += tangent * s * available
  if (available) {
    // Follow the slope of the eased offset. Fade out the correction
    // where the route itself turns across the pavement.
    point.yaw += Math.atan(
      ((Math.sign(along) * 6 * t * (1 - t) * (target - across)) / span) * (available / offset) * tangent ** 2 * c,
    )
  }
}
