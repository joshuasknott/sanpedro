import * as THREE from 'three'
import { ease, mix } from '../math.ts'
import type { Assets } from './assets.ts'
import { trimBatch } from './chunks.ts'

// WMS GetMap in scripts/map/source.py. Equirectangular UVs are exact in
// this game's metre grid. Texture Y increases northwards after WebGL upload.
export const orthoBounds = {
  x: (-5.027 + 4.988) * 89610,
  z: (36.48 - 36.496) * 111100,
  w: (5.027 - 4.97) * 89610,
  h: (36.496 - 36.457) * 111100,
}

// All materials in this renderer use the same radial depth. At the end of
// the streaming radius, screen-door fading lets the orthophoto show through
// before scenery cells unload. Colour alone would leave a wall of fog.
const fadeEnd = 0.99
const radialDepth = `
    #ifdef USE_FOG
      vFogDepth=length(mvPosition.xyz);
    #endif
  `
const distanceFade = `
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float fogFactor=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
      #else
        float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
        // Sparse leaf cards lose their silhouette to screen-door fading.
        // Send them into haze first and dissolve only at the edge of a cell.
        #ifdef DISTANT_CROWNS
          float dissolve = .94;
          fogFactor += 1.45 * smoothstep(.64,.98,vFogDepth/fogFar);
        #else
          float dissolve = .89;
          fogFactor += 1.24 * smoothstep(.64,.99,vFogDepth/fogFar);
        #endif
        if (vFogDepth > dissolve*fogFar) {
          float t=smoothstep(dissolve,${fadeEnd},vFogDepth/fogFar);
          float scatter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if (t>=scatter) discard;
        }
      #endif
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.37*fogFactor);
    #endif
  `

export function installDistanceFade() {
  THREE.ShaderChunk.fog_vertex = radialDepth
  THREE.ShaderChunk.fog_fragment = distanceFade
}

// Only this shader pair guarantees that all fragments beyond the cutoff
// are discarded. Allow a metre for CPU/GPU rounding at the edge of the fade.
export function fadeLimit(scene: THREE.Scene, material: THREE.Material) {
  const fog = scene?.fog
  if (
    !(fog instanceof THREE.Fog) ||
    !(fog.far > 0) ||
    scene.overrideMaterial ||
    !(material instanceof THREE.MeshLambertMaterial) ||
    !material.fog ||
    material.transparent ||
    THREE.ShaderChunk.fog_vertex !== radialDepth ||
    THREE.ShaderChunk.fog_fragment !== distanceFade
  )
    return Infinity
  return fog.far * fadeEnd + 1
}

export const aerialShader = `
  uniform sampler2D tRegion;
  uniform sampler2D tTown;
  uniform float lowSun;
  uniform float night;
  uniform vec3 atmosphere;
  uniform float rain;
  vec3 distantColor(vec2 p, float d) {
    vec2 uv = vec2(.5+p.x/14696.04,(5221.7-p.y)/13665.3);
    vec3 ortho = texture2D(tRegion,uv).rgb;
    vec2 sp=vec2((p.x+3494.79)/5107.77,(2555.3-p.y)/4332.9);
    vec2 edge=min(sp,1.-sp);
    vec3 town=texture2D(tTown,sp).rgb;
    ortho=mix(ortho,town,smoothstep(.001,.088,min(edge.x,edge.y)));
    vec3 surface = max(vec3(0.),(ortho-vec3(.037,.038,.032))*1.18);
    surface *= mix(vec3(.95,1.075,1.06),vec3(.93,.728,.596),lowSun);
    if(night>.0){
      vec2 lot=floor(p*.23);
      float light=fract(sin(dot(lot,vec2(5.98,18.27)))*1501.);
      float built=smoothstep(.175,.49,surface.r)*smoothstep(.13,.47,surface.g);
      surface*=vec3(.029,.069,.147);
      surface+=vec3(.64,.31,.082)*built*smoothstep(.923,.998,light);
    }
    // Atmospheric perspective accumulates over the valley, leaving detail
    // between the end of the modelled streets and the mountain silhouettes.
    float fog = .155+.785*(1.-exp(-max(d-225.,0.)*.000514));
    // Denser air above wet fields shortens the view across the valley.
    if(rain>0.) {
      surface *= vec3(.69,.74,.8);
      fog=mix(fog,.95,smoothstep(140.,3800.,d)*.86);
    }
    float border = max(abs(uv.x-.5),abs(uv.y-.5));
    fog = mix(fog,.95,smoothstep(.43,.51,border));
    return mix(surface,atmosphere,fog);
  }
`

