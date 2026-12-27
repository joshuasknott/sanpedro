import type { Object3D } from 'three'
import type { Site } from '../coast/model.ts'

// Coast panels sit above the sand triangles. Keep their oriented bounds on
// the owning coast group so rebuilt scenes never inherit old exclusions.
type Deck = { x: number; z: number; u: number; v: number; width: number; start: number; end: number }
const decks = new WeakMap<Object3D, Deck[]>()

export function registerDeck(site: Site, width: number, start: number, end: number) {
  const { x, z, u, v, world } = site
  let list = decks.get(world.root)
  if (!list) decks.set(world.root, (list = []))
  list.push({ x, z, u, v, width, start, end })
}

export function covered(scene: Object3D | null, x: number, z: number) {
  if (!scene) return false
  for (const group of scene.children) {
    const list = decks.get(group)
    if (!list) continue
    for (const d of list) {
      const dx = x - d.x,
        dz = z - d.z
      const along = dz * d.u - dx * d.v
      // Allow for a rotated half-sole and the bevel on either end.
      if (along >= d.start - 0.32 && along <= d.end + 0.32 && Math.abs(dx * d.u + dz * d.v) <= d.width + 0.16)
        return true
    }
  }
  return false
}
