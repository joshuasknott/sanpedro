import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { Site } from './site.ts'
import type { Solid } from './site.ts'
import { materials } from './materials.ts'
import { baths } from './baths.ts'
import { watchtower } from './towers.ts'
import { basilica } from './basilica.ts'
import { chapel } from './chapel.ts'
import { hotel } from './resort.ts'
import { orderHotelWorks } from './hotelOrder.ts'

export function createHeritage(assets: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · patrimonio y litoral'
  const solids: Solid[] = []
  const sites: Site[] = []
  const paint = materials(assets)
  function add(name: string, x: number, z: number, radius: number, build: (s: Site) => void, angle = 0) {
    const s = new Site(assets.streets, solids, name, x, z, radius, angle)
    build(s)
    s.stone.addTo(s.root, paint.stone, true)
    const lime = s.lime.addTo(s.root, paint.lime, true)
    const main = s.main.addTo(s.root, paint.plain, true)
    const fine = s.fine.addTo(s.near, paint.plain, false)
    s.panels.addTo(s.near, paint.panels, false)
    s.veil.addTo(s.root, paint.veil, false)
    if (build === hotel) {
      orderHotelWorks(lime)
      // Keep the east wing with the main shell for oblique views from the beach.
      orderHotelWorks(main, -10)
      orderHotelWorks(fine)
      // Include the gate apron and close details, leaving the transparent veil intact.
      s.root.traverse((mesh) => {
        if (mesh instanceof THREE.Mesh && !mesh.material.transparent) trimLocalBatch(mesh)
      })
    }
    s.root.visible = false
    sites.push(s)
    root.add(s.root)
  }

  add('Hotel Guadalmina · obras', -1360, 1860, 132, hotel)
  add('Capilla de la Inmaculada', -1432.609, 868.816, 36, chapel, (-50 * Math.PI) / 180)
  add('Termas romanas de Las Bóvedas', -507.2, 1328.2, 47, baths)
  add('Torre de Las Bóvedas', -456.9, 1309.7, 6, watchtower)
  add('Basílica de Vega del Mar', -200.3, 893.8, 67, basilica, 0.059)
  add('Torre de Baños · Casasola', -2203, 2090, 6, (s) => watchtower(s, true))

  // Six fixed sites. No geometry generation, scene traversal or loading in the driving loop.
  function update(x: number, z: number, _timeSeconds: number, range: number, _evening = false, detail = 125) {
    for (const site of sites) {
      const p = site.root.position
      const d2 = (x - p.x) ** 2 + (z - p.z) ** 2
      site.root.visible = d2 < (range + site.radius) ** 2
      site.near.visible = d2 < (detail + site.radius) ** 2
    }
  }
  return { root, update, solids }
}
