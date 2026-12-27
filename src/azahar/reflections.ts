import * as THREE from 'three'
import { waterMaterial } from '../estates/pools.ts'
import { cos, sin } from './site.ts'
import { rimShader } from './waterline.ts'

export type Lighting = {
  map: THREE.Texture
  rim: THREE.Texture
  height: number
  night: THREE.IUniform<number>
  wet: THREE.IUniform<number>
}

const varyings = `
  varying vec3 azPoint, azRay, azNormal;
  varying vec2 azUV;
`

// Positions are in house coordinates in metres, with the deck at y = 0.
// Intersect the reflection with a box around each garden. The nearest
// palms then move across the glass as the player walks past a window.
const projected = `
  uniform sampler2D azSky;
  uniform float dusk, shower, probeMix;

  vec3 surroundings(vec3 ray, bool garden) {
    vec3 lo = garden ? vec3(-39.,0.,9.5) : vec3(-41.,0.,-10.1);
    vec3 hi = garden ? vec3(1.85,12.,30.) : vec3(3.,11.,.1);
    vec3 origin = garden ? vec3(-18.4,1.52,20.7) : vec3(-3.1,1.75,-5.4);
    vec3 box = mix(lo,hi,step(vec3(0.),ray));
    vec3 start = clamp(azPoint, lo+.15, hi-.15);
    vec3 t = abs(box - start) / max(vec3(.0001),abs(ray));
    float travel = min(min(t.x,t.z),t.y);
    vec3 r = normalize(start - origin + ray*max(1.15,travel));
    float lon = .5 + atan(r.x,r.z)*.159154943;
    float lat = .5 + asin(clamp(r.y,-.9999,.9999))*.318309886;
    // Keep the longitude wrap out of the texture derivatives, and keep
    // mip samples from spilling into the next row at the two poles.
    vec2 uv = vec2(lon,(garden?.50:.75)+.25*clamp(lat,.023,.977));
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= floor(dx.x+.5);
    dy.x -= floor(dy.x+.5);
    vec3 day = textureGrad(azSky,uv,dx,dy).rgb;
    vec3 night = textureGrad(azSky,uv-vec2(0.,.5),dx,dy).rgb;
    float sunset = smoothstep(.0,.32,dusk)*(1.-smoothstep(.32,.96,dusk));
    day *= mix(vec3(1.),vec3(.6,.42,.36),sunset);
    vec3 reflected = mix(day,night,smoothstep(.05,.88,dusk));
    vec3 grey = vec3(dot(reflected,vec3(.26,.65,.09)));
    reflected = mix(reflected,grey*vec3(.68,.76,.87),shower*.74);
    return reflected*probeMix;
  }
`

