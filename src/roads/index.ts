import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { atlas } from './atlas.ts'
import { layout } from './layout.ts'
import { Projection } from './paint.ts'
import { lamps } from './signs.ts'
import type { RoadLights } from '../view/road-lights.ts'
import { streaming } from './stream.ts'

export function createRoads(assets: Assets, lights: RoadLights, rain: THREE.IUniform<number>) {
  const root = new THREE.Group()
  root.name = 'Marcas viales y señalización'
  const projection = new Projection(assets)
  const { marks, posts, solids } = import.meta.env.PROD
    ? assets.placements!.roads
    : layout(assets.streets, projection.pavedLane)
  const scene = streaming(assets, projection, atlas(), marks, posts, lights, rain)
  const signals = lamps(posts, assets.streets)
  root.add(scene.root, signals.lenses)
  return {
    root,
    solids,
    update(x: number, z: number, timeSeconds: number, range: number, evening = false, detail = 115) {
      const far = Math.min(range, 145 + detail)
      scene.update(x, z, far, evening)
      signals.update(x, z, timeSeconds, far)
    },
  }
}
