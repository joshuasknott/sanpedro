import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import { chopoMaterial } from './chopo.ts'
import { createCarts } from './carts.ts'
import { flagMaterial, placeCourse, signMaterial } from './course.ts'
import type { Builder, Sites } from './course.ts'
import { placeBanks } from './river.ts'
import type { Air } from '../world/region.ts'
import { createTurf } from './turf.ts'

function models(size: number, material: THREE.Material, cast: boolean) {
  const root = new THREE.Group()
  const groups = new Map<number, Batch>()
  const cells: { mesh: THREE.Mesh; x: number; z: number; radius: number }[] = []
  function add(x: number, z: number, build: Builder) {
    const id = Math.floor(x / size) * 65536 + Math.floor(z / size)
    let b = groups.get(id)
    if (!b) groups.set(id, (b = new Batch()))
    build(b)
  }
  // Build once during scene setup. Real group bounds avoid showing the
  // whole river if the player is close to only one bend.
  function finish() {
    for (const b of groups.values()) {
      const mesh = b.addTo(root, material, cast)
      if (!mesh) continue
      const { center, radius } = mesh.geometry.boundingSphere!
      mesh.visible = false
      cells.push({ mesh, x: center.x, z: center.z, radius })
    }
    groups.clear()
  }
  function update(x: number, z: number, range: number) {
    for (const c of cells) c.mesh.visible = (c.x - x) ** 2 + (c.z - z) ** 2 < (c.radius + range) ** 2
  }
  return { root, add, finish, update }
}

export function createGolf(assets: Assets, air?: Air, eye?: () => THREE.Vector3 | undefined) {
  const root = new THREE.Group()
  root.name = 'Guadalmina y Atalaya'
  const solids: { x: number; z: number; r: number }[] = []
  const turf = createTurf(assets, air)
  const carts = createCarts(assets.streets, solids)
  const wind = new THREE.Uniform(0)
  const main = models(220, flagMaterial(wind), true)
  const bed = models(210, chopoMaterial(assets.textures, wind), false)
  const close = models(156, colorMaterial(), true)
  const text = models(215, signMaterial(), false)
  const site: Sites = {
    streets: assets.streets,
    solid: (x, z, r) => solids.push({ x, z, r }),
    main: main.add,
    close: close.add,
    text: text.add,
  }
  placeCourse(site)
  placeBanks(site, bed.add)
  for (const layer of [main, bed, close, text]) layer.finish()
  root.add(turf.root, main.root, bed.root, close.root, text.root, carts.root)

  function update(x: number, z: number, timeSeconds: number, range: number, _evening?: boolean, detail = 125) {
    wind.value = timeSeconds
    turf.update(x, z, timeSeconds, range, eye?.())
    main.update(x, z, Math.min(range, 335))
    bed.update(x, z, Math.min(range, 335))
    close.update(x, z, detail)
    text.update(x, z, Math.min(175, detail + 25))
    carts.update(x, z, Math.min(range, detail + 97))
  }
  return { root, solids, update, carts: carts.root }
}