export interface Air {
  tideClock: THREE.IUniform<number>
  tideSun: THREE.IUniform<THREE.Vector3>
  tideSlope: THREE.IUniform<THREE.Texture>
  atmosphere: THREE.IUniform<THREE.Color>
  lowSun: THREE.IUniform<number>
  night: THREE.IUniform<number>
  rain: THREE.IUniform<number>
  tRegion: THREE.IUniform<THREE.Texture>
  tTown: THREE.IUniform<THREE.Texture>
}

function terrain(assets: Assets) {
  const xs = 297,
    zs = 277
  if (assets.region.length !== xs * zs) throw Error('Region dimensions')
  const xyz = new Float32Array(xs * zs * 3)
  for (let j = 0; j < zs; j++)
    for (let i = 0; i < xs; i++) {
      const x = i * 50 - 7400,
        z = j * 50 - 8500,
        k = i + xs * j
      const inner = assets.streets.height(x, z)
      const outside = ease(Math.max(Math.abs(x + 960) - 2200, Math.abs(z - 440) - 1940) / 320)
      let h = mix(inner, assets.region[k] * 0.1, outside)
      const shore = assets.streets.shore(x)
      if (x > -3300 && x < 1500 && z > shore - 20) h = Math.min(h, (shore - z) * 0.08)
      if (h < 0.21) h = -14
      const skyline = ease((Math.hypot(x, z) - 4700) / 1800)
      xyz[k * 3] = x
      xyz[k * 3 + 1] = h - 3.95 - skyline * 252
      xyz[k * 3 + 2] = z
    }
  return { xyz, xs, zs }
}

/** A second, sparse digital elevation mesh behind the playable roads. Each
 * patch is frustum-culled. Geometry below sea level is omitted entirely. */
export function createRegion(a: Assets, air: Air) {
  const root = new THREE.Group()
  root.name = 'Serranía de Ronda · MDT25'
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air },
    vertexShader: `
      varying vec3 site;
      void main() {
        site=position;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader:
      aerialShader +
      `
      varying vec3 site;
      void main(){
        gl_FragColor=vec4(distantColor(site.xz,distance(cameraPosition,site)),1.);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const { xyz, xs, zs } = terrain(a)
  const step = 72
  for (let v = 0; v < zs - 1; v += step)
    for (let u = 0; u < xs - 1; u += step) {
      const vertices: number[] = [],
        indices: number[] = []
      const right = Math.min(u + step, xs - 1),
        bottom = Math.min(v + step, zs - 1)
      const stride = right - u + 1
      for (let j = v; j <= bottom; j++)
        for (let i = u; i <= right; i++) {
          const k = i + j * xs
          vertices.push(xyz[k * 3], xyz[k * 3 + 1], xyz[k * 3 + 2])
          if (i === u || j === v) continue
          const n = vertices.length / 3 - 1
          if (Math.max(xyz[k * 3 + 1], xyz[(k - xs) * 3 + 1], xyz[(k - xs - 1) * 3 + 1], xyz[(k - 1) * 3 + 1]) < -8)
            continue
          indices.push(n - stride - 1, n - 1, n, n, n - stride, n - stride - 1)
        }
      if (!indices.length) continue
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
      geo.setIndex(indices)
      geo.computeBoundingSphere()
      const mesh = new THREE.Mesh(geo, material)
      // A full strip is two triangles per column. Coarser spacing than
      // town geometry makes metre bins here nearly one box per triangle.
      trimBatch(mesh, 24, { fixed: true, compact: true })
      mesh.renderOrder = 6
      root.add(mesh)
    }
  return root
}
