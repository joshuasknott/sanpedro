import * as THREE from 'three'
import { waterMaterial } from '../estates/pools.ts'
import { cos, sin } from './site.ts'

export type Lighting = {
  map: THREE.Texture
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
) {
  const probeMix = new THREE.Uniform(1)
  m.userData.probeMix = probeMix
  m.name = 'Azahar · ' + name
  m.customProgramCacheKey = () => 'azahar-' + name
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      azSky: { value: lighting.map },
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
      shader.fragmentShader.replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>')
  }
  return m
}

export function poolWater(lighting: Lighting) {
  const m = waterMaterial()
  m.normalScale.set(0.33, 0.3)
  m.specular.setHex(0xd5f4fa)
  m.shininess = 135
  return coat(
    m,
    lighting,
    'alberca',
    '',
    `
    vec3 worldN = inverseTransformDirection(normal,viewMatrix);
    vec3 n = vec3(dot(worldN.xz,vec2(${cos},${sin})),worldN.y,
                  dot(worldN.xz,vec2(${-sin},${cos})));
    vec3 sight = normalize(azRay);
    bool swim = azPoint.z>9.;
    float graze = 1.-clamp(abs(dot(n,sight)),0.,1.);
    vec3 reflection = surroundings(reflect(sight,n), swim);
    float fresnel = .095 + .69*pow(graze,4.2);
    vec3 water = outgoingLight*vec3(.61,.8,.73);
    vec2 drift = vMapUv*1.87 + n.xz*.045 - vNormalMapUv*1.92;
    float caustic = texture2D(map,drift).r;
    float crest = smoothstep(.79,1.,caustic);
    water *= .72 + .35*caustic + .49*crest;
    vec2 p = azPoint.xz;
    vec2 offset = p - vec2(-11.72,18.35);
    float island = length(offset)-1.13;
    float lip = min(abs(p.y-14.45) + 2.*max(0.,abs(p.x+12.9)-2.9),abs(p.x+7.71));
    float scatter = (1.-smoothstep(0.,.75,min(island,lip)));
    // The small pools by the door pick up the porch lights, with no
    // underwater pool lamps. Vary the illumination across the main pool.
    float lit = smoothstep(.015,.63,dusk);
    vec2 d1 = p-vec2(-10.,15.2), d2 = p-vec2(-25.8,25.);
    float illumination = .46 + 2.4/(1.+dot(d1,d1)*.41) + 3.1/(1.+dot(d2,d2)*.44);
    if (p.x>-7.) illumination=.71+1.2/(1.+dot(p-vec2(-3.4,22.),p-vec2(-3.4,22.)));
    vec3 glow = swim ? vec3(.006,.21,.41)*illumination : vec3(.007,.03,.037);
    water += glow*lit*(.47+.6*caustic+.41*crest);
    water *= 1.-scatter*.46;
    outgoingLight = mix(water,reflection*1.1,fresnel);
  `,
  )
}
