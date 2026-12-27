import * as THREE from 'three'
import { colorMaterial } from '../world/batch.ts'

// The gravel is a thin skin above opaque sediment and water. Keep their
// depth for the lens, with a single blended pass for the lifted crest.
export function gravel(sand: THREE.Texture) {
  const m = colorMaterial(sand)
  m.transparent = true
  m.forceSinglePass = true
  m.depthWrite = false
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float coverage; varying float vGravel;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vGravel=coverage;`,
      )
    s.fragmentShader =
      'varying float vGravel;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  float grains=texture2D(map,vMapUv.yx*2.4).r;
  float cover=vGravel+.69*(grains-.24)*vGravel*(1.-vGravel);
  diffuseColor.a*=smoothstep(.07,.86,cover);
  diffuseColor.rgb*=.86+grains*.52;`,
      )
  }
  return m
}

// The rocks use metre coordinates so seams and mineral bands continue
// around a boulder, independent of its aspect ratio and slope.
export function cobbles(soil: THREE.Texture) {
  const m = colorMaterial()
  m.onBeforeCompile = (s) => {
    s.uniforms.riverGrit = { value: soil }
    s.vertexShader =
      'varying vec2 vStone;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vStone=position.xz+position.y*vec2(.36,-.71);`,
      )
    s.fragmentShader =
      'varying vec2 vStone; uniform sampler2D riverGrit;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float sand=texture2D(riverGrit,vStone*2.3).r;
  float salt=texture2D(riverGrit,vStone.yx*.87).r;
  float vein=smoothstep(.32,.48,salt+.067*sin(dot(vStone,vec2(19.,42.))));
  diffuseColor.rgb*=clamp(.43+1.71*sand+1.68*salt,.61,1.52)+vec3(.36,.4,.47)*vein;`,
      )
  }
  return m
}
