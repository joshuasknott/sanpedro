import * as THREE from 'three'
import type { Air } from '../world/region.ts'
import { terrainTiles, type TerrainTile } from './terrain.ts'
import type { Assets, Textures } from '../world/assets.ts'

// Shared world-space material. The OSM hole bearing steers each mower pass.
// Site indices follow scripts/map/golf.py. Only the short cut is striped.
function surface(textures: Textures, time: THREE.Uniform<number>, air?: Air) {
  const mat = new THREE.MeshLambertMaterial({
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  mat.name = 'Guadalmina · césped, arena y cauce'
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
      float stripe(float p) {
        float f = max(0.02, fwidth(p));
        float s = abs(fract(p) - .5) - .25;
        return (smoothstep(-f, f, s) - .5) * (1.0 - smoothstep(.15, .5, f));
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
        glint = light*depth*(reflected*(.9*fresnel + .105*wind.x)+
          mix(vec3(.99,.93,.87),vec3(1.,.65,.37),lowSun)*(.45*pow(sparkle,48.)+4.9*pow(sparkle,625.)));
        vec3 deep = k == 8.0 ? vec3(.037,.105,.104) : vec3(.029,.076,.08);
        vec3 shelf = mix(vec3(.125,.15,.113), deep, smoothstep(0.0,.85,d));
        vec3 dampBed = texture2D(golfSand,p*.225).rgb*vec3(.77,.71,.62);
        albedo=mix(dampBed,shelf*(.50+n+1.09*r)*(1.-.73*fresnel),depth);
        albedo+=.2*vec3(.50,.52,.46)*smoothstep(.38,.58,r+n)*depth;
      } else {
        float fibre = texture2D(golfLawn, p * .245).r;
        float fine = texture2D(golfLawn, p.yx * vec2(.71,-.94)).g;
        float turf = .46 + .97*fibre + .70*fine + .69*mottling;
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

export function createTurf({ textures, fairways }: Assets, air?: Air) {
  const root = new THREE.Group()
  const time = new THREE.Uniform(0)
  const material = surface(textures, time, air)
  // Under 4 MiB of vertex/index buffers for all courses. Decode during
  // scene construction so entering a new fairway never blocks a drive.
  const tiles = terrainTiles(fairways).map((row) => {
    const mesh = new THREE.Mesh(geometry(row), material)
    mesh.receiveShadow = true
    mesh.renderOrder = -2
    mesh.visible = false
    root.add(mesh)
    return { x: row.x + 160, z: row.z + 160, mesh }
  })
  function update(x: number, z: number, seconds: number, range: number) {
    time.value = seconds
    for (const t of tiles) {
      const dx = Math.max(0, Math.abs(t.x - x) - 160)
      const dz = Math.max(0, Math.abs(t.z - z) - 160)
      t.mesh.visible = dx * dx + dz * dz < range * range
    }
  }
  return { root, update }
}
