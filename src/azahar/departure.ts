import { distance, type Point, type Pose } from '../math.ts'
import { angle, gardenPlot, local, world } from './site.ts'
import type { GardenVisit } from './visit.ts'

export function onDriveway(car: Point) {
  return gardenPlot(car.x, car.z) && local(car.x, car.z).z < 0
}

// The two public roads are a long drive apart. Start the road route at
// the exit ahead, unless a nearby pin specifically needs the other side.
export function drivewayExit(garden: GardenVisit, car: Pose, goal: Point) {
  if (!onDriveway(car) || gardenPlot(goal.x, goal.z)) return
  const towardEast = -Math.sin(car.yaw + angle)
  const nearby = distance(car, goal) < 50
  const reference = nearby ? goal : car
  const east =
    nearby || Math.abs(towardEast) < 0.5
      ? distance(reference, garden.east.edge) < distance(reference, garden.west.edge)
      : towardEast > 0
  const gate = east ? garden.east : garden.west
  // Stay in line with the narrow part of the drive past the porch.
  const opening = gate.point((-7.1 - gate.z) / gate.dz)
  return { ...world(opening.x, opening.z), east }
}
