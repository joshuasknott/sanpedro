import type { Pose } from '../math.ts'

export interface Position {
  x: number
  y: number
  z: number
}
export interface Station extends Pose {
  y: number
  name: string
}
export interface Splash extends Position {
  at: number
  yaw: number
  strength: number
  last: boolean
}

export type Water = (x: number, z: number, time: number) => number
// Coordinates relative to the feet. The throwing rig faces local -Z,
// right is +X, the hand releases at swing=0.
export const release = { x: 0.57, y: 1.02, z: -0.43 }
