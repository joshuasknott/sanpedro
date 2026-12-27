import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import type { V } from '../world/batch.ts'
import { frame } from '../places/model.ts'
import { forest } from './forest.ts'
import { Lights, finishes } from './lighting.ts'

// A light string on the inside beam of each existing shade canopy. Keep
// the fountain, bandstand and east-west view to the church unobstructed.
function square({ streets }: Assets) {
  const s = new Lights()
  for (const [x, z, side] of [
    [-143.41, -765.05, 1],
    [-140.15, -748.99, -1],
  ]) {
    const plan = frame(x, z, -0.202)
    const top = streets.surface(x, z) + 3.58
    for (const centre of [-6.12, 0, 6.12]) {
      const wire = (t: number, dh = 0): V => {
        const [a, b] = plan(centre + (t - 0.5) * 6.12, side * 1.902)
        return [a, top - 1.84 * t * (1 - t) + dh, b]
      }
      for (let i = 0; i < 40; i++) {
        const t = i / 40,
          end = (i + 1) / 40
        s.frame.quad(wire(t), wire(t, 0.009), wire(end, 0.009), wire(end), 0x58432d)
        s.bulb(wire(t), 0xffcd86, 0.8)
      }
    }
  }
  return s
}

export function createInvierno(assets: Assets) {
  const root = new THREE.Group()
  root.name = 'San Pedro · Navidad 2026'
  root.visible = false
  const mat = finishes()
  const sections = [
    forest(assets.streets, 0, 4).build('El Bosque Luminoso · sur', mat),
    forest(assets.streets, 4, 7).build('El Bosque Luminoso · centro', mat),
    forest(assets.streets, 7, 11).build('El Bosque Luminoso · norte', mat),
    square(assets).build('Plaza de la Iglesia · pérgolas', mat),
  ]
  for (const { group } of sections) root.add(group)

  function update(x: number, z: number, time: number, range: number, active: boolean, detail: number) {
    root.visible = active
    if (!active) return
    mat.clock.value = time
    mat.reach.value = Math.min(range, 140 + detail)
    for (const { group, bounds, spill, points } of sections) {
      const distance = Math.hypot(bounds.center.x - x, bounds.center.z - z) - bounds.radius
      group.visible = distance < Math.min(range, 360)
      points.visible = distance < mat.reach.value
      if (spill) spill.visible = distance < detail
    }
  }
  return { root, update, solids: [] as [] }
}
