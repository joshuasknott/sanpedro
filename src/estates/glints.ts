import * as THREE from 'three'
import { inside, type Point } from '../math.ts'
import type { Pool } from './pools.ts'

// Two resolutions, in one 1024 × 768 atlas. Use the denser rows for
// large communal waterlines and the shallow pools by the fitted patios.
// Every pool has its own view from water level, including the small ones.
export const poolAtlas = { width: 1024, height: 768 }

export function stripAt(slot: number) {
  const large = slot < 64
  const width = large ? 128 : 64
  const height = large ? 40 : 16
  const index = large ? slot : slot - 64
  const columns = poolAtlas.width / width
  return {
    left: (index % columns) * width,
    top: (large ? 0 : 320) + Math.floor(index / columns) * height,
    width,
    height,
  }
}

function origin(pool: Pool): Point {
  const { x, z, ring } = pool
  if (
    inside(
      x,
      z,
      ring.flatMap((v) => [v.x, v.z]),
    )
  )
    return { x, z }
  // The centre of a crescent can fall on the lawn. Choose a point
  // inside its widest ear, never over an adjacent wall or deck.
  const points = ring.map((v) => new THREE.Vector2(v.x, v.z))
  let widest = -1
  let center = { x, z }
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(points, [])) {
    const a = ring[i],
      b = ring[j],
      c = ring[k]
    const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x))
    if (area > widest) {
      widest = area
      center = { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 }
    }
  }
  return center
}

const patios = [
  [-1432, 982],
  [-1410, 1031],
  [-625, 1108],
  [-1445, 1226],
  [-1371, 953],
  [-1626, 1197],
  [-1001, 1518],
  [-1289, 808],
]
export function poolProbes(rows: readonly Pool[]) {
  if (rows.length > 512) throw Error('Pool reflection atlas is full')
  return rows
    .map((pool) => {
      const { x, z } = origin(pool)
      const radius = Math.sqrt(Math.max(...pool.ring.map((p) => (p.x - x) ** 2 + (p.z - z) ** 2)))
      const fitted = patios.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < 42 * 42)
      const priority = (pool.waterline ? 2000 : fitted ? 1000 : 0) + Math.round(radius * 2)
      return { pool, x, z, radius, priority }
    })
    .sort((a, b) => b.priority - a.priority || a.x - b.x || a.z - b.z)
}

