import * as THREE from 'three'
import { poolWater } from './reflections.ts'
import { TerraceMirror, poolUniforms } from './mirror.ts'
import { waterline } from './waterline.ts'
import { Site, type Solid } from '../heritage/site.ts'
import type { District } from '../view/scene.ts'
import { masonryMaterial } from '../villas/material.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { trimVilla } from './cull.ts'
import { arbour } from './arbour.ts'
import { border } from './border.ts'
import { drive } from './drive.ts'
import { leafVeins, packLeafUV } from './leaves.ts'
import { forecourt } from './forecourt.ts'
import { frontage, gateMaterial } from './frontage.ts'
import { details } from './garden.ts'
import { gardenBounce, groundLights, lightFoliage } from './garden-lights.ts'
import { glazing, illuminate, porchLight } from './glazing.ts'
import { house } from './house.ts'
import { seating, terraceAccents } from './seating.ts'
import { wash } from './shade.ts'
import { angle, east, level, south } from './site.ts'
import { outcrop } from './outcrop.ts'
import { teakMaterial, terrace } from './terrace.ts'
import type { GardenVisit } from './visit.ts'

export function createAzahar(
  { streets, textures }: Assets,
  visit: GardenVisit,
  night: THREE.IUniform<number>,
): District & { mirror: TerraceMirror } {
  const solids: Solid[] = []
  const site = new Site(streets, solids, 'Calle 16 · Azahar', east, south, 54, angle)
  const y = level - site.root.position.y
  const blue = new Batch(),
    glass = new Batch(),
    stone = new Batch()
  // The perimeter obscures most of the house from either pavement.
  const doors = frontage(site, visit)
  house(site, y, glass)
  const sprays = details(site, y)
  border(site, sprays)
  drive(site, y, stone, blue, night, sprays)
  forecourt(site, y)
  terrace(site, y, blue)
  outcrop(site, y)
  arbour(site)
  seating(site, y)
  terraceAccents(site, y)
  groundLights(site)

  const { root, near } = site
  const rain = new THREE.Uniform(0)
  const lighting = { map: textures.azahar, rooms: textures.rooms, height: y, night, wet: rain, rim: waterline() }
  const projection = poolUniforms()
  const paint = colorMaterial(),
    water = poolWater(lighting, textures.refraction, projection),
    lamps = wash()
  const paving = new THREE.MeshPhongMaterial({
    vertexColors: true,
    map: textures.setts,
    bumpMap: textures.setts,
    bumpScale: 0.0135,
    specular: 0x333433,
    shininess: 30,
    side: THREE.DoubleSide,
  })
  illuminate(paving, night)
  const timber = teakMaterial()
  illuminate(timber, night, lighting.rim)
  const balustrade = new THREE.MeshPhongMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.25,
    specular: 0xb2d5e3,
    shininess: 74,
    side: THREE.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
  })
  function gardenBatch(mesh: THREE.Mesh) {
    packLeafUV(mesh)
    // Keep the same early depth order as the opaque villa walls.
    mesh.renderOrder = -6
    trimLocalBatch(gardenBounce(mesh, y), { compact: true })
  }
  const bronze = gateMaterial(night, rain, visit, site)
  // A closed panel covers much of the forecourt from the pavement.
  // Fill depth ahead of the villa so hidden walls and paving skip shading.
  const sliders = doors.map((batch) => {
    const panel = batch.addTo(root, bronze, true)!
    panel.renderOrder = -7
    return panel
  })
  const lime = masonryMaterial(textures.tile, textures.plaster)
  porchLight(lime, y, night)
  trimVilla(site.lime.addTo(root, lime, true))
  lightFoliage(paint, night)
  leafVeins(paint, textures.plaster)
  gardenBatch(site.main.addTo(root, paint, true)!)
  site.panels.addTo(root, glazing(lighting), true)
  gardenBatch(site.fine.addTo(near, paint)!)
  site.stone.addTo(root, timber)
  trimVilla(stone.addTo(root, paving))
  glass.addTo(near, balustrade)
  const mirror = new TerraceMirror(root, blue.addTo(root, water)!, y, projection)
  site.veil.addTo(near, lamps, false, false)
  root.visible = false
  return {
    root,
    solids,
    mirror,
    update(x, z, time, range, evening, detail, wet) {
      const dx = x - east,
        dz = z - south,
        d2 = dx * dx + dz * dz
      root.visible = d2 < (range + site.radius) ** 2
      if (!root.visible) return
      near.visible = d2 < (detail + site.radius) ** 2
      rain.value = wet ? 1 : 0
      lamps.opacity = evening ? 0.55 + night.value * 0.71 : 0
      water.map!.offset.set(time * 0.011, time * -0.009)
      water.normalMap!.offset.set(-time * 0.019, time * 0.007)
      paving.specular.setHex(wet ? 0x777a7d : 0x333433)
      paving.shininess = wet ? 66 : 30
      for (let i = 0; i < sliders.length; i++) {
        const g = visit.gates[i]
        sliders[i].position.set(g.dx * g.offset, 0, g.dz * g.offset)
      }
    },
  }
}
