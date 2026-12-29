import * as THREE from 'three'
import { streetUniforms, streetShader } from '../urban/night.ts'
import { clamp } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { Chunks, trimBatch } from '../world/chunks.ts'
import { fadeLimit } from '../world/region.ts'
import { pista, pistaRing } from '../recent/pista.ts'
import { finishVertex } from '../villas/finish.ts'
import { finish, finishes, estateMap, estateNormal, estateLight, Work } from './finishes.ts'
import { entrance } from './gates.ts'
import { layout } from './layout.ts'
import type { Plot, Solid } from './layout.ts'
import { poolProbes, surveyWater } from './glints.ts'
import { court, poolDetails, pools, waterMaterial } from './pools.ts'
import type { Pool } from './pools.ts'
import { roundel } from './paths.ts'
import { canal } from './canal.ts'
import { canalSolids } from './canal-site.ts'
import { caseta, casetas, casetaSolids } from './casetas.ts'
import { annex, annexes, annexSolids } from './annexes.ts'
import { galeriaSolids, galerias } from './galerias.ts'
import { umbria, umbriaSolids } from './umbria.ts'
import { bancal, bancalSolids } from './bancal.ts'
import { alameda, alamedaSolids } from './alameda.ts'
import { azulejos } from './azulejos.ts'
import { porcelana } from './porcelana.ts'
import { patios, patioSolids } from './patios.ts'
import { solarium, solariumSolids } from './solarium.ts'
import { pavilion, pavilionSolids } from './pavilion.ts'
import { gardenBasin } from './roundel.ts'
import { poolShade, solarCanopy } from './solar.ts'
import { walls } from './walls.ts'
import { putScreen, siteScreen } from './works.ts'

const gardens = [
  { x: -1060.087, z: 1249.12, garden: 'galerias' },
  { x: -1057.066, z: 1266.998, garden: 'umbria' },
  { x: -1377.41, z: 954.97, garden: 'bancal' },
  { x: -1626, z: 1196.8, garden: 'porcelana' },
  { x: -1028, z: 1519, garden: 'alameda' },
  { x: -1404, z: 1024, garden: 'azulejos' },
  { x: -625, z: 1108, garden: 'patios' },
  { x: -1425.575, z: 1220.8, garden: 'pavilion' },
  { x: roundel.x, z: roundel.z, garden: 'basin' },
] as const

type Feature =
  | Plot
  | Pool
  | typeof solarCanopy
  | typeof siteScreen
  | (typeof gardens)[number]
  | (typeof casetas)[number]
  | (typeof annexes)[number]

