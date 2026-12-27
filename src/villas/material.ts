import { colorMaterial } from '../world/batch.ts'
import type { Batch } from '../world/batch.ts'
import type { Texture } from 'three'

export type Tiles = Pick<Batch, 'vertex' | 'triangle' | 'quad'>

// Solids have unit UVs. Tile coordinates in this map reach about ±1,300.
// An integer repeat offset tags tiled triangles without changing the texel
// or requiring a third draw per cell. The two surfaces cast one shadow pass.
export function tileFaces(batch: Batch): Tiles {
  const offset = 2048
  return {
    vertex: (p, hex, u = 0, v, light) => batch.vertex(p, hex, u + offset, v, light),
    triangle: (a, b, c) => batch.triangle(a, b, c),
    quad: (a, b, c, d, hex, u, v, x = 0, y, foot, top) =>
      batch.quad(a, b, c, d, hex, u, v, x + offset, y, foot, top),
  }
}

export function masonryMaterial(tile: Texture) {
  const material = colorMaterial(tile)
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      if (vMapUv.x > 1.5) {
        #include <map_fragment>
      }
    `,
    )
  }
  return material
}
