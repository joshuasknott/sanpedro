import { Site, type Solid } from '../heritage/site.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { colorMaterial } from '../world/batch.ts'
import { swings, tower } from './equipment.ts'
import { garden } from './garden.ts'
import { rubber } from './rubber.ts'
import { east, south } from './sites.ts'

// Ayuntamiento de Marbella, 14 January 2021 (142 m² installation), Radio
// San Pedro opening photograph and IGN PNOA Máxima Actualidad, CC BY 4.0.
export function createParque(assets: Assets): District {
  const solids: Solid[] = []
  const site = new Site(assets.streets, solids, 'Parque infantil · Guadalmina Baja', east, south, 14, Math.PI / 2)
  rubber(site)
  garden(site, assets.textures?.privet)
  tower(site)
  swings(site)
  const { root, near, radius } = site
  const plain = colorMaterial()
  site.main.addTo(root, plain, true)
  site.fine.addTo(near, plain)
  root.visible = false

  function update(x: number, z: number, _time: number, range: number, _evening: boolean, detail: number) {
    const d2 = (x - east) ** 2 + (z - south) ** 2
    root.visible = d2 < (range + radius) ** 2
    near.visible = d2 < (detail + radius) ** 2
  }
  return { root, solids, update }
}
