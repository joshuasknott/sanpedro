import * as THREE from 'three'
import { streetUniforms, streetShader } from '../urban/night.ts'
import { clamp } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { Chunks } from '../world/chunks.ts'
import { finishes, Work } from './finishes.ts'
import { entrance } from './gates.ts'
import { layout } from './layout.ts'
import type { Plot, Solid } from './layout.ts'
import { court, poolDetails, pools, waterMaterial } from './pools.ts'
import type { Pool } from './pools.ts'
import { walls } from './walls.ts'

type Feature = Plot | Pool

const identity = new THREE.Matrix4()
const matrix = new THREE.Matrix4()
const view = new THREE.Frustum()
const point = new THREE.Vector3()

// Like Chunks.boundBlock, bin by the first corner and enclose all three.
// Keep visits to the same bin separate so we can skip whole runs at both
// ends of the draw without reordering faces or rebuilding index buffers.
function trimBatch(mesh: THREE.Mesh | undefined) {
  if (!mesh) return
  const geometry = mesh.geometry
  const index = geometry.index!
  const positions = geometry.attributes.position
  const runs: { start: number; box: THREE.Box3 }[] = []
  let previous = NaN
  for (let i = 0; i < index.count; i += 3) {
    point.fromBufferAttribute(positions, index.array[i])
    const key = Math.floor(point.x / 24) * 65536 + Math.floor(point.z / 24)
    if (key !== previous) {
      runs.push({ start: i, box: new THREE.Box3() })
      previous = key
    }
    const box = runs[runs.length - 1].box
    box.expandByPoint(point)
    box.expandByPoint(point.fromBufferAttribute(positions, index.array[i + 1]))
    box.expandByPoint(point.fromBufferAttribute(positions, index.array[i + 2]))
  }
  for (const { box } of runs) box.expandByScalar(0.1)
  mesh.intersectsFrustum = function (frustum) {
    if (!frustum.intersectsObject(this)) return false
    if (!this.matrixWorld.equals(identity)) return true
    for (const { box } of runs) if (frustum.intersectsBox(box)) return true
    return false
  }
  if (runs.length < 2) return
  // Three collects the main render list before drawing shadows. Select
  // the range at draw time using the camera for this specific pass.
  const select = (camera: THREE.Camera) => {
    if (!mesh.frustumCulled || !mesh.matrixWorld.equals(identity) || camera instanceof THREE.ArrayCamera) return
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    let first = 0,
      last = runs.length - 1
    while (first < last && !view.intersectsBox(runs[first].box)) first++
    while (last > first && !view.intersectsBox(runs[last].box)) last--
    const start = runs[first].start
    geometry.setDrawRange(start, (runs[last + 1]?.start ?? index.count) - start)
  }
  mesh.onBeforeRender = (_renderer, _scene, camera) => select(camera)
  mesh.onBeforeShadow = (_renderer, _scene, _camera, shadowCamera) => select(shadowCamera)
  mesh.onAfterRender = mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity)
}

export function createEstates({ streets }: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · jardines y entradas'
  const solids: Solid[] = []
  const material = finishes(),
    water = waterMaterial()
  const lamps = new THREE.Uniform(0)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, streetUniforms(streets), { lampScale: lamps })
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsite=position;')
    shader.fragmentShader =
      streetShader +
      'uniform float lampScale; varying vec3 site;\n' +
      shader.fragmentShader.replace(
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
        } else if (fine) poolDetails(streets, row, work)
        else court(streets, row, work, blue)
      }
      trimBatch(work.addTo(group, material, true))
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
