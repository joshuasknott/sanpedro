import * as THREE from 'three'
import { strand } from '../mouth/drift.ts'
import { riverLight } from '../mouth/reflection.ts'
import { bankDistance, shoreTexture } from '../mouth/margins.ts'
import type { Air } from '../world/region.ts'
import { terrainTiles, type TerrainTile } from './terrain.ts'
import type { Assets, Textures } from '../world/assets.ts'

// Shared world-space material. The OSM hole bearing steers each mower pass.
// Site indices follow scripts/map/golf.py. Only the short cut is striped.
function surface(textures: Textures, time: THREE.Uniform<number>, fairways: ArrayBuffer, air?: Air) {
  const mat = new THREE.MeshLambertMaterial({
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  mat.name = 'Guadalmina · césped, arena y cauce'
  const gain = new THREE.Uniform(1)
  mat.userData.probeMix = gain
  const margin = shoreTexture(fairways)
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      tideSlope: air?.tideSlope ?? { value: textures.soil },
      tideSun: air?.tideSun ?? { value: new THREE.Vector3(0, 1, 0) },
      atmosphere: air?.atmosphere ?? { value: new THREE.Color(0xb3c6d1) },
      lowSun: air?.lowSun ?? { value: 0 },
      night: air?.night ?? { value: 0 },
      golfLawn: { value: textures.lawn },
      golfSand: { value: textures.sand },
      golfSoil: { value: textures.soil },
      golfTime: time,
      riverRain: air?.rain ?? { value: 0 },
      banksMap: { value: textures.river },
      bankGain: gain,
      shoreBand: { value: margin },
    })
    const varying = 'varying vec4 gSite; varying vec2 gCut;\n'
    shader.vertexShader =
      varying +
      'attribute vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      gSite = vec4(position.xz, site.x, site.z / 255.0);
      float az = site.y * (3.14159265 / 255.0);
      vec2 along = vec2(cos(az), sin(az));
      gCut = vec2(dot(position.xz, along), dot(position.xz, vec2(-along.y, along.x)));`,
      )
    shader.fragmentShader =
      varying +
      `
      uniform sampler2D golfLawn, golfSoil, golfSand;
      uniform float golfTime, lowSun, night;
      uniform vec3 atmosphere, tideSun;
      uniform sampler2D tideSlope;
      ${riverLight}
      ${bankDistance}
      // The last wave leaves a dark, uneven tide mark on the gravel.
      vec3 wetEdge(vec2 p,float metres, float noise){
          ${strand('golfSand', 'texture2D(golfSoil,p*.023).r')}
          float grit = texture2D(golfSoil,p*.81).r;
          float soak = .73+clamp(4.3*(noise-.16)+1.5*(grit-.17),-.39,.64);
          float wet = 1.-smoothstep(.16,soak+.23,metres);
          return strand * mix(vec3(1.),vec3(.47,.43,.40),wet);
      }
      float stripe(float p) {
        float f = max(0.02, fwidth(p));
        float s = abs(fract(p) - .5) - .25;
        return (smoothstep(-f, f, s) - .5) * (1.0 - smoothstep(.15, .5, f));
      }
      // The short grass rolls into a darker collar at the Calle 9 crossing.
      // Fit the two rounded ends to the fairway survey. The dry shoulders
      // in the PNOA aerial follow the pavement and cart path separately.
      void coastalCut(vec2 p, inout vec3 base, float soil, vec2 fibre, float fine) {
        vec2 road = p - vec2(-1463.26,1867.99);
        float radius2 = dot(road,road);
        float edge = 0., shoulder = 0., weight = 0.;
        if (radius2 < 2916.) {
          weight = 1.-smoothstep(1024.,2916.,radius2);
          float side = dot(road,vec2(.939,.342));
          shoulder = abs(side)-5.25;
          if (side < 0.) {
            vec2 q = p - vec2(-1483.5,1865.);
            float bend = max(0.,dot(q,vec2(.49,.872))-.91);
            edge = length(vec2(dot(q,vec2(.888,-.462))-.26+.122*bend,.884*bend))-14.84;
            float z = p.y-1842.74;
            float path = p.x+1466.74-.08*z-.45*min(z,0.);
            shoulder = min(shoulder,abs(path)-1.08+max(0.,z-18.5));
          } else {
            vec2 q = p - vec2(-1457.,1895.);
            float bend = max(0.,2.2-dot(q,vec2(.675,.738)));
            edge = length(vec2(dot(q,vec2(.745,-.667))+2.37-.291*bend,.771*bend))-10.12;
            float path = dot(road,vec2(.782,-.623));
            shoulder = min(shoulder,abs(path)-1.08+max(0.,road.y-28.));
          }
        } else {
          // Along Calle 9A the path stays straight while the cut bows
          // towards it, leaving a strip of sun-bleached rough in between.
          vec2 q = p - vec2(-1478.87,2007.03);
          if (dot(q,q)>1764.) return;
          float u = dot(q,vec2(.831,-.557));
          float v = dot(q,vec2(.557,.831));
          weight = 1.-smoothstep(.68,1.,max(abs(u-5.)/30.,abs(v-5.)/17.));
          edge = 14.5-3.94*smoothstep(-10.,6.,u)+.6*smoothstep(18.,30.,u)-v;
          shoulder = abs(v)-1.1;
        }
        // Use the existing blade colour and soil grain to break up both
        // edges. The last mower pass fades before the worn path margin.
        float straw = fibre.r-fibre.g-.083;
        float tuft = clamp(5.*(soil-.157)+1.25*straw+.65*(fine-.234),-.48,.48);
        float dry = smoothstep(-.18,.29,tuft);
        float collar = 1.-smoothstep(.24,2.35,abs(edge+.84*tuft));
        float wear = 1.-smoothstep(.04,1.65,shoulder+.95*tuft);
        vec3 blades = base*mix(vec3(.79,.89,.94),vec3(1.11,.98,.92),dry);
        blades = mix(blades,mix(vec3(.056,.136,.043),vec3(.126,.178,.052),dry),.85*collar);
        blades = mix(blades,vec3(.224,.174,.083),wear*(.36+.54*dry));
        base = mix(base,blades,weight);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 p = gSite.xy;
      float k = floor(gSite.z + .5);
      float d = gSite.w;
      float mottling = texture2D(golfSoil, p * .031).r;
      vec3 albedo;
      vec3 glint = vec3(0.);
      if (k == 5.0) {
        // Narrow scalloped faces lead down to a combed, buff sand floor.
        vec3 sand = texture2D(golfSand, p * .31).rgb;
        float rake = stripe(dot(p, vec2(3.6, 4.4)) + .55 * sin(p.x * .4));
        float edge = .61 + .39 * smoothstep(.02, .93, d);
        albedo = sand * vec3(2.86, 2.98, 3.19) * edge * (.94 + .12 * rake + .35 * mottling);
      } else if (k == 7.0) {
        vec3 dry = texture2D(golfSand, p * .22).rgb;
        float fleck = texture2D(golfSoil, p * 1.61).r;
        albedo = dry * vec3(1.21, 1.25, 1.34) * (.61 + 2.2 * fleck + .18 * d);
        if(p.x > -1576. && p.x < -1480. && p.y > 2080. && p.y < 2206.) {
          albedo = mix(albedo,wetEdge(p,bankDistance(p),mottling),smoothstep(2080.,2096.,p.y)*(1.-smoothstep(2194.,2206.,p.y)));
        }
      } else if (k >= 8.0) {
        // Two off-axis flows, a stony shallows colour, and cool reflected
        // skylight at grazing angles. No extra transparent water pass.
        float t = golfTime * (k == 8.0 ? .12 : .041);
        float n = texture2D(golfSoil, p * vec2(.11,.49) - vec2(.31*t,t)).r;
        float r = texture2D(golfSand, mat2(.66,.75,-.75,.66)*p*vec2(.16,.57) + vec2(.5*t,-.8*t)).r;
        vec2 wind = texture2D(tideSlope,p*vec2(.075,.155)-vec2(.09*t,.19*t)).xy-.5;
        vec2 capillary = texture2D(tideSlope,p.yx*vec2(.28,.13)+vec2(-.45*t,.17*t)).xy-.5;
        vec2 slope = .43*wind+.23*capillary;
        vec3 up = normalize(vec3(slope.x,1.,slope.y));
        vec3 eye = inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        float fresnel = .043+.90*pow(1.0-clamp(dot(eye,up),0.,1.),4.);
        float sparkle = clamp(dot(up,normalize(tideSun+eye)),0.,1.);
        float depth = smoothstep(.016,.36,d+.10*(r-.2)+.24*(mottling-.16));
        float light = (.045+.955*(1.-night));
        vec3 reflected = atmosphere*mix(vec3(.49,.78,.91),vec3(1.,.82,.67),lowSun);
        vec3 deep = k == 8.0 ? vec3(.037,.105,.104) : vec3(.029,.076,.08);
        vec3 shelf = mix(vec3(.125,.15,.113), deep, smoothstep(0.0,.85,d));
        vec3 dampBed = texture2D(golfSand,p*.225).rgb*vec3(.77,.71,.62);
        float scatter = .2;
        if(k == 8.0 && p.x > -1580. && p.x < -1490. && p.y > 2020. && p.y < 2202.) {
          // Follow the welded waterline, even across the two limbs of the spit.
          float pool = smoothstep(2020.,2042.,p.y)*(1.-smoothstep(2177.,2202.,p.y));
          float margin = bankDistance(p);
          float silt = clamp(3.5*(mottling-.16)+1.6*(dampBed.r-.2),-.68,.68);
          float eddy = .31*wind.x+.47*capillary.y+.56*(n-r);
          float channel = smoothstep(.12,4.6,margin+1.8*silt+eddy);
          float shoal = smoothstep(-.24,1.48,margin+.35*d+silt+eddy);
          depth = mix(depth,.26*depth+.74*shoal,pool);
          // Warm sediment on the submerged ledge gives way to green
          // water and then a cooler, darker centre. Let direct sun through.
          vec3 mud = dampBed * vec3(.82,.88,.52);
          vec3 olive = mix(vec3(.092,.112,.042),vec3(.043,.089,.052),shoal);
          vec3 centre = mix(vec3(.016,.048,.039),vec3(.049,.079,.042),.51+.64*silt);
          shelf = mix(shelf,mix(olive,centre,channel),pool);
          dampBed = mix(dampBed,mud,pool);
          scatter *= 1.-.78*pool;
          // A low canopy reflected in the ripples. Open up the sky along
          // the centre of the pool and again as it reaches the sea.
          float horizon = eye.y+1.75*dot(eye.xz,slope);
          float sky = smoothstep(.03,.34,horizon+.21*channel+.19*silt+.27*eddy);
          reflected *= mix(vec3(1.),mix(vec3(.10,.14,.052),vec3(.53,.45,.27),sky),pool);
        }
        if(k==8. && p.x < -1476. && p.x > -1680. && p.y>1838. && p.y < 2202. && bankGain>0.) {
          float pool=smoothstep(1838.,1866.,p.y)*(1.-smoothstep(2184.,2202.,p.y));
          float area=smoothstep(.05,.86,depth)*pool;
          vec2 rush=texture2D(tideSlope, mat2(.78,.62,-.62,.78)*p*vec2(.32,1.04)-vec2(.16*t,.45*t)).xy-.5;
          // Most of the surface is sheltered from the sea breeze. Fine
          // cross-currents wrinkle the silhouette on the lee shore.
          vec3 ripple=normalize(vec3((.47*slope+.085*rush)*(.92+.74*riverRain),1.).xzy);
          vec3 ray=reflect(-eye,ripple);
          float facing=clamp(dot(eye,ripple),0.,1.);
          vec3 bank=reflectedBanks(p,ray,length(vViewPosition));
          float openSky=smoothstep(.55,.88,ray.y);
          bank=mix(bank,atmosphere*vec3(.73,.85,.97)*light,openSky);
          float film=.038+.90*pow(1.-facing,4.);
          // Reflected radiance already includes the evening light.
          // Absorb more red near the deeper centre of the pool.
          reflected=mix(reflected,bank/max(.045,light),area);
          fresnel=mix(fresnel,film,area);
          shelf*=mix(vec3(1.),vec3(.59,.79,.76),area);
          scatter*=1.-.7*area;
          sparkle=mix(sparkle,clamp(dot(ripple,normalize(tideSun+eye)),0.,1.),area);
        }
        glint = light*depth*(reflected*(.9*fresnel + .105*wind.x)+
          mix(vec3(.99,.93,.87),vec3(1.,.65,.37),lowSun)*(.45*pow(sparkle,48.)+4.9*pow(sparkle,625.)));
        albedo=mix(dampBed,shelf*(.50+n+1.09*r)*(1.-.73*fresnel),depth);
        albedo+=scatter*vec3(.50,.52,.46)*smoothstep(.38,.58,r+n)*depth;
        if(k==8. && p.x > -1576. && p.x < -1480. && p.y > 2080. && p.y < 2206.) {
          // The shallow bed remains visible beneath the last ripples.
          // Dissolve the reflection against it instead of a straight cut.
          float m=bankDistance(p);
          if(m<1.74){
            float wash=clamp(1.7*(n-r)+.35*(wind.y+capillary.x),-.19,.21);
            float grit=texture2D(golfSoil,p*.49).r;
            float fringe=clamp(.47+2.2*(mottling-.16)+1.5*(grit-.17)+wash,.19,1.05);
            float edge=(1.-smoothstep(.16,fringe+.42,m))*smoothstep(2080.,2096.,p.y)*(1.-smoothstep(2194.,2206.,p.y));
            albedo=mix(albedo,wetEdge(p,0.,mottling),edge);
            glint*=1.-edge;
          }
        }
      } else {
        vec2 fibre = texture2D(golfLawn, p * .245).rg;
        float fine = texture2D(golfLawn, p.yx * vec2(.71,-.94)).g;
        float turf = .46 + .97*fibre.r + .70*fine + .69*mottling;
        // The rough keeps the olive/oat variation of the surrounding valley.
        albedo = mix(vec3(.069,.13,.044), vec3(.168,.177,.067), smoothstep(.07,.25,mottling));
        if (k == 1.0) {
          float pass = stripe((gCut.y + .19 * gCut.x) / 10.8);
          float crossCut = stripe((gCut.x - .19 * gCut.y) / 13.75);
          albedo = vec3(.118,.232,.066) * (1.0 + .195 * pass + .053 * crossCut);
        } else if (k == 2.0) {
          albedo = vec3(.173,.282,.087) * (1.0 + .097 * stripe((p.x + .42*p.y)/3.9));
        } else if (k == 3.0) {
          albedo = mix(vec3(.129,.25,.078), vec3(.197,.333,.108), smoothstep(.0,.81,d));
          albedo *= 1.0 + .079*stripe(dot(p,vec2(.21,-.17))) + .041*stripe(dot(p,vec2(.17,.21)));
          turf = mix(1.0,turf,.53);
        } else if (k == 4.0) {
          albedo = vec3(.082,.184,.048);
        } else if (k == 6.0) {
          albedo = mix(vec3(.045,.071,.023), vec3(.111,.177,.053), smoothstep(.03,.7,d));
        }
        if (k <= 1.) coastalCut(p,albedo,mottling,fibre,fine);
        albedo *= turf;
      }
      diffuseColor.rgb *= albedo;
    `,
        )
        .replace('#include <opaque_fragment>', 'outgoingLight+=max(vec3(0.),glint);\n#include <opaque_fragment>')
  }
  return mat
}

function geometry({ position, site, indices }: TerrainTile) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geo.setAttribute('site', new THREE.BufferAttribute(site, 3))
  geo.setIndex(new THREE.BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// A 320 m survey tile may only have turf in its far corner. Group by
// one vertex, but bound the entire triangle, including long river faces.
function turfBounds({ indices, position }: TerrainTile) {
  const boxes = new Map<number, THREE.Box3>()
  const p = new THREE.Vector3()
  for (let i = 0; i < indices.length; i += 3) {
    p.fromArray(position, indices[i] * 3)
    const key = Math.floor(p.x / 40) * 65536 + Math.floor(p.z / 40)
    let box = boxes.get(key)
    if (!box) {
      box = new THREE.Box3()
      boxes.set(key, box)
    }
    box.expandByPoint(p)
    box.expandByPoint(p.fromArray(position, indices[i + 1] * 3))
    box.expandByPoint(p.fromArray(position, indices[i + 2] * 3))
  }
  return Array.from(boxes.values(), (box) => box.expandByScalar(0.1))
}

export function createTurf({ textures, fairways }: Assets, air?: Air) {
  const root = new THREE.Group()
  const time = new THREE.Uniform(0)
  const material = surface(textures, time, fairways, air)
  const identity = new THREE.Matrix4()
  const reach = new THREE.Sphere()
  // Under 4 MiB of vertex/index buffers for all courses. Decode during
  // scene construction so entering a new fairway never blocks a drive.
  const tiles = terrainTiles(fairways).map((row) => {
    const mesh = new THREE.Mesh(geometry(row), material)
    const bounds = turfBounds(row)
    mesh.intersectsFrustum = function (frustum) {
      if (!frustum.intersectsObject(this)) return false
      if (reach.isEmpty() || !this.matrixWorld.equals(identity)) return true
      for (const box of bounds) if (box.intersectsSphere(reach) && frustum.intersectsBox(box)) return true
      return false
    }
    mesh.receiveShadow = true
    mesh.renderOrder = -2
    mesh.visible = false
    root.add(mesh)
    return { x: row.x + 160, z: row.z + 160, mesh }
  })
  function update(x: number, z: number, seconds: number, range: number, eye?: THREE.Vector3) {
    time.value = seconds
    // region.ts discards all fragments beyond the radial fog range. Only
    // tighten the original tile test when one eye covers the entire frame.
    if (eye) reach.set(eye, range)
    else reach.makeEmpty()
    for (const t of tiles) {
      const dx = Math.max(0, Math.abs(t.x - x) - 160)
      const dz = Math.max(0, Math.abs(t.z - z) - 160)
      t.mesh.visible = dx * dx + dz * dz < range * range
    }
  }
  return { root, update }
}
