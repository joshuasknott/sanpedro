import { clamp, distance, turn } from '../../src/math.ts'
import { fixedDt, neutral } from '../../src/game/physics.ts'
import type { Session } from '../../src/game/session.ts'
import { createDriver } from './driver.ts'

// The first outing must work as one trip, without spawning at a destination,
// setting the player's position or snapping the walker to route headings.
export function beachTrip(g: Session) {
  g.title()
  g.roam()
  const trip = g.guide
  if (!trip || g.target !== 0) throw Error('Expected directions to Playa de Guadalmina')
  const drive = createDriver(trip)
  let steps = 0,
    hits = 0
  while (steps++ < 180 / fixedDt) {
    const input = drive(g.car)
    if (g.nearBeach || trip.length - g.progress < 3 + g.car.speed ** 2 / 17) {
      input.gas = 0
      input.brake = 0.62
    }
    g.step(fixedDt, input)
    if (g.car.impact > 0) hits++
    if (g.nearBeach && Math.abs(g.car.speed) < 0.36) break
  }
  if (!g.nearBeach || hits)
    throw Error('Beach drive failed near ' + Math.round(g.progress) + ' m, contacts ' + hits)
  const parked = { x: g.car.x, z: g.car.z }
  const time = g.time
  g.exitOrEnter()
  if (!g.walking || g.returnToCar || !g.trail?.length) throw Error('Missing beach path from the parked car')
  const input = neutral()
  let walked = 0
  const track = g.trail.slice(1)
  for (const waypoint of track) {
    while (g.target === 0 && distance(g.walker, waypoint) > 0.27 && walked++ < 150 / fixedDt) {
      const w = g.walker
      const delta = turn(Math.atan2(w.x - waypoint.x, w.z - waypoint.z) - w.yaw)
      input.steer = clamp(delta / (fixedDt * 2.12), -1, 1)
      input.gas = Math.abs(delta) < 0.3 ? 1 : 0
      g.step(fixedDt, input)
    }
  }
  if (!g.save.found.has(0)) throw Error('No postcard at the sea after ' + Math.round(walked * fixedDt) + ' s')
  const walkTime = g.time - time
  const atBeach = { x: g.walker.x, z: g.walker.z }
  if (!g.skimSpot) throw Error('Stone skipping unavailable at first discovery')
  g.startSkimming()
  const launch = g.skim!
  launch.press()
  const idle = neutral()
  for (let i = 0; i < 104; i++) g.step(fixedDt, idle)
  launch.release()
  for (let i = 0; i < 1200 && launch.phase !== 'result'; i++) g.step(fixedDt, idle)
  const skips = launch.flight?.count ?? 0
  if (launch.phase !== 'result' || skips < 6) throw Error('Failed to skim a stone')
  g.leaveBeachGame()
  if (!g.walking || distance(g.walker, atBeach) > 0.01) throw Error('Moved the player after the throw')
  g.rescue()
  if (g.walking || distance(g.car, parked) > 0.2) throw Error('Could not return to the parked car')
  return {
    metres: Math.round(trip.length),
    driving: Math.round(steps * fixedDt),
    walking: Math.round(walkTime),
    skips,
    hits,
  }
}
