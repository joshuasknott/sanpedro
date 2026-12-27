import { clamp, distance, turn } from '../../src/math.ts'
import { fixedDt, neutral } from '../../src/game/physics.ts'
import { searchPlaces } from '../../src/game/places.ts'
import type { Session } from '../../src/game/session.ts'

// Use the same turn speed, acceleration, collisions and arrival checks as a
// player following the moving arrows. Never place the walker at a waypoint.
export function followTrail(game: Session) {
  const name = game.destination?.name || 'Map pin'
  if (!game.walking || !game.destination) throw Error('No walking destination')
  const input = { ...neutral(), boost: true }
  let steps = 0,
    metres = 0,
    climbed = 0,
    descended = 0,
    clearance = 0,
    stalled = 0
  // A cross-town path can take more than 14 simulated minutes at a run.
  // Keep a hard cap as well as the short collision timeout below.
  while (game.destination && steps++ < 1530 / fixedDt) {
    const w = game.walker,
      start = { x: w.x, z: w.z }
    const target = game.trail?.[1] ?? game.trail?.[0]
    if (!target || game.returnToCar) throw Error('No path to ' + name + ' at ' + JSON.stringify(start))
    const angle = turn(Math.atan2(w.x - target.x, w.z - target.z) - w.yaw)
    input.steer = clamp(angle / (2.12 * fixedDt), -1, 1)
    input.gas = Math.abs(angle) < 0.23 ? 1 : 0
    const before = game.deck
    game.step(fixedDt, input)
    const moved = distance(w, start)
    metres += moved
    if (before === undefined && game.deck !== undefined) climbed++
    if (before !== undefined && game.deck === undefined) descended++
    if (game.deck !== undefined) clearance = Math.max(clearance, game.deck - game.streets.surface(w.x, w.z))
    stalled = moved < 0.0005 && input.gas ? stalled + 1 : 0
    if (stalled > 70) throw Error('Walk blocked on route to ' + name + ' at ' + JSON.stringify(start))
  }
  if (game.destination || !game.walking)
    throw Error('Could not reach ' + name + ' on foot at ' + JSON.stringify(game.walker))
  return {
    name,
    metres: Math.round(metres),
    seconds: Math.round(steps * fixedDt),
    climbed,
    descended,
    clearance: Math.round(clearance * 10) / 10,
  }
}

export function bajaWalk(game: Session) {
  game.title()
  game.roam()
  game.exitOrEnter()
  const parked = { x: game.car.x, z: game.car.z }
  const beach = followTrail(game)
  if (beach.metres < 900 || beach.metres > 1300 || !game.save.found.has(0)) throw Error('Incomplete Calle 8 walk')
  game.navigate(6)
  const promenade = followTrail(game)
  if (!game.save.found.has(6) || promenade.metres < 2100) throw Error('Incomplete beach promenade')
  game.rescue()
  if (game.walking || distance(game.car, parked) > 0.01) throw Error('Lost parked car')
  game.exitOrEnter()
  game.navigate(undefined, searchPlaces(game.streets, 'Centro Comercial Guadalmina')[0])
  const shops = followTrail(game)
  game.navigate(2)
  const chapel = followTrail(game)
  for (const route of [shops, chapel]) {
    if (route.climbed !== 1 || route.descended !== 1 || route.clearance < 5)
      throw Error('Missed overpass ' + JSON.stringify(route))
  }
  return [beach, promenade, shops, chapel]
}
