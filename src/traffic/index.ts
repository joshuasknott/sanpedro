import type { PerspectiveCamera } from 'three'
import { clamp, type Pose } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Flow } from './flow.ts'
import { parking } from './parking.ts'
import { renderer } from './render.ts'

export function createTraffic({ streets }: Assets) {
  const { cars, solids } = parking(streets)
  const traffic = new Flow(streets)
  const view = renderer(streets, cars)
  let time = 0,
    distance = 340,
    quality = 100,
    dusk = false

  function reset(x: number, z: number, parked?: Pose) {
    time = 0
    traffic.reset(x, z, parked)
    view.update(x, z, traffic.drivers, distance, quality, dusk, time)
  }

  // The scene may supply its absolute clock to preserve traffic-light phases
  // across teleports. Standalone callers can use just the six simulation inputs.
  function update(
    x: number,
    z: number,
    dt: number,
    range: number,
    evening: boolean,
    detail: number,
    now?: number,
    closed = false,
    clearance = 0,
    parked?: Pose,
    camera?: PerspectiveCamera,
  ) {
    const elapsed = clamp(dt, 0, 0.25)
    time = now ?? time + elapsed
    distance = range
    quality = detail
    dusk = evening
    if (!closed) traffic.update(x, z, elapsed, time, clearance, parked)
    else traffic.moving.length = 0
    view.update(x, z, closed ? [] : traffic.drivers, range, detail, evening, time, camera)
  }

  return { root: view.root, update, reset, solids, moving: traffic.moving }
}
