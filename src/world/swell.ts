import * as THREE from 'three'
import { random, clamp, TAU } from '../math.ts'

/** Tileable sea surface slope field. Wind sets a preferred direction, with
 * both high-frequency capillary ripples and a secondary crossing swell. */
export function rippleField() {
  const rng = random(5280),
    size = 256
  const pixels = new Uint8Array(size * size * 4)
  const h = new Float32Array(size * size)
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin((i * TAU) / size))
  const mask = size - 1
  for (let w = 0; w < 68; w++) {
    const scale = 2.4 * Math.pow(26, rng())
    const angle = (rng() - 0.5) * (w % 4 ? 1.52 : 4.3)
    const u = Math.round(Math.sin(angle) * scale),
      v = Math.round(Math.cos(angle) * scale)
    const a = Math.floor(rng() * size),
      power = (0.51 + rng() * 0.74) / scale
    let k = 0
    for (let j = 0; j < size; j++) {
      const row = j * v + a
      for (let i = 0; i < size; i++) h[k++] += sine[(i * u + row) & mask] * power
    }
  }
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const n = i + size * j
      const dx = h[((i - 1) & mask) + size * j] - h[((i + 1) & mask) + size * j]
      const dz = h[i + ((j - 1) & mask) * size] - h[i + ((j + 1) & mask) * size]
      pixels[n * 4] = clamp(0.5 + dx * 0.91) * 255
      pixels[n * 4 + 1] = clamp(0.5 + dz * 0.71) * 255
      pixels[n * 4 + 2] = clamp(0.5 + h[n] * 0.22) * 255
      pixels[n * 4 + 3] = rng() * 255
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export const seaVS = `
  attribute float edge;
  uniform float clock;
  varying vec3 water;
  varying float shore;
  varying float breaker;
  void main(){
    vec2 p=position.xz;
    vec2 dir=vec2(.61,.793);
    float wind=dot(p,dir);
    float s=sin(wind*.247+clock*1.43+sin(p.x*.063)*.29);
    float cr=sin(dot(p,vec2(-.20,.54))+clock*1.81);
    float crest=sin(edge*.56+clock*1.86+sin(p.x*.215)*.58);
    float wave=(.13*s+.049*cr);
    float shallow=1.-smoothstep(6.,28.,edge);
    float swash=sin(edge*.385+clock*1.31+sin(p.x*.061)*1.06);
    water=position;
    // As each crest collapses, the swash runs several metres up the 4.7% slope.
    float rake=sin(edge*.31+clock*1.18+1.91*sin(p.x*.133)+.48*sin(p.x*.72));
    water.y=.143+wave*(1.-shallow*.70)+shallow*(.059*crest+.043*swash)+.083*rake*(1.-smoothstep(1.,10.,edge));
    breaker=crest;
    shore=edge;
    gl_Position=projectionMatrix*viewMatrix*vec4(water,1.);
  }
`

