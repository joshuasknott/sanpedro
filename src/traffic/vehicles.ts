import type { Point } from '../math.ts'

// Metres. Body and wheel dimensions are shared by rendering and collision.
export const models = [
  { name: 'Compacto', w: 0.88, l: 2.045, h: 1.47, axle: 1.275, tyre: 0.314, hood: 0.83, tail: 1.0 },
  { name: 'Berlina', w: 0.914, l: 2.32, h: 1.445, axle: 1.392, tyre: 0.326, hood: 0.81, tail: 0.97 },
  { name: 'Todocamino', w: 0.936, l: 2.24, h: 1.655, axle: 1.346, tyre: 0.356, hood: 0.935, tail: 1.08 },
]

export interface Pose extends Point {
  dx: number
  dz: number
}
export interface Disc extends Point {
  r: number
}
export interface Car {
  pose: Pose
  kind: number
  paint: number
  taxi: boolean
}

const paints = [
  0xf0f1ee, 0xe7e8e5, 0xf8f7ee, 0xe7ebec, 0xe6e4dc, 0xbbbfc1, 0xb3b9c0, 0x95999c, 0x696f72, 0x454d55, 0x323c44,
  0x21262c, 0x202325, 0x303337, 0x21354c, 0x285477, 0x287089, 0x526863, 0x837c74, 0xc9bba4, 0x8b1e2c, 0xbd3031,
  0xca562c, 0xefece6,
]

// Mix sand, pale sage and blue-grey metallics into the lighter coastal fleet.
// Keep the colour draw before the palette draw: routes and bays share this RNG.
const coastalLights = [
  0xf0f1ee, 0xc0d2de, 0xd2c1a6, 0xf8f7ee, 0xe7e8e5, 0xe7ebec, 0xb0bbaa, 0xbbbfc1, 0xb3b9c0, 0x81949d, 0x95999c,
  0x696f72, 0x82786b, 0x454d55,
]
const coastalPaints = paints.concat([
  0x264c50, 0x3c6286, 0x753e42, 0xb88965, 0x972934, 0x727b88, 0x606b5b, 0x637e89, 0xb74f30, 0x5d6264,
])

function bodyColour(baja: boolean, rng: () => number) {
  const u = rng()
  const palette = !baja ? paints : rng() < 0.45 ? coastalLights : coastalPaints
  return palette[Math.floor(u * palette.length)]
}

export function vehicle(pose: Pose, rng: () => number, driving: boolean): Car {
  const baja = pose.x < -1050 && pose.z > 1100
  const taxi = driving && rng() < (baja ? 0.022 : 0.066)
  const u = rng()
  const kind = taxi ? 1 : u < (baja ? 0.32 : 0.45) ? 0 : u < (baja ? 0.55 : 0.73) ? 1 : 2
  const paint = taxi ? 0xfafaf6 : bodyColour(baja, rng)
  return { pose, kind, paint, taxi }
}

// Three overlapping discs cover the bumpers and doors without turning
// the vehicle into a single wide obstacle across the neighbouring lane.
export function bounds(out: Disc[], i: number, car: Car) {
  const { x, z, dx, dz } = car.pose
  const { w, l } = models[car.kind]
  for (let j = -1; j <= 1; j++) {
    const disc = out[i] ?? (out[i] = { x: 0, z: 0, r: 0 })
    const shift = j * (l - w)
    disc.x = x + dx * shift
    disc.z = z + dz * shift
    disc.r = w - 0.025
    i++
  }
  return i
}
