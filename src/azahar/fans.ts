import { random } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'

// The three Washingtonias on the pool island are pruned back to open
// heads. The long, bare stalk curves before the folded fan opens out.
export function islandFans(main: Batch, fine: Batch, sprays: Batch, [x, y, z]: V, yaw: number, count: number) {
  const rand = random(Math.round(3961 * yaw))
  for (let i = 0; i < count; i++) {
    const age = (i + 0.5 * rand()) / count
    const turn = yaw + i * 2.4 + (rand() - 0.5) * 0.43
    const c = Math.cos(turn),
      s = Math.sin(turn)
    const pitch = 1.36 - 2.04 * age + (rand() - 0.5) * 0.32
    const length = 0.96 + 0.29 * rand() + 0.21 * age
    const run = length * Math.cos(pitch),
      rise = length * Math.sin(pitch)
    const point = (r: number, h: number, w: number): V => [
      x + c * r - s * w,
      y + 0.09 - 0.29 * age + h,
      z + s * r + c * w,
    ]
    const stalk = (t: number, side: number, keel: number) => {
      const width = 0.043 - 0.024 * t
      const lift = 0.47 * t * (1 - t) + width * keel
      return point(run * t - lift * Math.sin(pitch), rise * t + lift * Math.cos(pitch), width * side)
    }
    const dry = age > 0.87
    const light = 0.78 + rand() * 0.22
    const rib = dry ? 0xd2ab56 : 0xcad25d
    for (const t of [0, 0.5, 1]) {
      const a = main.vertex(stalk(t, -1, 0), rib, 0, 0, (0.48 + t) * light)
      main.vertex(stalk(t, 1, 0), rib, 0, 0, (0.51 + t) * light)
      main.vertex(stalk(t, 0, -1), 0x95a14e, 0, 0, 0.38 + t)
      main.vertex(stalk(t, 0, 1), 0x95a14e, 0, 0, 0.49 + t)
      if (t)
        for (const k of [a, a + 2]) {
          main.triangle(k - 4, k - 3, k + 1)
          main.triangle(k - 4, k + 1, k)
        }
    }

    // Unfold from the end of the petiole. Tilt the entire fan about
    // that joint, so the young, nearly vertical blades retain their pleats.
    const tilt = pitch - 0.18 + 0.2 * rand()
    const radius = 0.63 + 0.19 * rand() + 0.13 * age
    const opening = 0.69 + 0.4 * rand() + age * 0.34
    const roll = (rand() - 0.5) * 0.53
    const blade = (t: number, side: number) => {
      const along = t * radius * Math.cos(side * opening)
      const width = t * radius * Math.sin(side * opening)
      const fold = t * (0.058 * Math.cos(side * 6.28) + roll * side - 0.18 * side * side - 0.14 * t)
      return point(
        run + along * Math.cos(tilt) - fold * Math.sin(tilt),
        rise + along * Math.sin(tilt) + fold * Math.cos(tilt),
        width,
      )
    }
    const green = dry ? 0x938937 : age < 0.23 ? 0x839b39 : i % 2 ? 0x728934 : 0x617e40
    const base = main.vertex(point(run, rise, 0), rib, 0, 0, light * 0.68)
    const tint = dry ? 0xffe39d : age < 0.23 ? 0xf6ff9b : i % 2 ? 0xe0ff91 : 0xcdf9c2
    const fringe = dry ? 0xffaa61 : age > 0.71 ? 0xffde83 : tint
    const mirror = rand() < 0.5 ? -1 : 1
    const sag = 0.43 + 0.2 * rand() + age * 0.22
    const drift = 0.22 * (rand() - 0.5)
    let previous = 0
    for (let j = 0; j <= 4; j++) {
      const side = j * 0.5 - 1
      const root = blade(0.57, side)
      const bend = blade(1, side)
      const pleat = light * (j % 2 ? 0.72 : 1)
      const edge = main.vertex(root, green, 0, 0, pleat)
      if (j) main.triangle(base, edge, previous)
      previous = edge

      // The porch swatch supplies the fine radial splits. After the bend
      // the ribbons hang almost vertically, independent of the stalk angle.
      const u = (224 + 28.5 * side * mirror) / 256
      const reach = 0.105 + 0.27 * Math.max(0, tilt) + rand() * 0.12
      const drop = sag * (0.83 + 0.33 * rand()) * (1 - Math.max(0, tilt) * 0.44)
      const tip: V = [bend[0] + c * reach - s * drift, bend[1] - drop, bend[2] + s * reach + c * drift]
      const a = sprays.vertex(root, tint, u, 140 / 256, pleat)
      const b = sprays.vertex(bend, tint, u, 154 / 256, light)
      const d = sprays.vertex(tip, fringe, u, 171 / 256, pleat)
      if (j) {
        sprays.triangle(a - 3, a, b)
        sprays.triangle(a - 3, b, b - 3)
        sprays.triangle(b - 3, b, d)
        sprays.triangle(b - 3, d, d - 3)
      }
      // Narrow ribs keep the living silhouette in the shadow. A few
      // longer, loose strands catch the light below the cutout fringe.
      if (j % 2) {
        main.triangle(
          edge,
          main.vertex(blade(0.57, side + 0.15), green),
          main.vertex(blade(1.09, side + 0.07), green, 0, 0, 1.34),
        )
      }
      if (j && j < 4) {
        const end: V = [tip[0] + s * 0.08, tip[1] - 0.15 * rand(), tip[2] - c * 0.08]
        fine.triangle(
          fine.vertex(bend, green),
          fine.vertex(blade(1, side + 0.055), green),
          fine.vertex(end, dry ? 0xb78442 : green, 0, 0, 1.52),
        )
      }
    }
  }
}
