import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { Site } from './site.ts'
import type { P, Solid } from './site.ts'
import { materials } from './materials.ts'
import { baths } from './baths.ts'
import { watchtower } from './towers.ts'
import { basilica } from './basilica.ts'
import { chapel } from './chapel.ts'
import { hotel } from './resort.ts'
import { orderHotelWorks } from './hotelOrder.ts'

// Vertex means of the actual compiled shells. Keep the house in the crook
// of the hotel, the apartment blocks on its east side and the Atalaya outbuilding.
const shells: P[] = [
  [-507.2, 1328.2],
  [-200.3, 893.8],
  [-1425.6, 875.6],
  [-1432.2, 1821.2],
  [-1432.4, 1811.8],
  [-1420.7, 1808.8],
  [-1395.1, 1787.1],
  [-1378.5, 1792.0],
  [-1378.9, 1807.9],
  [-1407.7, 1855.5],
  [-1389.5, 1877],
  [-1352.0, 1863.4],
  [-1354.4, 1895.9],
  [-1304.7, 1895.5],
  [-1306.1, 1912.0],
  [-1364.7, 1939.2],
  [-1376.8, 1916.8],
]

export function replacesBuilding(x: number, z: number): boolean {
  if (z < 870 || x > -198 || x < -1435 || z > 1942) return false
  return shells.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < 1.25 ** 2)
}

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
  add('Capilla de la Inmaculada', -1432.609, 868.816, 23, chapel, (-50 * Math.PI) / 180)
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
