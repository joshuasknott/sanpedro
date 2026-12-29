import type { Segment } from './town.ts'

// The numbered ways continue into the beach district. Restrict this treatment
// to the Baja network, excluding the 9A sand access and the Alta numbers.
export function pavingStyle({ road, x, z }: Segment) {
  if (x > -390 || x < -1750 || z < 640 || z > 1980) return 0
  switch (road.name) {
    case 'Calle 16':
      return 4 // apricot with fired clay edging
    case 'Calle 6A':
      return 3 // grey
    case 'Calle 3':
      return 2 // muted salmon
    case 'Calle 9A':
      return 0
    default:
      return /^Calle (?:[4-9]|1[0-7])[A-E]?$/.test(road.name) ? 1 : 0 // ochre
  }
}

const origins = new WeakMap<Segment, number>()

// Carry the laying pattern through survey nodes and streamed tile boundaries.
// Fold the entire segment together by a multiple of every joint spacing, so
// no triangle ever interpolates between opposite ends of the short UV range.
export function pavingOrigin(s: Segment) {
  const cached = origins.get(s)
  if (cached !== undefined) return cached
  const p = s.road.p
  let distance = 0
  for (let i = 0; i + 2 < p.length; i += 2) {
    if (p[i] === s.x && p[i + 1] === s.z) break
    distance += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1])
  }
  const origin = distance - 480 * Math.round((distance + s.length / 2) / 480)
  origins.set(s, origin)
  return origin
}

// A signed profile leaves a thin lit shoulder opposite a shaded bevel.
// Filter each axis separately so lengthwise joints survive grazing angles.
export const pavingShader = `
  float paverRelief(vec2 uv, vec2 pitch, vec2 footprint, float width) {
    vec2 radius = width + .5 * footprint;
    vec2 d = (fract(uv + .5) - .5) * pitch / radius;
    vec2 bevel = max(1. - .5 * abs(d), 0.);
    vec2 bed = max(1. - abs(d), 0.);
    vec2 relief = (.51 * d * bevel * bevel - .12 * bevel - .5 * bed) * (width / radius);
    // Retire each joint at its own pixel footprint, preserving the
    // lengthwise grooves when the transverse joints merge in the distance.
    relief *= 1. - smoothstep(vec2(.35), vec2(1.), footprint / pitch);
    return (1. + relief.x) * (1. + relief.y);
  }
  // These three Azahar fan palms (trees/planting.ts) sit too near the
  // kerb for the full grate. Cut a flush, road-aligned soil square in the
  // finish with a narrow stone surround and contact under the trunk.
  vec3 palmOpening(vec3 tile, vec2 p, vec2 footprint, float grit) {
    vec2 trunk=p.y<977.45 ? vec2(-1417.651,972.539) :
               p.y<986.71 ? vec2(-1410.574,982.353) : vec2(-1404.286,991.072);
    vec2 q=abs(mat2(.59326,-.80501,.80501,.59326)*(p-trunk));
    float r=max(q.x,q.y);
    float aa=clamp(.5*max(footprint.x,footprint.y),.004,.19);
    vec3 soil=vec3(.53,.315,.17)*grit*(.36+.64*smoothstep(.16,.34,r));
    vec3 rim=vec3(.25,.214,.17)*(.56+2.6*grit);
    vec3 well=mix(soil,rim,smoothstep(.38-aa,.38+aa,r));
    float contact=1.-.32*(1.-smoothstep(.44,.58,r+grit*.095));
    return mix(well,tile*contact,smoothstep(.45-aa,.45+aa,r));
  }
  float paverGrain(vec2 cell) {
    vec2 h = fract(cell * vec2(.1031,.11369));
    h += dot(h, h.yx + 19.19);
    return fract((h.x + h.y) * h.x);
  }
`