export const seaFS = `
  uniform vec3 sun;
  uniform vec3 air;
  uniform float evening;
  uniform float night;
  uniform float rain;
  uniform float clock;
  uniform sampler2D ripple;
  uniform sampler2D foamTex;
  uniform sampler2D atlas;
  varying vec3 water;
  varying float shore;
  varying float breaker;
  // Guadalmina sites in coast/guadalmina.ts, ordered west to east.
  // Each row stores (x, streets.shore(x), -tan(angle), last row centre).
  // Stones are spaced 1.1 m apart with a mean 0.35 m seaward offset.
  vec4 groyne(float x){
    if(x < -1278.){
      if(x < -1362.)return x < -1400. ? vec4(-1422.,2115.290,.71391,10.25) : vec4(-1378.,2088.784,.79225,8.05);
      return x < -1324. ? vec4(-1345.,2048.888,.71391,10.25) : vec4(-1303.,2001.403,.62695,6.95);
    }
    if(x < -1202.)return vec4(-1252.,1954.152,.47078,16.85);
    return x < -1100. ? vec4(-1152.,1865.554,.42279,15.75) : vec4(-1047.,1778.368,.35374,17.95);
  }

  void main(){
    vec3 eye=normalize(cameraPosition-water);
    float d=distance(water,cameraPosition);
    vec2 p=water.xz;
    vec2 u=vec2(dot(p,vec2(.81,-.59)),dot(p,vec2(.59,.81)));
    vec2 t=clock*vec2(.006,.031);
    vec3 large=texture2D(ripple,u*.012+t*.56).rgb-.5;
    vec3 wind=texture2D(ripple,u*.041+t*1.14 + large.rg*.015).rgb-.5;
    vec3 fine=texture2D(ripple,vec2(-u.x,u.y)*.127+t*2.1+wind.rg*.034).rgb-.5;
    vec2 grad=large.xy*.31+wind.xy*.38+vec2(-fine.x,fine.y)*.22;
    vec2 n=mat2(.81,-.59,.59,.81)*grad;
    n += vec2(.012,.018)*sin(dot(u,vec2(.192,.418))+clock*1.73);
    // Capillary ripples break up the sky reflection beneath the rain.
    if(rain>.5)n+=.108*(texture2D(ripple,p*.76+t*7.).rg-.5);
    vec3 normal=normalize(vec3(n.x,1.,n.y));
    float facing=clamp(dot(eye,normal),0.,1.);
    float fresnel=.036+.92*pow(1.-facing,4.6);
    vec3 ray=reflect(-eye,normal);
    float angle=atan(ray.x,-ray.z)-atan(sun.x,-sun.z);
    vec3 reflected=texture2D(atlas,vec2(mix(mix(.599,.6372,evening),.468,rain) + angle/6.283185,.5+max(0.,asin(clamp(ray.y,-1.,1.)))/3.14159)).rgb;
    reflected=mix(reflected,reflected*vec3(1.24,.79,.59)+vec3(.14,.055,.02),evening);
    reflected*=mix(vec3(1.),vec3(.64,.78,.9),rain);
    reflected = mix(air,reflected,smoothstep(-.1,.29,ray.y));
    float edge=shore+large.z*2.35+wind.z*1.16;
    float depth=smoothstep(1.,67.,edge+large.b*7.3);
    vec3 blue=mix(vec3(.009,.186,.176),vec3(.006,.069,.125),depth);
    blue*=clamp(.96+large.b*.47+wind.b*.22+water.y*.6,.52,1.5);
    vec3 col=mix(blue*(1.-evening*.40),reflected*vec3(.59,.77,.90),fresnel*.86);
    col=mix(vec3(.196,.219,.178)*(1.-evening*.49),col,.49+.51*smoothstep(-2.,8.,shore));
    float lobe=clamp(dot(normal,normalize(eye+sun)),0.,1.);
    vec3 solar=mix(vec3(1.,.92,.73),vec3(1.,.6,.26),evening);
    col=mix(col,col*vec3(.82,.66,.72)+air*.095,rain);
    col+=(1.-.925*rain)*solar*(.12*pow(lobe,42.)+3.3*pow(lobe,1540.)+.80*pow(lobe,525.));
    float cover=1.;
    if(shore < 30.){
      float grit=texture2D(foamTex,p*.13+wind.rg*.086+t*.08).r;
      float lace=texture2D(foamTex,u*.237-large.rg*.18-t*.12).r;
      // Break on the displaced crests. Low waves spill only at isolated
      // points while higher ones leave longer, ragged strips of whitewater.
      float peak=breaker+large.b*.69+wind.b*.41;
      float spilling=smoothstep(.085,.235,water.y);
      float shell=smoothstep(.57,1.,peak)*(.2+.8*spilling)*(1.-smoothstep(2.,19.,shore));
      // Convert depth into distance from the moving contact line on the
      // 4.7% beach slope. Let narrow fingers overtake the thinning film.
      float line=(water.y-.135)/.047+shore;
      // The minimum wash argument is line - .63 - .22 - 1.64 * 1.193.
      // Above 5.5 m even a fully spilling wave is clear of the fringe.
      bool shallow=shore<7. || line<5.5;
      float tip=0.,wash=0.,fringe=0.;
      if(shallow){
        float fingers=large.b*.89+wind.b*.93+fine.b*.36+(lace-.18)*.57;
        tip=line-.63+fingers+.22*sin(p.x*1.25+clock*1.31);
        wash=1.-smoothstep(.02,1.65+spilling,tip+.64*fingers);
        fringe=1.-smoothstep(.035,.36,abs(tip-.11));
      }
      float flecks=smoothstep(.065,.53,grit*.61+lace*.57+large.b*.41+wind.b*.14);
      // Thin, clear troughs separate the collapsing lip from the next wave.
      float white=clamp(wash*(.055+flecks*.81)+fringe*(.24+lace*1.17)+shell*(.16+1.37*flecks)+
        .24*flecks*(1.-smoothstep(1.,16.,shore)),0.,.94);
      // Breaking crests leave short, torn streaks against the flared
      // sides and around the last stones. Reuse the moving surf samples.
      if(p.x > -1430. && p.x < -1032. && shore > 0. && d < 160.){
        vec4 site=groyne(p.x);
        vec2 delta=p-site.xy;
        // The widest tip plus foam and ripple displacement reaches 3.95 m.
        // No groyne axis extends farther east than .625 times its length.
        if(delta.x > -4. && delta.x < .625*site.w+4. && delta.y > -4. && delta.y < site.w+4.){
          vec2 axis=normalize(vec2(site.z,1.));
          float along=clamp(dot(delta,axis),0.,site.w);
          float radius=1.41+.79*along/site.w;
          float gap=length(delta-axis*along)-radius;
          float contact=1.-smoothstep(-.22,1.04,gap+wind.b*.84+fine.b*.58);
          float surge=smoothstep(-.65,1.,peak*.69+(water.y-.14)*3.4);
          float spindrift=smoothstep(.10,.44,grit*.66+lace*.54+fine.b*.24);
          white+=(.94-white)*contact*spindrift*(.13+.51*surge)
            *smoothstep(0.,3.,shore)*(1.-smoothstep(75.,160.,d));
        }
      }
      if(shallow){
        float lip=smoothstep(-.26,.23,tip)*smoothstep(-.1,.53,line);
        // At ankle depth the lit seabed and the walker's shoes still show
        // through the wave. Refract the view angle into water (n ~ 1.33)
        // before attenuating the transmitted light. Keep foam opaque.
        float thickness=max(line,0.)*.047*inversesqrt(.44+.56*facing*facing);
        float through=(1.-fresnel)*.83*exp2(-5.5*thickness);
        float veil=1.-through*(1.-white)*(1.-smoothstep(3.,7.,shore));
        cover=mix(lip*veil,1.,smoothstep(62.,148.,d));
      }
      col=mix(col,mix(vec3(.88,.965,.986),vec3(.87,.775,.698),evening),white);
    }
    if(night>.5){
      col*=vec3(.035,.068,.118);
      col+=(1.-.92*rain)*vec3(.51,.66,.97)*(.18*pow(lobe,132.)+2.01*pow(lobe,1796.));
    }
    col=mix(col,air,smoothstep(390.-rain*310.,7100.-rain*4510.,d)*.94);
    gl_FragColor=vec4(col,cover);
    #include <colorspace_fragment>
  }
`
