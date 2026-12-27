import * as THREE from 'three'
import { bridge } from './bridge.ts'
import { church } from './church.ts'

export { isLandmarkArea, landmarkSources, landmarkWayIds } from './sites.ts'

/** Static landmarks in local metres. Supply the same bare terrain height as the streets. */
export function createLandmarks(height: (x: number, z: number) => number): THREE.Group {
  const group = new THREE.Group()
  group.name = 'San Pedro • monumentos'
  group.add(bridge(height), church(height))
  return group
}