export function surveyWater(
  water: THREE.MeshPhongMaterial,
  atlas: THREE.Texture,
  dusk: THREE.IUniform<number>,
  wet: THREE.IUniform<number>,
) {
  const probeMix = new THREE.Uniform(1)
  water.userData.probeMix = probeMix
  water.customProgramCacheKey = () => 'garden-water'
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      poolAtlas: { value: atlas },
      poolDusk: dusk,
      poolRain: wet,
      probeMix,
    })
    const shared = 'varying vec3 poolPoint; varying vec4 poolView;\n'
    shader.vertexShader =
      shared +
      'attribute vec4 poolSite;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npoolPoint=position; poolView=poolSite;',
      )
    shader.fragmentShader =
      shared +
      'uniform sampler2D poolAtlas; uniform float poolDusk,poolRain,probeMix;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <opaque_fragment>',
        `
      // Ray reflected from two crossing trains of capillary waves. Shift
      // its origin from the viewer's part of the pool to the baked lens.
      vec3 sight=normalize(poolPoint-cameraPosition);
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      vec2 swell=vNormalMapUv;
      vec2 chop=texture2D(normalMap,mat2(2.15,-1.24,1.24,2.15)*swell-1.81*vMapUv.yx).xy-.5;
      n.xz=(n.xz+chop*.092)*(.82+poolRain*.56);
      n=normalize(n);
      float graze=1.-clamp(abs(dot(n,sight)),0.,1.);
      float contact=clamp(poolView.z,0.,1.);
      vec2 offset=poolPoint.xz-poolView.xy;
      vec3 ray=reflect(sight,n);
      float radius=poolView.w;
      float reach=max(8.,1.24*radius+3.);
      ray=normalize(ray*reach+vec3(offset.x,-.28,offset.y));
      // The small fountain shares this batch and has no assigned panorama.
      float slot=max(0.,floor(poolView.z-.5));
      bool wide=slot<64.;
      vec2 span=wide?vec2(128.,40.):vec2(64.,16.);
      float cols=wide?8.:16.;
      float index=wide?slot:slot-64.;
      vec2 base=vec2(mod(index,cols),floor(index/cols))*span;
      if(!wide)base.y+=320.;
      float u=atan(ray.x,ray.z)*.159154943+.5;
      float v=sqrt(max(0.,ray.y));
      vec2 pixel=base+vec2(1.+u*(span.x-2.),.5+(1.-v)*(span.y-1.));
      vec3 reflected=texture2D(poolAtlas,vec2(pixel.x/1024.,1.-pixel.y/768.)).rgb;
      float dark=smoothstep(.32,.95,poolDusk);
      float sunset=smoothstep(.0,.32,poolDusk)*(1.-dark);
      reflected*=mix(vec3(1.),vec3(.69,.435,.35),sunset);
      reflected*=mix(vec3(1.),vec3(.064,.10,.17),dark);
      reflected=mix(reflected,vec3(.61,.69,.76)*dot(reflected,vec3(.26,.65,.09)),.76*poolRain);
      // The light pattern moves on a submerged plane and bends under
      // the surface normal. It drifts independently of the sky.
      vec3 below=refract(sight,n,.7519);
      vec2 floorUV=vMapUv+below.xz*(.247/max(.58,-below.y));
      float net=texture2D(map,floorUV+n.zx*.071).r;
      float crossNet=texture2D(map,mat2(.75,-1.12,1.12,.75)*floorUV-.94*swell+n.xz*.054).r;
      float focus=(1.-.82*poolRain)*(1.-.6*dark);
      float caustic=net*.68+crossNet*.32;
      vec3 water=(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse)*vec3(.24,.436,.463);
      water*=1.+focus*(1.23*(caustic-.25)+.22*net*net);
      if(poolDusk>0. && contact>.5 && probeMix>0.) {
        // One bit per panorama. Keep only sites where the offset below lands
        // 20–63 cm inside a surveyed wall, clear of the corners (pool-lights test).
        const highp uint fitted[16]=uint[16](
          0x00003281u,0x00000000u,0x00100000u,0x00000050u,
          0x06100040u,0x11c80004u,0x40088190u,0x028200a8u,
          0x00000000u,0x00003604u,0x21000900u,0x80004202u,
          0x00110132u,0x48000200u,0x2c100480u,0x00000000u);
        highp uint id=uint(slot);
        if((fitted[id>>5u] & (1u<<(id&31u)))!=0u) {
          // The lens sits just below the surface. Refract it less than the
          // floor, then let the two existing wave fields break up the beam.
          vec2 bed=offset+(floorUV-vMapUv)*.33+n.xz*.51+chop*.085;
          vec2 lamp=(fract(slot*vec2(739.,489.)/1024.)-.5)*(1.25*radius);
          vec2 d=bed-(id==0u?vec2(-5.891,-7.948):lamp);
          float r2=dot(d,d);
          float core=1./(1.+4.6*r2);
          float spill=1./(1.+.124*r2);
          if(id==0u) {
            // Calle 16 has a narrow channel and a wider swimming basin.
            // A second, stronger fitting washes the wall across the deep end.
            vec2 farEnd=bed-vec2(4.594,1.641);
            float d2=dot(farEnd,farEnd);
            core+=1.17/(1.+3.15*d2);
            spill+=1.36/(1.+.082*d2);
          }
          vec3 glow=vec3(.068,.383,.292)*core+vec3(.008,.116,.148)*spill;
          float web=.73+(1.-.72*poolRain)*(.76*caustic+.32*max(net,crossNet));
          float power=.84+.32*fract(.22+slot*.38197);
          water+=glow*web*power*(dark+.46*sunset);
        }
      }
      float fresnel=.066+.86*pow(graze,4.5);
      outgoingLight=mix(water,reflected*1.12,contact*fresnel*probeMix)+reflectedLight.directSpecular;
      #include <opaque_fragment>
      `,
      )
  }
}
