import * as THREE from 'three'
import { waterMaterial } from '../estates/pools.ts'
import { cos, sin } from './site.ts'
import { poolUniforms } from './mirror.ts'
import { rimShader } from './waterline.ts'

export type Lighting = {
  map: THREE.Texture
  rooms: THREE.Texture
  rim: THREE.Texture
  height: number
  night: THREE.IUniform<number>
  wet: THREE.IUniform<number>
}

// Orders are shared by the offline capture and the two shader atlas halves.
// Local metres relative to the villa platform. The gateway is a long
// way from the porch, so only the west wing should see that panorama.
export const villaProbes = [
  [-3.1, 1.75, -5.4],
  [-18.4, 1.52, 20.7],
  [-34.42, 1.54, -5.56],
] as const
const [porch, pool, gate] = villaProbes.map((p) => 'vec3(' + p.join(',') + ')')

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
    bool westWing = !garden && azPoint.x < -19.59 && azPoint.z < -.25;
    vec3 lo = garden ? vec3(-39.,0.,9.5) : vec3(-41.,0.,-10.1);
    vec3 hi = garden ? vec3(1.85,12.,30.) : westWing ? vec3(-16.9,8.,-3.72) : vec3(3.,11.,.1);
    vec3 origin = garden ? ${pool} : westWing ? ${gate} : ${porch};
    vec3 box = mix(lo,hi,step(vec3(0.),ray));
    vec3 start = clamp(azPoint, lo+.15, hi-.15);
    vec3 t = abs(box - start) / max(vec3(.0001),abs(ray));
    float travel = min(min(t.x,t.z),t.y);
    vec3 r = normalize(start - origin + ray*max(1.15,travel));
    float lon = .5 + atan(r.x,r.z)*.159154943;
    // Cylindrical equal-area, inverse of scripts/map/reflections.mjs.
    // Preserve the angular resolution along the horizon without spending
    // a third of the panorama on the sky and paving directly above/below.
    float lat = .5 + .5*r.y;
    // Keep the longitude wrap out of the texture derivatives, and keep
    // mip samples from spilling into the next row at the two poles.
    float row = garden ? 1. : westWing ? 2. : 0.;
    vec2 uv = vec2(lon,(5.-row+clamp(lat,.012,.988))/6.);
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
  extra?: Record<string, THREE.IUniform>,
) {
  const probeMix = new THREE.Uniform(1)
  m.userData.probeMix = probeMix
  m.name = 'Azahar · ' + name
  m.customProgramCacheKey = () => 'azahar-' + name
  m.onBeforeCompile = (shader) => {
    Object.assign(
      shader.uniforms,
      {
        azSky: { value: lighting.map },
        azDisplays: { value: lighting.rooms },
        poolRim: { value: lighting.rim },
        azHeight: { value: lighting.height },
        dusk: lighting.night,
        shower: lighting.wet,
        probeMix,
      },
      extra,
    )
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

export function poolWater(lighting: Lighting, refraction: THREE.Texture, projection = poolUniforms()) {
  const m = waterMaterial(refraction)
  m.normalScale.set(0.109, 0.096)
  m.specular.setHex(0xd5f4fa)
  m.shininess = 178
  return coat(
    m,
    lighting,
    'alberca',
    rimShader +
      `
    uniform mat4 gardenProjection;
    uniform sampler2D gardenImage;
    uniform float gardenGain;
    `,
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
    n.xz = (n.xz + chisel*(swim?.095:.139))*(swim?.68+shower*.48:.53);
    n = normalize(n);
    float graze = 1.-clamp(abs(dot(n,sight)),0.,1.);
    vec3 ray = reflect(sight,n);
    vec3 reflection = surroundings(ray, swim);
    // Reproject the reflected camera through the moving wave normal. At
    // grazing angles a reflected wall is much farther away than the water.
    // Feather the last few texels back to the garden panorama.
    if ((swim ? gardenGain : -gardenGain) > .001) {
      vec3 delta = ray - vec3(sight.x,-sight.y,sight.z);
      float reach = swim ? 7.8 : 2.45;
      float distanceToEye = length(azRay);
      float lever = distanceToEye * reach / (distanceToEye + reach);
      vec4 q = gardenProjection * vec4(azPoint + delta * lever,1.);
      vec2 imageUV = q.xy / max(.0001,q.w) * .5 + .5;
      vec2 edgeDistance = min(imageUV, 1. - imageUV);
      float coverage = smoothstep(.002,.048,min(edgeDistance.x,edgeDistance.y));
      vec4 live = texture2D(gardenImage, imageUV);
      reflection = mix(reflection, reflection*(1.-live.a) + live.rgb, coverage*abs(gardenGain));
    }
    float fresnel = (swim?.044:.14) + (swim?.91:.84)*pow(graze,4.45);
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
    // Sun caustics fade as the recessed pool lights take over. Retain
    // the mean floor energy so that the change in contrast never flashes.
    float lit = smoothstep(.015,.63,dusk);
    float sunlight = swim ? 1.-.72*lit : 1.;
    float focus = (.38+.49*deep)*(1.-.81*shower)*sunlight;
    // Pool caustics come from the sun. They should disappear in the tree
    // and eave shadows instead of projecting through to the shaded floor.
    float direct = dot(reflectedLight.directDiffuse,vec3(.21,.72,.07));
    float bounce = dot(reflectedLight.indirectDiffuse,vec3(.21,.72,.07));
    focus *= mix(.31,1.,smoothstep(.04,.47,direct/max(.001,direct+bounce)));
    vec3 water = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * vec3(.53,.736,.714);
    if (basin) {
      float tint = smoothstep(14.35,18.1,-foot.x+.29*(foot.y-19.));
      // In the midday aerial the sunlit basin tends towards emerald
      // where the tiled shelf ends. At the rock garden very little
      // direct light reaches the floor under the spreading date palms.
      vec2 west = (p - vec2(-28.25,24.55))*vec2(.305,.346);
      float cover = (1.-smoothstep(.29,1.18,dot(west,west)))*sunlight;
      vec3 poolTile = mix(vec3(.38,.884,.675),vec3(.014,.763,.562),tint);
      water *= poolTile *(1.-cover*vec3(.42,.42,.30));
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
    vec2 d1 = p-vec2(-10.,15.2), d2 = p-vec2(-25.8,25.);
    float illumination = .46 + 2.4/(1.+dot(d1,d1)*.41) + 3.1/(1.+dot(d2,d2)*.44);
    if (p.x>-7.) illumination=.71+1.2/(1.+dot(p-vec2(-3.4,22.),p-vec2(-3.4,22.)));
    vec3 glow = swim ? vec3(.008,.246,.47)*illumination : vec3(.034,.041,.038);
    water += glow*lit*mix(.74,.47+.6*caustic+.41*crest,sunlight);
    // Teak shades the upper tiles and cuts a fine line below the lip.
    water *= (1.-scatter*vec3(.61,.45,.32));
    if(swim) water *= .57+.43*smoothstep(.018,.115,rim);
    if(!swim) {
      vec2 q=p-vec2(-10.29,-1.47);
      float u=abs(dot(q,vec2(-.64172,-.76694)));
      float d=dot(q,vec2(.76694,-.64172));
      float strip=exp(-3.*abs(u-1.02))*(1.-smoothstep(3.51,4.46,d));
      float rim=1.-smoothstep(.02,.45,abs(u-1.7));
      water+=vec3(.446,.205,.057)*lit*strip;
      // The strip sits just above the water. Project the reflected
      // view ray to it, letting the softened ripples fragment the line.
      vec3 r=reflect(sight,n);
      float hitU=abs(dot(q+r.xz*(.025/max(.055,r.y)),vec2(-.64172,-.76694)));
      float ribbon=1.-smoothstep(.008,.043+min(.11,fwidth(hitU)),abs(hitU-.954));
      reflection+=vec3(1.75,.68,.18)*lit*ribbon*strip;
      reflection+=vec3(.72,.29,.055)*lit*rim*exp(-abs(d-1.14+n.x*.44));
    }
    outgoingLight = mix(water,reflection*1.08,fresnel) + reflectedLight.directSpecular;
  `,
    // Read the caustic map only at the refracted floor position.
    '',
    projection,
  )
}