export function coat<T extends THREE.Material>(
  m: T,
  lighting: Lighting,
  name: string,
  declarations: string,
  finish: string,
  mapFragment = '#include <map_fragment>',
) {
  const probeMix = new THREE.Uniform(1)
  m.userData.probeMix = probeMix
  m.name = 'Azahar · ' + name
  m.customProgramCacheKey = () => 'azahar-' + name
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      azSky: { value: lighting.map },
      poolRim: { value: lighting.rim },
      azHeight: { value: lighting.height },
      dusk: lighting.night,
      shower: lighting.wet,
      probeMix,
    })
    shader.vertexShader =
      'uniform float azHeight;\n' +
      varyings +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 eyeLocal = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix);
        azPoint = position - vec3(0.,azHeight,0.);
        azRay = position - eyeLocal;
        azNormal = normal;
        azUV = uv;
      `,
      )
    shader.fragmentShader =
      varyings +
      projected +
      declarations +
      shader.fragmentShader
        .replace('#include <map_fragment>', mapFragment)
        .replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>')
  }
  return m
}

export function poolWater(lighting: Lighting, refraction: THREE.Texture) {
  const m = waterMaterial()
  m.map = refraction
  m.normalScale.set(0.109, 0.096)
  m.specular.setHex(0xd5f4fa)
  m.shininess = 178
  return coat(
    m,
    lighting,
    'alberca',
    rimShader,
    `
    vec3 worldN = inverseTransformDirection(normal,viewMatrix);
    vec3 n = vec3(dot(worldN.xz,vec2(${cos},${sin})),worldN.y,
                  dot(worldN.xz,vec2(${-sin},${cos})));
    vec3 sight = normalize(azRay);
    bool swim = azPoint.z>9.;
    // Short cross-waves split up the longer repeating swell. The sheltered
    // door pools stay calmer than the open water between the palms.
    vec2 ring = vNormalMapUv * mat2(1.83,-1.22,1.22,1.83) - 1.87*vMapUv.yx;
    vec2 chisel = texture2D(normalMap,ring+n.zx*.22).xy-.5;
    n.xz = (n.xz + chisel*.139)*(swim?.82+shower*.35:.57);
    n = normalize(n);
    float graze = 1.-clamp(abs(dot(n,sight)),0.,1.);
    vec3 reflection = surroundings(reflect(sight,n), swim);
    float fresnel = (swim?.056:.15) + .85*pow(graze,4.6);
    vec2 p = azPoint.xz;
    float rim = rimDistance(p);
    // The photographed wading shelf fans out from the palm island.
    // The separate lap pool and the four entrance steps retain their colours.
    bool basin = vColor.r > .99;
    float slope = smoothstep(14.35,18.1,-p.x+.29*(p.y-19.));
    float deep = basin ? slope : (swim?.56:0.);
    float edge = smoothstep(.02,.57,rim);
    vec3 below = refract(sight,n,.7519);
    float depth = .24 + deep*1.25;
    vec2 foot = p + below.xz * min(depth/max(.57,-below.y),.07+rim*1.13);
    vec2 uv = vMapUv + (foot-p) / 3.7;
    // Intersect two projected webs of focused sunlight. The surface and
    // the floor then move at different rates, even from a fixed viewpoint.
    float net = texture2D(map,uv + n.zx*.068).r;
    float crossNet = texture2D(map,mat2(.75,-1.12,1.12,.75)*uv - .94*vNormalMapUv + n.xz*.052).r;
    float caustic = net*.69 + crossNet*.31;
    float crest = max(net,crossNet);
    float focus = (.47+.8*deep)*(1.-.81*shower);
    vec3 water = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * vec3(.53,.736,.714);
    if (basin) {
      float tint = smoothstep(14.35,18.1,-foot.x+.29*(foot.y-19.));
      water *= mix(vec3(.386,.759,.65),vec3(.012,.46,.54),tint);
    }
    // Filter the mortar lines out when individual glass tiles are smaller
    // than a few pixels. This keeps the far edge free of moire.
    vec2 tile = foot*22.;
    vec2 width = fwidth(tile);
    vec2 joint = abs(fract(tile)-.5);
    vec2 fade = 1.-smoothstep(vec2(.09),vec2(.53),width);
    vec2 grout = fade*smoothstep(.445-width*.45,.48+width*.5,joint);
    water *= 1. - .145 * max(grout.x,grout.y);
    water *= 1. + focus*(1.14*(caustic-.25) + .23*crest*crest);
    float scatter = swim ? 1.-edge : 0.;
    // The small pools by the door pick up the porch lights, with no
    // underwater pool lamps. Vary the illumination across the main pool.
    float lit = smoothstep(.015,.63,dusk);
    vec2 d1 = p-vec2(-10.,15.2), d2 = p-vec2(-25.8,25.);
    float illumination = .46 + 2.4/(1.+dot(d1,d1)*.41) + 3.1/(1.+dot(d2,d2)*.44);
    if (p.x>-7.) illumination=.71+1.2/(1.+dot(p-vec2(-3.4,22.),p-vec2(-3.4,22.)));
    vec3 glow = swim ? vec3(.008,.246,.47)*illumination : vec3(.034,.041,.038);
    water += glow*lit*(.47+.6*caustic+.41*crest);
    // Teak shades the upper tiles and cuts a fine line below the lip.
    water *= (1.-scatter*vec3(.61,.45,.32));
    if(swim) water *= .57+.43*smoothstep(.018,.115,rim);
    if(!swim) {
      vec2 q=p-vec2(-10.29,-1.47);
      float u=abs(dot(q,vec2(-.64172,-.76694)));
      float d=dot(q,vec2(.76694,-.64172));
      float strip=exp(-3.*abs(u-1.02))*(1.-smoothstep(3.51,4.46,d));
      float rim=1.-smoothstep(.02,.45,abs(u-1.7));
      water+=vec3(.335,.174,.052)*lit*strip;
      reflection+=vec3(.72,.29,.055)*lit*rim*exp(-abs(d-1.14+n.x*.44));
    }
    outgoingLight = mix(water,reflection*1.08,fresnel) + reflectedLight.directSpecular;
  `,
    // Read the caustic map only at the refracted floor position.
    '',
  )
}
