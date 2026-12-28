import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat } from 'three'
import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { fields } from './field-data.ts'

// One shared RG atlas holds the seven clearings, two detailed lawn
// windows and a broader planting survey from Calle 16 to the coast.
const width = 512
const height = 1024
const openRows = 352
const data = unzlibSync(Uint8Array.from(atob(fields), (c) => c.charCodeAt(0)))

export function fieldMap() {
  const t = new DataTexture(data, width, height, RGFormat)
  t.name = 'Claros · cobertura y suelo'
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

// Return the same soil class the ground uses, only in the interior. Zero
// means leave existing planting alone. The palest class marks a foot trace.
export function exposureAt(x: number, z: number) {
  const south = z >= 1396
  const u = x + (south ? 1382 : 1490)
  const v = z - (south ? 1396 : 872)
  if (v < 0 || v >= (south ? 250 : openRows) || u < (south ? 416 : 0) || u >= (south ? width : 416)) return 0
  const i = (Math.floor(v) * width + Math.floor(u)) * 2
  return data[i] < 170 ? 0 : data[i + 1]
}

// Same one-metre maintenance mask used by the shader. Do not let these
// rows participate in either the exposure lookup or tall-herb index.
export function irrigated(x: number, z: number) {
  const u = Math.floor(x) + 1576
  const v = Math.floor(z) - 772
  if (u < 0 || u >= 320 || v < 0 || v >= 160) return false
  return data[((v + openRows) * width + u) * 2] === 255
}

// The first two windows are at one metre resolution. A third window
// keeps the entire district in the same sampler at three metres per cell.
// Drop coarse weeds on the maintained fringe before it fully turns green.
export function mown(x: number, z: number) {
  if (x < -1812 || x >= -276 || z < 678 || z >= 2214) return false
  if (x >= -1576 && x < -1256 && z >= 772 && z < 932) return irrigated(x, z)
  const fine = x >= -1512 && x < -1320 && z >= 932 && z < 1092
  const u = fine ? Math.floor(x) + 1832 : Math.floor((x + 1812) / 3)
  const v = fine ? Math.floor(z) - 580 : 512 + Math.floor((z - 678) / 3)
  return data[(v * width + u) * 2] >= 68
}

// Only a small part of either atlas rectangle actually contains open land.
// Index those cells once to keep the sparse, taller layer out of villa yards.
export const FIELD_STEP = 8
const occupied = new Set<number>()
for (let i = 0; i < openRows * width * 2; i += 2) {
  if (data[i] < 170) continue
  const u = (i / 2) % width,
    v = Math.floor(i / 2 / width)
  const x = u - (u >= 416 ? 1382 : 1490),
    z = v + (u >= 416 ? 1396 : 872)
  occupied.add(Math.floor(x / FIELD_STEP) * 65536 + Math.floor(z / FIELD_STEP))
}

export function fieldCell(i: number, j: number) {
  return occupied.has(i * 65536 + j)
}

// Only isolated areas of mixed earth and scrub are eligible. In particular
// retain all road, footpath, shore and kerb materials inside parcel lines.
// Gradients are taken from the continuous world coordinates before branching.
export const fieldShader = `
        bool beachLot = p.x >= -966. && p.x < -870. && p.y >= 1396. && p.y < 1646.;
        if (beachLot || (p.x >= -1490. && p.x < -1074. && p.y >= 872. && p.y < 1224.)) {
          vec2 metre = orthoBounds.zw * vec2(1.,-1.);
          vec2 texel = 1. / vec2(512.,1024.);
          vec2 cell = p + (beachLot ? vec2(1382.,-1396.) : vec2(1490.,-872.));
          vec2 ground = textureGrad(tField,cell*texel,townDx*metre*texel,townDy*metre*texel).rg;
          if (ground.r > .018) {
            vec2 dx = townDx * metre, dy = townDy * metre;
            vec3 grit = textureGrad(tSoil,p*.64,dx*.64,dy*.64).rgb;
            float fibre = textureGrad(tLawn,p*.83,dx*.83,dy*.83).g;
            float broken = clamp(3.1*(grit.r-.155) + 1.16*(fibre-.31) + 1.9*(noiseA-.16),-.48,.48);
            float exposed = ground.g + broken*.37;
            float path = smoothstep(.74,.92,ground.g);
            // The shaded strip is still green in the north. Close to the
            // sea, dry branches and salt-weathered marl give a cooler grey.
            float north = beachLot ? 1. - smoothstep(1498.,1605.,p.y) : 0.;
            float turf = (1. - smoothstep(.08,.36,exposed))*(.49+.46*north);
            vec3 raw = mix(soil,grit*vec3(1.31,1.15,1.07),.46);
            float luma = dot(raw,vec3(.24,.61,.15));
            vec3 earth = mix(raw,vec3(luma),.63);
            vec3 mottle = mix(earth*vec3(1.05,.89,.82),grass*vec3(.85,.69,.51),turf);
            float variations = smoothstep(.17,.63,exposed);
            vec3 dust = earth*vec3(1.77,1.62,1.41);
            vec3 straw = mix(mottle,dust,.53*variations);
            straw *= .73+.81*broken+.95*noiseA;
            surf = mix(surf,mix(straw,dust,path),smoothstep(.04,.97,ground.r+.24*broken));
          }
        }
        // Sample only the base level here. Even the coarser cells are
        // three metres across and filtering across parcels blurs paths.
        if (k == 0. && p.x >= -1812. && p.x < -276. && p.y >= 678. && p.y < 2214.) {
          bool oldGarden = p.x >= -1576. && p.x < -1256. && p.y >= 772. && p.y < 932.;
          bool detail = p.x >= -1512. && p.x < -1320. && p.y >= 932. && p.y < 1092.;
          vec2 px = oldGarden ? clamp(p + vec2(1576.,-420.),vec2(.5,352.5),vec2(319.5,511.5)) :
            detail ? clamp(p + vec2(1832.,-580.),vec2(320.5,352.5),vec2(511.5)) :
            clamp((p + vec2(1812.,858.))/3.,vec2(.5,512.5),vec2(511.5,1023.5));
          vec2 garden = textureLod(tField,px / vec2(512.,1024.),0.).rg;
          if (garden.r > .24) {
            vec2 metre = orthoBounds.zw * vec2(1.,-1.);
            vec2 dx = townDx * metre, dy = townDy * metre;
            // Fine cut blades over the longer tufts. The warm, sparse patches
            // expose a little soil, especially inside the Adelfas courtyard.
            mat2 cut = mat2(.91,.41,-.41,.91);
            float tips = textureGrad(tLawn,cut*p*.93,cut*dx*.93,cut*dy*.93).g;
            float lush = clamp(garden.g/garden.r + 1.45*(noiseA-.16) + .28*(vigor-.57),0.,1.);
            vec3 lawn = mix(vec3(.155,.191,.056),vec3(.072,.158,.041),lush);
            lawn *= clamp(1. + 1.45*(tips-.238) + 1.38*(grass.g-.193),.62,1.42);
            // Short, alternating passes in the direction of the local
            // plots. Vary their visibility with turf health and viewing
            // distance. The side-lit tips catch a little more light.
            vec2 axis = detail ? vec2(.818,-.575) : vec2(.59,-.807);
            float cutLine = dot(p,axis)*.38 + .33*(noiseA-.16);
            float lay = smoothstep(.175,.325,abs(fract(cutLine)-.5))-.5;
            float nearCut = 1.-smoothstep(.16,.86,max(length(dx),length(dy)));
            lawn *= (1.+lay*(.037+.056*lush)*nearCut) * (.913+.166*shade+.245*soil.r);
            float wear = (1.-lush)*smoothstep(.102,.245,soil.r)*.32;
            surf = mix(surf,mix(lawn,soil,wear),oldGarden ? smoothstep(.42,.91,garden.r) : smoothstep(.24,.83,garden.r+.31*(noiseA-.16)));
          }
        }
`
