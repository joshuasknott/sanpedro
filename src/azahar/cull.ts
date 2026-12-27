import * as THREE from 'three'
import { trimLocalBatch } from '../world/localBatch.ts'

export function trimVilla(mesh: THREE.Mesh | undefined) {
  if (!mesh) return
  const { material } = mesh
  // Fill depth with nearby solid walls first. Much of the terrain, tree
  // canopy and neighbouring houses sits behind them at walking height.
  if (material instanceof THREE.MeshLambertMaterial && !material.transparent && !material.alphaTest)
    mesh.renderOrder = -6
  trimLocalBatch(mesh)
}
