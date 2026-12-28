import type { Site } from '../heritage/site.ts'
import { random } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { paddle, sword } from './leaves.ts'

// Fold both sides down from the rachis. The feather swatch occupies the
// upper left quarter of the entry planting atlas, with its stem at u=.25.
function frond(batch: Batch, [x, y, z]: V, turn: number, size: number, age: number) {
  const c = Math.cos(turn),
    s = Math.sin(turn)
  const length = size * (0.37 + 0.89 * age)
  const width = size * (0.18 + 0.13 * age)
  const lift = size * (1.96 + 0.54 * age)
  const bend = size * (0.21 + 1.68 * age)
  const light = 1.32 - 0.34 * age
  for (let i = 0; i <= 3; i++) {
    const t = i / 3
    const run = length * t
    for (let j = -1; j <= 1; j++) {
      const side = width * j
      const fold = Math.abs(side) * (0.11 + 0.43 * t)
      const roll = side * t * 0.41 * Math.sin(turn * 2)
      const point: V = [
        x + c * run - s * side,
        y + lift * t - bend * t * t - fold + roll,
        z + (s * run + c * side) * 0.38,
      ]
      const k = batch.vertex(point, 0xebfff3, 0.25 * (j + 1), 0.5 + t * 0.5, light * (0.49 + 0.77 * t))
      if (i && j > -1) {
        batch.triangle(k - 4, k - 3, k)
        batch.triangle(k - 4, k, k - 1)
      }
    }
  }
}

// Close detail only. Fill the space between the existing hedge crowns and
// the low flowers, keeping the long leaves turned along the narrow bed.
export function border(site: Site, sprays: Batch) {
  const rand = random(13581)
  const root = (x: number, z: number): V => [x, site.ground(x, z) - 0.025, z]

  // The western groups lean out of the three upright clumps. A taller
  // double fan fills the bend opposite the bridge, just behind the palms.
  // Long, older blades curl below the younger rolled leaves.
  for (const [x, z, turn, reach, rise, fall, width, roll] of [
    [-17.98, -9.4, 2.96, 0.97, 2.21, 0.87, 0.21, -0.22],
    [-17.98, -9.4, 0.88, 1.06, 2.57, 0.71, 0.29, 0.26],
    [-15.46, -9.63, 2.86, 1.23, 2.78, 0.88, 0.24, -0.38],
    [-15.46, -9.63, 1.05, 0.88, 2.28, 0.63, 0.29, 0.28],
    [-11.78, -9.54, 2.94, 1.35, 2.66, 1.14, 0.27, 0.33],
    [-11.78, -9.54, 0.81, 1.13, 2.77, 0.74, 0.31, -0.3],
    [-11.78, -9.54, 1.95, 0.67, 2.45, 0.8, 0.29, -0.37],
    [-9.76, -9.36, 3.23, 1.33, 2.93, 0.94, 0.3, 0.23],
    [-9.76, -9.36, 1.98, 0.79, 3.19, 0.19, 0.19, -0.42],
    [-9.76, -9.36, 0.99, 1.08, 2.88, 0.86, 0.32, -0.27],
    [-9.76, -9.36, 2.51, 1.29, 2.48, 1.04, 0.26, 0.36],
    [-8.64, -8.98, 3.44, 1.32, 2.71, 0.88, 0.28, -0.16],
    [-8.64, -8.98, 2.14, 0.89, 3.03, 0.34, 0.27, 0.32],
    [-8.64, -8.98, 0.23, 1.16, 2.43, 0.77, 0.27, -0.22],
    [-8.64, -8.98, 1.33, 1.02, 2.49, 0.84, 0.3, 0.38],
  ]) {
    const age = (fall / rise) * 1.85
    const tint = age < 0.3 ? 0x80a649 : age > 0.7 ? 0x5c8346 : 0x417b50
    paddle(site.fine, root(x, z), turn, reach, rise, fall, width, age, roll, tint, 1.13 + 0.33 * rand(), 0.42)
  }

  // Arching feather palms staggered between the broader blades. Leave
  // openings at the ground lights and under the two large trunks.
  for (const [x, z, size, count] of [
    [-16.61, -9.61, 0.83, 5],
    [-12.94, -9.64, 0.97, 6],
    [-10.97, -9.46, 1.08, 7],
    [-7.73, -8.94, 1.14, 8],
  ]) {
    const base = root(x, z)
    for (let i = 0; i < count; i++) {
      const age = (i + rand()) / count
      frond(sprays, base, x + i * 2.4, size * (0.92 + 0.17 * rand()), age)
    }
  }

  // Plum cordylines below the feather tips, with a few sunlit copper
  // margins. The established scarlet flowers continue around the bend.
  for (const [x, z, r, count] of [
    [-18.32, -9.19, 0.43, 7],
    [-15.89, -9.49, 0.35, 6],
    [-11.02, -9.29, 0.43, 8],
    [-8.34, -8.84, 0.49, 9],
    [-6.54, -8.41, 0.53, 9],
  ]) {
    const base = root(x, z)
    for (let i = 0; i < count; i++) {
      const age = (i + rand()) / count
      const tint = i % 4 === 0 ? 0x9d4340 : i % 2 ? 0x682539 : 0x813248
      sword(
        site.fine,
        base,
        x + 2.4 * i,
        r * (0.18 + age * 0.78),
        r * (1.81 - 0.33 * age),
        r * age * 1.04,
        r * 0.119,
        (rand() - 0.5) * 0.35,
        tint,
        1.24,
      )
    }
  }
}
