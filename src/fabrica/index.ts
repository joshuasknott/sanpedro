import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import { shopfront } from './atlas.ts'
import { elevations } from './elevations.ts'
import { depth, length, roofs } from './roof.ts'

// © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/way/625812436
// Obra derivada de PNOA Máxima Actualidad, CC BY 4.0 scne.es. Roof split and colours:
// https://www.ign.es/wms-inspire/pnoa-ma EPSG:25830 320300,4038240,320420,4038310
// Road elevation and original tile text, March 2014:
// https://n-340.org/patrimonio/items-patrimoniales/malaga/marbella/conjunto-guadalmina/fabrica-de-hielo/
// Restored glazing, displays and roof lights:
// https://www.elledecor.com/es/hoteles-restaurantes-planes/a36394161/la-fabrica-de-hielo-marbella-tienda-antiguedades/
// https://lafabricadehielo.com/quienes-somos/
// Heights, rear service details and modern frontage are interpretations. No imagery shipped.
const outline = [-1501.08, 763.11, -1568.61, 793.19, -1561.75, 808.51, -1494.21, 778.43]

// Only skip the procedural render in Buildings. Keep Streets' lot, wall colliders and seeds.
export function isFabrica(b: number[]) {
  return b.length === 10 && outline.every((v, i) => b[i + 2] === v)
}

export function createFabrica({ streets, textures }: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · La Fábrica de Hielo'
  root.visible = false
  // Local +X runs west along the highway façade. +Z faces the highway.
  // Follow both surveyed axes, including the small departure from a right angle.
  const [x0, z0, x1, z1] = outline
  const ux = (x1 - x0) / length,
    uz = (z1 - z0) / length
  const vx = (x0 - outline[6]) / depth,
    vz = (z0 - outline[7]) / depth
  const cx = (x0 + outline[4]) / 2,
    cz = (z0 + outline[5]) / 2
  const base = streets.surface(cx, cz)
  const grade = (x: number, z: number) => streets.surface(x0 + x * ux + z * vx, z0 + x * uz + z * vz) - base
  root.matrixAutoUpdate = false
  root.matrix.set(ux, 0, vx, x0, 0, 1, 0, base, uz, 0, vz, z0, 0, 0, 0, 1)
  root.matrixWorldNeedsUpdate = true

  const shell = new Batch(),
    trim = new Batch(),
    fine = new Batch(),
    art = new Batch()
  roofs(shell, trim, fine)
  elevations(shell, trim, fine, art, grade)
  const plaster = colorMaterial(textures.plaster)
  plaster.color.setRGB(3.6, 3.98, 4.78)
  const plain = colorMaterial()
  const atlas = shopfront()
  const glazing = colorMaterial(atlas)
  // Keep the lettering off its backing plate even at long, grazing views.
  glazing.polygonOffset = true
  glazing.polygonOffsetUnits = -2
  glazing.emissiveMap = atlas
  glazing.emissive.setHex(0xffdcae)
  glazing.emissiveIntensity = 0
  const walls = shell.addTo(root, plaster, true)!
  const frames = trim.addTo(root, plain, true)!
  const shop = art.addTo(root, glazing)!
  const detailMesh = fine.addTo(root, plain)!
  function update(x: number, z: number, _time: number, range: number, evening = false, detail = 100) {
    const d2 = (x - cx) ** 2 + (z - cz) ** 2
    root.visible = d2 < (range + 39) ** 2
    if (!root.visible) return
    detailMesh.visible = d2 < (detail + 37) ** 2
    glazing.emissiveIntensity = evening ? 0.38 : 0
  }
  function dispose() {
    root.removeFromParent()
    for (const mesh of [walls, frames, shop, detailMesh]) mesh.geometry.dispose()
    for (const material of [plaster, plain, glazing]) material.dispose()
    atlas.dispose()
  }
  // Nothing beyond the mapped wall except shallow fittings. No duplicate circular colliders.
  const solids: { x: number; z: number; r: number }[] = []
  return { root, solids, update, dispose }
}
