// The dry face of the sand bar straddles the ground and the thin gravel
// overlay. Use the same world-space grains on both. At the last bend match
// the beach shader, including its broader grain and rotated shell flecks.
export function strand(sand: string, noise: string) {
  return `
    float shell = texture2D(${sand},mat2(.81,-.59,.59,.81)*p*.43).r;
    vec3 beach = texture2D(${sand},p*.095).rgb * vec3(1.68,1.65,1.4)*1.02*(.85+.39*shell+.53*${noise});
    vec3 shingle = texture2D(${sand},p*.42).rgb*vec3(1.36,1.26,1.19);
    vec3 strand = mix(shingle,beach,.16+.84*smoothstep(2160.,2176.,p.y));
  `
}

// West and east outer limits fitted to the GRAVEL faces in fairways.bin.
// Offset the transition onto land before breaking it up at three scales.
// The broad fan on the eastern side is bare sand in the PNOA orthophoto.
export const mouthDrift = `
  if(k==0. && p.x > -1576. && p.x < -1480. && p.y > 2080. && p.y < 2187.) {
    vec2 rim = vec2(-1561.,-1526.7)
      +vec2(3.5,8.1)*clamp((p.y-2080.)/12.,0.,1.)
      +vec2(-.7,-.2)*clamp((p.y-2092.)/12.,0.,1.)
      +vec2(3.,5.2)*clamp((p.y-2104.)/10.,0.,1.)
      +vec2(6.8,2.5)*clamp((p.y-2114.)/8.,0.,1.)
      +vec2(10.9,-3.7)*clamp((p.y-2122.)/22.,0.,1.)
      +vec2(7.5,.6)*clamp((p.y-2144.)/20.,0.,1.)
      +vec2(2.5,-1.)*clamp((p.y-2164.)/16.,0.,1.);
    rim.y += 13.*smoothstep(2128.,2152.,p.y);
    float inland = max(rim.x-p.x,p.x-rim.y);
    float clump = texture2D(tSoil,p*.175).r;
    float tuft = texture2D(tLawn,p*.79).r;
    float drift = clamp(2.8+17.*(noiseA-.16)+35.*(clump-.16)+7.*(tuft-.32),1.5,6.5);
    float veil = (1.-smoothstep(drift,drift+2.6,inland))*smoothstep(2080.,2096.,p.y)
      *(1.-smoothstep(2176.,2187.,p.y));
    ${strand('tBeach', 'noiseA')}
    surf=mix(surf,strand,veil);
  }
`
