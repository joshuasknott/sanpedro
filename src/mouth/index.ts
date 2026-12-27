import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import { deposits, wash } from './banks.ts'
import { gardens, reeds } from './plants.ts'

// The OSM river is a centreline. The bank sections follow golf.py's
// stage, not cadastral limits. Map geometry (c) OpenStreetMap contributors,
// ODbL 1.0 https://www.openstreetmap.org/copyright (way 46639872).
// Garden edges and canopy groups interpreted from .cache/cover.jpg.
// Obra derivada de PNOA Máxima Actualidad, CC BY 4.0 scne.es (26 Dec 2026).
// https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad
// The villa riprap, cane and tamarisk use the tramo 1 field description.
// Individual shrubs, rock fans and seasonal water limits are illustrative.
// https://www.marbellaactiva.es/wp-content/uploads/2023/08/ESTUDIO-RIOS-ZEC-MARBELLA-ACTIVA_compressed.pdf#page=12
// https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-21008
export function createMouth({ streets, textures }: Assets) {
  const root = new THREE.Group()
  root.name = 'Estuario del Guadalmina'
  const bed = new Batch(),
    stones = new Batch(),
    grit = new Batch()
  const canes = new Batch(),
    blades = new Batch(),
    wood = new Batch(),
    leaves = new Batch()
  deposits(streets, bed, stones, grit)
  wash(streets, bed, grit)
  reeds(streets, canes, blades)
  const solids = gardens(streets, wood, leaves)

  const plain = colorMaterial(),
    foliage = colorMaterial(textures.foliage)
  foliage.alphaTest = 0.37
  const layers: { mesh: THREE.Mesh; reach: number }[] = []
  function add(name: string, batch: Batch, material: THREE.Material, cast: boolean, reach = 0) {
    const mesh = batch.addTo(root, material, cast)
    if (!mesh) return
    mesh.name = name
    layers.push({ mesh, reach })
  }
  add('Barra de grava', bed, colorMaterial(textures.sand), false)
  add('Escollera', stones, plain, false, 1.55)
  add('Cantos', grit, plain, false, 0.56)
  add('Cañaveral', canes, plain, true, 3.6)
  add('Hojas', blades, plain, false, 0.86)
  add('Ramas', wood, plain, true)
  add('Tarajes y jardines', leaves, foliage, true)

  function update(x: number, z: number, _time: number, range: number, _evening?: boolean, detail = 105) {
    root.visible = false
    for (const { mesh, reach } of layers) {
      const { center, radius } = mesh.geometry.boundingSphere!
      const distance = reach ? Math.min(range, detail * reach) : range
      mesh.visible = (center.x - x) ** 2 + (center.z - z) ** 2 <= (distance + radius) ** 2
      if (mesh.visible) root.visible = true
    }
  }
  return { root, update, solids }
}
