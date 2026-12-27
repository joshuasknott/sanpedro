import * as THREE from 'three'
import { type Batch, joinAttributes } from './batch.ts'
import { Chunks } from './chunks.ts'

type Build<T> = (group: THREE.Group, rows: T[], slice: boolean) => Generator<void>

export function buildingStream<T>(size: number, build: Build<T>) {
  return new Chunks<T>(
    size,
    (group, rows) => {
      const steps = build(group, rows, false)
      while (!steps.next().done) {
        /* cold load */
      }
    },
    (group, rows) => build(group, rows, true),
  )
}

// Houses never share vertices. Finish the normals in small runs, then copy
// the original vertex and triangle order into one mesh for the whole block.
// Avoid a second large JS number[] when rebasing the indices.
export function assembleTrim(
  group: THREE.Group,
  material: THREE.Material,
  batch: Batch,
  runs: THREE.BufferGeometry[],
) {
  if (!runs.length) {
    batch.addTo(group, material, true)
    return
  }
  if (batch.count) runs.push(batch.build())
  let vertices = 0,
    indices = 0
  for (const run of runs) {
    vertices += run.attributes.position.count
    indices += run.index!.count
  }
  const geometry = joinAttributes(material, runs, vertices)
  if (runs.length === 1) {
    geometry.setIndex(runs[0].index)
    geometry.boundingSphere = runs[0].boundingSphere
  } else {
    const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let offset = 0,
      base = 0
    for (const run of runs) {
      const source = run.index!.array
      for (let i = 0; i < source.length; i++) index[offset++] = base + source[i]
      base += run.attributes.position.count
    }
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    geometry.computeBoundingSphere()
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
}
