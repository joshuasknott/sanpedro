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

// A narrow recessed joint with a worn shoulder. Widen only by the pixel
// footprint and conserve contrast as it recedes into the distance.
export const pavingShader = `
  float paverJoint(vec2 uv, vec2 pitch, vec2 footprint) {
    vec2 gap = abs(fract(uv + .5) - .5) * pitch;
    vec2 radius = vec2(.006) + .5 * footprint;
    vec2 line = (1. - smoothstep(vec2(0.), radius, gap)) * (.006 / radius);
    return max(line.x, line.y);
  }
  float paverGrain(vec2 cell) {
    vec2 h = fract(cell * vec2(.1031,.11369));
    h += dot(h, h.yx + 19.19);
    return fract((h.x + h.y) * h.x);
  }
`
