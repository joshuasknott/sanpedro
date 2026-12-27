import { riverProbes } from './survey.ts'

// The lagoon is too long for a single cubemap. Relate the reflected
// ray to a wall of the local river corridor before projecting to each
// neighbouring panorama. Each band covers the first 60° above water.
// Sampling a chosen mip avoids both the longitude seam and derivative
// spikes at the boundary between two stations.
const centres = riverProbes.map(
  ({ x, z, slope, radius }) => 'vec4(' + [x, z, slope, radius].map((n) => n.toFixed(2)).join(',') + ')',
)

export const riverLight = `
  uniform sampler2D banksMap;
  uniform float riverRain, bankGain;
  const vec4 stations[${centres.length}] = vec4[](${centres.join(',')});
  vec3 bankLight(vec2 p, vec3 ray, int row, float mip) {
    vec4 site=stations[row];
    vec2 normal=normalize(vec2(1.,-site.z));
    vec2 offset=p-site.xy;
    float across=dot(normal,ray.xz);
    float span=site.w - dot(normal,offset)*sign(across);
    float t=clamp(span/max(.001,abs(across)),2.,80.);
    vec2 hit=offset+ray.xz*t;
    float u=.5 + atan(hit.x,hit.y)*.159154943;
    float v=atan(max(.01,ray.y*t-.37),max(.1,length(hit)))*.954929659;
    float y=(float(row)+1.-clamp(v,.025,.975))*(.5/${centres.length}.);
    return textureLod(banksMap,vec2(u,1.-y-.5*night),mip).rgb;
  }
  vec3 reflectedBanks(vec2 p,vec3 ray,float distanceToEye) {
    float along=clamp((p.y-${riverProbes[0].z}.)/${riverProbes[1].z - riverProbes[0].z}.,0.,${centres.length - 1}.);
    int first=min(${centres.length - 2},int(along));
    float mip=clamp(.44+.022*distanceToEye+.46*riverRain,.45,2.25);
    vec3 a=bankLight(p,ray,first,mip);
    vec3 b=bankLight(p,ray,first+1,mip);
    vec3 c=mix(a,b,smoothstep(.14,.86,along-float(first)));
    c=mix(c,vec3(dot(c,vec3(.24,.68,.08)))*vec3(.61,.71,.79),riverRain*.83);
    return c*mix(vec3(.83,.94,.96),vec3(.84,.59,.43),lowSun*(1.-night));
  }
`
