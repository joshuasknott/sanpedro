import { world } from './azahar/site.ts'
import type { Session } from './game/session.ts'
import { heading } from './math.ts'

export function startFromSearch(game: Session, search: string) {
  // A race invitation may already have opened the events screen.
  if (game.screen !== 'start' || new URLSearchParams(search).get('start') !== 'calle16') return false

  // The apron is still on the street side of the gate, inside its approach radius.
  // Aim through the opening at the timber bridge, keeping the car in reach.
  const apron = world(5.22, -8.15)
  const bridge = world(-8.55, -2.93)
  const yaw = heading(bridge.x - apron.x, bridge.z - apron.z)
  game.resetCar({ ...world(6, -11.5), yaw })
  game.walking = true
  Object.assign(game.walker, apron, { yaw, pitch: 0, speed: 0, steps: 0 })
  game.navigate()
  return true
}
