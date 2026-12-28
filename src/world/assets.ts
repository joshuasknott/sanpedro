import * as THREE from 'three'
import { assetURL } from '../files.ts'
import { decodePace } from '../game/pace.ts'
import type { Pace } from '../game/pace.ts'
import { decodePlacements, placementFile, type Placements } from './placements.ts'
import { decodeRelief, loadRawRelief, reliefFile } from './relief.ts'
import { decodeSurface, surfaceFile } from './surface-codec.ts'
import type { Town } from './town.ts'
import { Streets } from './town.ts'

const maps = [
  'asphalt',
  'worn',
  'stone',
  'setts',
  'azahar',
  'refraction',
  'river',
  'soil',
  'lawn',
  'palm',
  'bark',
  'tile',
  'plaster',
  'rooms',
  'street',
  'pools',
  'sand',
  'paseo',
  'sky',
  'evening',
  'showers',
  'foliage',
  'privet',
  'foam',
  'castings',
  'region',
  'ortho',
] as const
export type Textures = Record<(typeof maps)[number], THREE.Texture>
export interface Assets {
  placements?: Placements
  streets: Streets
  textures: Textures
  fairways: ArrayBuffer
  pace: Record<string, Pace>
  ground: Int16Array
  sierra: Uint16Array
  region: Uint16Array
}

export async function loadAssets(progress: (v: number) => void): Promise<Assets> {
  let done = 0
  const count = maps.length + (import.meta.env.PROD ? 6 : 7)
  const tick = () => progress(++done / count)
  async function data(path: string, compressed = false) {
    const response = await fetch(assetURL('data/' + path))
    if (!response.ok || !response.body) throw Error('Missing map layer ' + path)
    const body = compressed ? new Response(response.body.pipeThrough(new DecompressionStream('gzip'))) : response
    const result = await body.arrayBuffer()
    tick()
    return result
  }
  const loader = new THREE.TextureLoader()
  const textures = {} as Textures
  const [town, relief, ground, fairways, pace, placements] = await Promise.all([
    data('town.json'),
    import.meta.env.PROD ? data(reliefFile, true).then(decodeRelief) : loadRawRelief(data),
    import.meta.env.PROD
      ? data(surfaceFile, true).then(decodeSurface)
      : data('surface.bin', true).then((b) => new Int16Array(b)),
    data('fairways.bin'),
    data('pace.bin'),
    import.meta.env.PROD ? data(placementFile, true).then(decodePlacements) : undefined,
    Promise.all(
      maps.map(async (name) => {
        const t = await loader.loadAsync(assetURL('art/' + name + '.webp'))
        t.colorSpace = name === 'foam' || name === 'refraction' ? THREE.NoColorSpace : THREE.SRGBColorSpace
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = ['sky', 'evening', 'showers', 'azahar', 'river', 'rooms', 'street', 'pools'].includes(name)
          ? 1
          : 4
        if (name === 'region' || name === 'ortho' || name === 'rooms' || name === 'street')
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
        if (name === 'pools') {
          // Each strip has a one-pixel longitude wrap. Mipmaps would
          // bleed other gardens across those boundaries.
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
          t.generateMipmaps = false
          t.minFilter = THREE.LinearFilter
        }
        t.name = name
        textures[name] = t
        tick()
      }),
    ),
  ])
  const dataSet = JSON.parse(new TextDecoder().decode(town)) as Town
  const streets = new Streets(dataSet, relief.altitude, ground)
  return {
    streets,
    textures,
    placements,
    fairways,
    pace: decodePace(pace),
    ground,
    sierra: relief.sierra,
    region: relief.region,
  }
}
