import * as THREE from 'three'
import { streetUniforms, streetShader } from '../urban/night.ts'
import { clamp } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { Chunks, trimBatch } from '../world/chunks.ts'
import { fadeLimit } from '../world/region.ts'
import { finishes, privetShader, Work } from './finishes.ts'
import { entrance } from './gates.ts'
import { layout } from './layout.ts'
import type { Plot, Solid } from './layout.ts'
import { court, poolDetails, pools, waterMaterial } from './pools.ts'
import type { Pool } from './pools.ts'
import { poolShade, solarCanopy } from './solar.ts'
import { walls } from './walls.ts'
import { putScreen, siteScreen } from './works.ts'

type Feature = Plot | Pool | typeof solarCanopy | typeof siteScreen

export function createEstates({ streets, textures }: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · jardines y entradas'
  const solids: Solid[] = []
  const material = finishes(),
    water = waterMaterial()
  const lamps = new THREE.Uniform(0)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, streetUniforms(streets), {
      lampScale: lamps,
      privet: { value: textures?.privet },
    })
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsite=position;')
    shader.fragmentShader =
      streetShader +
      'uniform sampler2D privet; uniform float lampScale; varying vec3 site;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', privetShader).replace(
        '#include <opaque_fragment>',
        `
        if(lampScale>.0) outgoingLight+=diffuseColor.rgb*streetWall(site,inverseTransformDirection(normal, viewMatrix))*lampScale;
        #include <opaque_fragment>
      `,
      )
  }

  function layer(size: number, fine: boolean) {
    return new Chunks<Feature>(size, (group, rows) => {
      const work = new Work(),
        blue = new Batch()
      for (const row of rows) {
        if ('points' in row) {
          walls(streets, row, work, fine)
          if (row.gate) entrance(streets, row.gate, row.style, work, fine)
        } else if ('posts' in row) poolShade(streets, work)
        else if ('barriers' in row) putScreen(streets, work)
        else if (fine) poolDetails(streets, row, work)
        else court(streets, row, work, blue)
      }
      // Let the solid frontage hide the garden and ground before their
      // shaders run. Keep the original order within each wall and gate.
      const frontage = work.addTo(group, material, true)
      if (frontage) frontage.renderOrder = -4
      trimBatch(frontage, 0, { fade: fadeLimit })
      trimBatch(blue.addTo(group, water))
    })
  }
  const main = layer(224, false),
    near = layer(78, true)
  root.add(main.root, near.root)
  for (const row of [...layout(solids), ...pools(streets, solids)]) {
    main.add(row.x, row.z, row)
    near.add(row.x, row.z, row)
  }

  solids.push(...solarCanopy.posts, ...siteScreen.barriers)
  main.add(siteScreen.x, siteScreen.z, siteScreen)
  main.add(solarCanopy.x, solarCanopy.z, solarCanopy)

  function update(x: number, z: number, timeSeconds: number, range: number, evening = false, detail = 105) {
    main.update(x, z, range)
    near.update(x, z, clamp(detail, 50, 190))
    lamps.value = evening ? 0.77 : 0
    material.emissiveIntensity = evening ? 1.45 : 0.018
    water.map!.offset.set(timeSeconds * 0.011, timeSeconds * -0.009)
    water.normalMap!.offset.set(-timeSeconds * 0.019, timeSeconds * 0.007)
  }

  return { root, update, solids }
}
