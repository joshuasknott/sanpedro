import { world } from './azahar/site.ts'
import type { Session } from './game/session.ts'
import { heading } from './math.ts'

export function startFromSearch(game: Session, search: string) {
  // A race invitation may already have opened the events screen.
  if (game.screen !== 'start' || new URLSearchParams(search).get('start') !== 'calle16') return false

  const kerb = world(6, -11.5)
  const gate = world(3.28, -5.9)
  const yaw = heading(gate.x - kerb.x, gate.z - kerb.z)
  // Snap only the car to the lane. Start free roam without a destination.
  game.resetCar({ ...kerb, yaw })
  game.walking = true
  Object.assign(game.walker, kerb, { yaw, pitch: 0, speed: 0, steps: 0 })
  game.navigate()
  return true
}
