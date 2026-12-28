import type { Planting } from './planting.ts'

// The clipped hedge mesh has a crown 2.3 m wide and a top at 0.8844 m.
// Build narrow screens from overlapping sprays so one leaf does not stretch
// the entire height of a wall. The top keeps the surveyed envelope and yaw.
type Spray = Planting & { lift?: number }
export function hedgeSprays(plant: Planting, add: (part: Spray) => void) {
  const { width, tone, yaw } = plant
  // Both flower meshes have the same width as the hedge but different
  // vertical scales. A flowering crown sits over green lower foliage.
  const factor =
    plant.kind === 'hedge'
      ? 1
      : plant.kind === 'oleander'
        ? 0.85 / 0.44
        : plant.kind === 'bougainvillea'
          ? 1.25 / 0.44
          : 0
  const height = plant.height * factor
  if (height < 1.75 || height <= (factor === 1 ? 3.1 : 4) * width) {
    add(plant)
    return
  }
  const count = Math.min(7, Math.ceil(height / (1.96 * width)))
  const scale = (height * 1.4) / (count + 0.4)
  const rise = ((height - scale) * (0.44 * 2.01)) / (count - 1)
  for (let i = 0; i < count; i++) {
    const down = count - i - 1
    add({
      ...plant,
      kind: down ? 'hedge' : plant.kind,
      height: down ? scale : scale / factor,
      lift: i * rise,
      width: down ? width * (0.92 + 0.05 * Math.cos(down * 1.62 + yaw)) : width,
      yaw: yaw + down * 2.4,
      tone: tone * (1 - (down * 0.36) / (count - 1)),
    })
  }
}
