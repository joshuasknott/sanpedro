import * as THREE from 'three'
import { poolWater } from './reflections.ts'
import { waterline } from './waterline.ts'
import { Site, type Solid } from '../heritage/site.ts'
import type { District } from '../view/scene.ts'
import { masonryMaterial } from '../villas/material.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { trimVilla } from './cull.ts'
import { drive } from './drive.ts'
import { forecourt } from './forecourt.ts'
import { frontage, gateMaterial } from './frontage.ts'
import { details } from './garden.ts'
import { gardenBounce, groundLights, lightFoliage } from './garden-lights.ts'
import { glazing, illuminate, porchLight } from './glazing.ts'
import { house } from './house.ts'
import { seating } from './seating.ts'
import { wash } from './shade.ts'
import { angle, east, level, south } from './site.ts'
import { teakMaterial, terrace } from './terrace.ts'
import type { GardenVisit } from './visit.ts'

export function createAzahar(
  { streets, textures }: Assets,
  visit: GardenVisit,
  night: THREE.IUniform<number>,
): District {
  const solids: Solid[] = []
  const site = new Site(streets, solids, 'Calle 16 · Azahar', east, south, 54, angle)
  const y = level - site.root.position.y
  const blue = new Batch(),
    glass = new Batch(),
    stone = new Batch()
  house(site, y, glass)
  const sprays = details(site, y)
  drive(site, y, stone, blue, night, sprays)
  forecourt(site, y)
  terrace(site, y, blue)
  seating(site, y)
  groundLights(site)
  const doors = frontage(site, visit)

  const { root, near } = site
  const rain = new THREE.Uniform(0)
  const lighting = { map: textures.azahar, height: y, night, wet: rain, rim: waterline() }
  const paint = colorMaterial(),
    water = poolWater(lighting, textures.refraction),
    lamps = wash()
  const paving = new THREE.MeshPhongMaterial({
    vertexColors: true,
    map: textures.setts,
    bumpMap: textures.setts,
    bumpScale: 0.009,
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
    // Keep the same early depth order as the opaque villa walls.
    mesh.renderOrder = -6
    trimLocalBatch(gardenBounce(mesh, y), { compact: true })
  }
  const bronze = gateMaterial(night, rain, visit, site)
  const sliders = doors.map((batch) => batch.addTo(root, bronze, true)!)
  const lime = masonryMaterial(textures.tile, textures.plaster)
  porchLight(lime, y, night)
  trimVilla(site.lime.addTo(root, lime, true))
  gardenBatch(site.main.addTo(root, paint, true)!)
  site.panels.addTo(root, glazing(lighting), true)
  gardenBatch(site.fine.addTo(near, paint)!)
  lightFoliage(paint, night)
  site.stone.addTo(root, timber)
  trimVilla(stone.addTo(root, paving))
  glass.addTo(near, balustrade)
  blue.addTo(root, water)
  site.veil.addTo(near, lamps, false, false)
  root.visible = false
  return {
    root,
    solids,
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