export function createEstates({ streets, textures }: Assets, dusk: THREE.IUniform<number> = new THREE.Uniform(0)) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · jardines y entradas'
  const solids: Solid[] = []
  const material = finishes(),
    water = waterMaterial(textures?.refraction ?? new THREE.Texture())
  const rain = new THREE.Uniform(0)
  surveyWater(water, textures?.pools, dusk, rain)
  const lamps = new THREE.Uniform(0)
  const relief = new THREE.Uniform(false)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, streetUniforms(streets), {
      lampScale: lamps,
      privet: { value: textures?.privet },
      grit: { value: textures?.plaster },
      estateRain: rain,
      estateDusk: dusk,
      estateDetail: relief,
    })
    shader.vertexShader =
      finishVertex +
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position; vFinish=finishPlane(position,normal);',
      )
    shader.fragmentShader =
      streetShader +
      'uniform sampler2D privet, grit; uniform float lampScale, estateRain, estateDusk; uniform bool estateDetail; varying vec3 site; varying vec2 vFinish;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', estateMap)
        .replace('#include <normal_fragment_maps>', estateNormal)
        .replace('#include <opaque_fragment>', estateLight)
  }
  const plots = layout(solids)
  const basins = pools(streets, solids)
  const probes = new Map(poolProbes(basins).map(({ pool, x, z, radius }, i) => [pool, [x, z, i + 1, radius]]))
  function layer(size: number, fine: boolean) {
    return new Chunks<Feature>(size, (group, rows) => {
      const work = new Work(),
        blue = new Batch()
      const spans: { start: number; row: Pool }[] = []
      for (const row of rows) {
        if ('points' in row) {
          walls(streets, row, work, fine)
          if (row.gate) entrance(streets, row.gate, row.style, work, fine)
        } else if ('posts' in row) poolShade(streets, work)
        else if ('barriers' in row) putScreen(streets, work)
        else if ('annex' in row) annex(streets, work, row, fine)
        else if ('lot' in row) caseta(streets, work, row, fine)
        else if ('garden' in row) {
          if (row.garden === 'pavilion') pavilion(work, streets, fine)
          else if (row.garden === 'galerias') galerias(streets, work, fine)
          else if (row.garden === 'umbria') umbria(streets, work, fine)
          else if (row.garden === 'bancal') bancal(streets, work, fine)
          else if (row.garden === 'alameda') alameda(streets, work, fine)
          else if (row.garden === 'azulejos') azulejos(streets, work, fine)
          else if (row.garden === 'patios') patios(streets, work, fine)
          else if (row.garden === 'porcelana') porcelana(streets, work, fine)
          else gardenBasin(work, blue, streets, fine)
        } else {
          if (fine) poolDetails(streets, row, work)
          else spans.push({ start: court(streets, row, work, blue), row })
          solarium(streets, row, work, fine)
          canal(streets, row, work, fine)
        }
      }
      // Let the solid frontage hide the garden and ground before their
      // shaders run. Keep the original order within each wall and gate.
      const frontage = work.addTo(group, material, true)
      if (frontage) frontage.renderOrder = -4
      trimBatch(frontage, 0, { fade: fadeLimit })
      const surface = blue.addTo(group, water)
      if (surface) {
        // The little fountain shares the draw but retains a zero tag.
        const sites = new Float32Array(4 * surface.geometry.attributes.position.count)
        for (const { start, row } of spans) {
          const view = probes.get(row)!
          for (let i = start; i < start + row.ring.length; i++) sites.set(view, 4 * i)
        }
        surface.geometry.setAttribute('poolSite', new THREE.BufferAttribute(sites, 4))
        trimBatch(surface)
      }
    })
  }
  const main = layer(224, false),
    near = layer(78, true)
  root.add(main.root, near.root)
  for (const row of [...plots, ...basins, ...gardens, ...casetas, ...annexes]) {
    main.add(row.x, row.z, row)
    near.add(row.x, row.z, row)
  }

  solids.push(...canalSolids, ...bancalSolids, ...alamedaSolids, ...patioSolids, ...solariumSolids)
  solids.push(...casetaSolids, ...annexSolids, ...galeriaSolids, ...umbriaSolids)
  solids.push(...solarCanopy.posts, ...siteScreen.barriers, ...pavilionSolids, {
    x: roundel.x,
    z: roundel.z,
    r: roundel.radius,
  })
  main.add(siteScreen.x, siteScreen.z, siteScreen)
  main.add(solarCanopy.x, solarCanopy.z, solarCanopy)

  // Two static batches share the estate material and light field. There
  // is only one court, so use its actual bounds for distance culling.
  function buildCourt() {
    const body = new Work(),
      trim = new Work(),
      wire = new Work()
    pista(streets, body, trim, wire, solids, finish)
    const meshes = [body, trim].map((work) => {
      const mesh = work.addTo(root, material, true)!
      mesh.renderOrder = -4
      trimBatch(mesh, 0, { fade: fadeLimit })
      return mesh
    })
    // The wire covers about a fifth of each texel in distant mips:
    // an alpha-tested net disappears entirely before the baseline.
    const threads = new THREE.MeshLambertMaterial({
      name: 'Guadalmina · malla',
      map: material.map,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
    const fence = wire.addTo(root, threads)!
    return { body: meshes[0], trim: meshes[1], fence }
  }
  const tennis = streets.data.pitches.includes(pistaRing) ? buildCourt() : undefined

  function update(
    x: number,
    z: number,
    timeSeconds: number,
    range: number,
    evening = false,
    detail = 105,
    wet = false,
  ) {
    rain.value = wet ? 1 : 0
    relief.value = detail >= 100
    main.update(x, z, range)
    const close = clamp(detail, 50, 190)
    near.update(x, z, close)
    if (tennis) {
      const d2 = (x + 1004.4) ** 2 + (z - 1495.32) ** 2
      tennis.body.visible = tennis.fence.visible = d2 < (range + 22) ** 2
      tennis.trim.visible = d2 < (close + 22) ** 2
    }
    lamps.value = evening ? 0.77 : 0
    material.emissiveIntensity = evening ? 1.45 : 0.018
    water.map!.offset.set(timeSeconds * 0.011, timeSeconds * -0.009)
    water.normalMap!.offset.set(-timeSeconds * 0.019, timeSeconds * 0.007)
  }

  return { root, update, solids }
}
