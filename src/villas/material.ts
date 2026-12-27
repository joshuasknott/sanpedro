import { colorMaterial } from '../world/batch.ts'
import type { Batch } from '../world/batch.ts'
import type { Texture } from 'three'
import { finishFragment, finishVertex } from './finish.ts'

export type Tiles = Pick<Batch, 'vertex' | 'triangle' | 'quad'>

// Plinths have negative U, other solids use unit UVs. Tile coordinates reach
// about ±1,300. The integer offset tags tiled triangles without changing
// the texel or adding another draw or shadow pass.
export function tileFaces(batch: Batch): Tiles {
  const offset = 2048
  return {
    vertex: (p, hex, u = 0, v, light) => batch.vertex(p, hex, u + offset, v, light),
    triangle: (a, b, c) => batch.triangle(a, b, c),
    quad: (a, b, c, d, hex, u, v, x = 0, y, foot, top) =>
      batch.quad(a, b, c, d, hex, u, v, x + offset, y, foot, top),
  }
}

export function masonryMaterial(tile: Texture, plaster?: Texture) {
  const material = colorMaterial(tile)
  if (!plaster) {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        'if (vMapUv.x > 1.5) {\n#include <map_fragment>\n}',
      )
    }
    return material
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stucco = { value: plaster }
    shader.vertexShader =
      finishVertex +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vFinish = finishPlane(position, normal);
        if (abs(normal.y) > .55 && uv.x <= 1.5) vMapUv.y = 1.;
      `,
      )
    shader.fragmentShader =
      finishFragment +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec2 dx = dFdx(vFinish), dy = dFdy(vFinish);
        vec2 footprint = abs(dx) + abs(dy);
        vec2 mapDx = dFdx(vMapUv), mapDy = dFdy(vMapUv);
        if (vMapUv.x > 1.5) {
          // Keep the tile pitch and stagger weathering across the hips.
          // Pale clays chalk towards buff, darker fired tiles stay russet.
          diffuseColor *= textureGrad(map, vMapUv, mapDx, mapDy);
          float patina = textureGrad(stucco, vFinish * .108, dx * .108, dy * .108).r;
          float buff = smoothstep(.33, .58, vColor.g / max(.01, vColor.r));
          float fade = smoothstep(.20, .48, patina + .035 * buff);
          diffuseColor.rgb *= mix(vec3(.61, .53, .51), vec3(1.01, 1.09, 1.19), fade);
        } else if (vMapUv.x < -.5) {
          // Negative U marks the buried plinth. V is metres relative to
          // the threshold, so courses step with the houses on a slope.
          float depth = -vMapUv.y;
          float row = floor(depth / .28);
          vec2 pitch = vec2(.64, .28);
          vec2 block = vec2(vFinish.x, depth) / pitch + vec2(row * .5, 0.);
          vec2 edge = (.5 - abs(fract(block) - .5)) * pitch;
          vec2 aa = max(.5 * footprint, vec2(.0005));
          vec2 seam = 1. - smoothstep(.004 - aa, .004 + aa, edge);
          seam *= 1. - smoothstep(vec2(.008), vec2(.055), aa);
          float cut = fract(dot(floor(block), vec2(.7548777, .5698403)));
          diffuseColor.rgb *= limewash(dx, dy, .25) * (.83 + .14 * cut)
                            * (1. - .32 * max(seam.x, seam.y));
        } else {
          // On upright quads metre Y and unit V are affine, including
          // under perspective. Ignore small trims, soffits and flat decks.
          float span = abs(mapDx.y) + abs(mapDy.y);
          float height = footprint.y / max(.00001, span);
          float wall = smoothstep(1.75, 2.5, height) * step(.00001, span);
          float rise = mix(1., vMapUv.y * height, wall);
          float eave = wall * (1. - smoothstep(.02, .31, (1. - vMapUv.y) * height));
          diffuseColor.rgb *= limewash(dx, dy, rise) * (1. - .17 * eave);
        }
      `,
      )
  }
  return material
}
