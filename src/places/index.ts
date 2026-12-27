import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Place, type Solid } from './model.ts'
import { finishes } from './materials.ts'
import { anchors, baptismal, masts } from './avenue.ts'
import { eastCascade, pedroGil, stairPools, waterGardens, westCascade } from './boulevard.ts'
import { boulevardRelief, gallery } from './gallery.ts'
import { marquis, washerwoman } from './bronzes.ts'
import { calleNueve, compass, guadalminaEntry, westAccess } from './islands.ts'
import { churchSquare } from './plaza.ts'
import { entranceLetters } from './lettering.ts'
import { basin, crown } from './fountains.ts'
import { octagon } from './plans.ts'

export { placeSources } from './sources.ts'

type Site = (s: Place) => void

/** Small fixed set of spatial batches. Build once for deterministic collisions
 * and update only the two shared water uniforms and visibility per site. */
export function createPlaces({ streets, textures }: Assets) {
  const root = new THREE.Group()
  root.name = 'Plazas, esculturas y fuentes'
  const solids: Solid[] = []
  const mat = finishes(textures)
  const groups: {
    object: THREE.Group
    x: number
    z: number
    r: number
    detail?: THREE.Mesh
    spray?: THREE.Mesh
  }[] = []

  function district(name: string, draw: Site, cast = true) {
    const s = new Place(streets)
    draw(s)
    const object = new THREE.Group()
    object.name = name
    const stone = s.stone.addTo(object, mat.stone, cast)!
    stone.name = name
    const detail = s.near.addTo(object, mat.stone)
    if (detail) detail.name = 'Detalles'
    const water = s.water.addTo(object, mat.water)
    if (water) water.name = 'Agua'
    const spray = s.spray.addTo(object, mat.spray, false, false)
    if (spray) spray.name = 'Surtidores'
    const { center, radius } = stone.geometry.boundingSphere!
    groups.push({ object, detail, spray, x: center.x, z: center.z, r: radius })
    solids.push(...s.solids)
    root.add(object)
  }

  district('Guadalmina Baja · Calle 9', calleNueve, false)
  district('Guadalmina · Calle 4', guadalminaEntry, false)
  district('Enlace de Guadalmina', westAccess, false)
  district('Glorieta Pedro Gil · El Ingenio', pedroGil)
  district('Bulevar · poniente', westCascade)
  district('Bulevar · jardines de agua', waterGardens)
  district('Bulevar · Vicente de Espona', gallery)
  district('Bulevar · relieve', boulevardRelief)
  district('Bulevar · escalinata', stairPools)
  district('Bulevar · levante', eastCascade)
  district('Fuente Bautismal', baptismal)
  district('Fuente de las Anclas', anchors)
  district('Glorieta Juan Alcántara Gómez · Los Mástiles', masts)
  district('Plaza de la Iglesia', churchSquare)
  district('Rotonda Marqués del Duero', marquis)
  district('Plaza José Agüera · La Lavandera', washerwoman)
  district('Carretera de Ronda · San Pedro Alcántara', (s) => {
    compass(s, 556.42, -749.18, 23.71, 0.473, 0xbaaf99, 0xaf806d, 0x735641)
    entranceLetters(s)
  })
  district('Las Petunias', (s) => compass(s, 642.9, -483.2, 11.55, 1.18, 0xd3c6aa, 0xaa7963, 0x65463a), false)
  district('Avenida Pablo Ruiz Picasso', (s) => {
    const y = basin(s, octagon[0], 0.187, 0.58, 0x419eaa)
    crown(s, y, -394.08, -1374.02, 5.48, 2.61, 12)
    s.solid(-394.08, -1374.02, 7.97)
  })

  function update(x: number, z: number, timeSeconds: number, range: number, evening = false, detail = 115) {
    mat.clock.value = timeSeconds
    mat.twilight.value = evening ? 1 : 0
    for (const g of groups) {
      const d2 = (g.x - x) ** 2 + (g.z - z) ** 2
      g.object.visible = d2 < (range + g.r) ** 2
      if (!g.object.visible) continue
      if (g.detail) g.detail.visible = d2 < (detail + g.r) ** 2
      if (g.spray) g.spray.visible = d2 < (detail * 2.4 + g.r) ** 2
    }
  }
  return { root, solids, update }
}
