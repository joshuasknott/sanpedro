import * as THREE from 'three'
import { random, clamp, TAU } from '../math.ts'

/** RG stores the signed slopes shared with the river, B the wave height.
 * A stores twice the squared slope, so the same mip lookup also gives
 * the energy of the ripples too small to resolve in the current pixel. */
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
      const sx = pixels[n * 4] - 127.5
      const sz = pixels[n * 4 + 1] - 127.5
      pixels[n * 4 + 3] = Math.round((sx * sx + sz * sz) / 127.5)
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
  varying vec2 swellSlope;
  varying vec2 breaker;
  void main(){
    vec2 p=position.xz;
    vec2 dir=vec2(.61,.793);
    float wind=dot(p,dir);
    float swell=wind*.247+clock*1.43+sin(p.x*.063)*.29;
    float crossSea=dot(p,vec2(-.20,.54))+clock*1.81;
    float curl=edge*.56+clock*1.86+sin(p.x*.215)*.58;
    float wave=.13*sin(swell)+.049*sin(crossSea);
    float shallow=1.-smoothstep(6.,28.,edge);
    float swash=edge*.385+clock*1.31+sin(p.x*.061)*1.06;
    water=position;
    // As each crest collapses, the swash runs several metres up the 4.7% slope.
    float rake=edge*.31+clock*1.18+1.91*sin(p.x*.133)+.48*sin(p.x*.72);
    float runup=1.-smoothstep(1.,10.,edge);
    breaker=vec2(sin(curl),cos(curl));
    water.y=.143+wave*(1.-shallow*.70)+shallow*(.059*breaker.x+.043*sin(swash))+.083*sin(rake)*runup;

    // Tilt the reflection with the waves that actually lift a stone.
    // Fade each derivative before the widening rows undersample its phase.
    swellSlope=-dir*(.13*.247*cos(swell))*(1.-smoothstep(35.,98.,edge))
      -vec2(-.20,.54)*(.049*cos(crossSea))*(1.-smoothstep(15.,41.,edge));
    swellSlope*=1.-shallow*.70;
    swellSlope-=vec2(.59,1.)*(shallow*(.059*.56*breaker.y+.043*.385*cos(swash))+.083*.31*cos(rake)*runup);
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
  varying vec2 swellSlope;
  varying vec2 breaker;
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

  vec4 swellBand(vec2 uv){
    return texture2D(ripple,uv)-vec4(.5,.5,.5,0.);
  }
  float unresolved(vec4 band){
    return .5*band.a-dot(band.xy,band.xy);
  }

  void main(){
    float d=distance(water,cameraPosition);
    vec3 eye=(cameraPosition-water)/max(d,.0001);
    vec2 p=water.xz;
    // Long rolls travel fastest. Cross seas and small wind ripples ride
    // on them, each in its own frame. Rotate the slopes back into world XZ.
    const mat2 rolls=mat2(.872,.49,-.49,.872);
    const mat2 breeze=mat2(.603,.798,-.798,.603);
    const mat2 chop=mat2(.984,-.178,.178,.984);
    vec4 large=swellBand(rolls*p*.0137+clock*vec2(-.001,.023));
    vec4 wind=swellBand(breeze*p*.0587+clock*vec2(.003,.053)+large.xy*.021);
    vec4 fine=swellBand(chop*p*.259+clock*vec2(-.006,.096)+wind.xy*.032+large.yx*.044);
    float exposure=clamp(1.+.81*large.b+.36*wind.b,.56,1.46);
    vec3 weight=vec3(.255,.35,.31*exposure);
    vec2 n=swellSlope+weight.x*(large.xy*rolls)+weight.y*(wind.xy*breeze)+weight.z*(fine.xy*chop);
    // Capillary ripples break up the sky reflection beneath the rain.
    if(rain>.5)n+=.108*(texture2D(ripple,p*.76+clock*vec2(.042,.217)).rg-.5);
    vec3 normal=normalize(vec3(n.x,1.,n.y));
    float facing=clamp(dot(eye,normal),0.,1.);
    vec3 ray=reflect(-eye,normal);
    // At grazing angles a tilted facet can see another wave instead of sky.
    float fresnel=(.0204+.9796*pow(1.-facing,5.))*mix(.31,.96,smoothstep(-.125,.055,ray.y));
    float angle=atan(ray.x,-ray.z)-atan(sun.x,-sun.z);
    vec2 st=vec2(mix(mix(.599,.6372,evening),.468,rain)+angle/6.283185,.5+asin(clamp(ray.y,0.,1.))/3.14159);
    vec2 dx=dFdx(st),dy=dFdy(st);
    dx.x-=round(dx.x);
    dy.x-=round(dy.x);
    vec3 sky=textureGrad(atlas,st,dx,dy).rgb;
    // The same 4.7% bed drives the colour of the shelf and the transparent
    // film at the walker's feet. Sand light dies out before the green water.
    float depth=max(0.,water.y-.135+.047*shore);
    float shelf=exp2(-.89*max(0.,depth+.43*large.b+.16*wind.b));
    vec3 body=mix(vec3(.006,.048,.092),vec3(.019,.152,.154),shelf);
    body=mix(body,vec3(.153,.161,.126),.74*exp2(-6.*depth));
    body*=1.+.39*large.b+.19*wind.b+.52*(water.y-.143);
    vec3 solar=mix(vec3(1.,.93,.8),vec3(1.,.61,.285),evening);
    vec3 bubbles=mix(vec3(.82,.89,.92),vec3(.84,.715,.57),evening);
    if(night>.5){
      // The night atlas still contains daylight clouds. Match the sky's
      // blue overhead and amber light scattered above the landward horizon.
      float cloud=smoothstep(.09,.85,dot(sky,vec3(.289,.589,.122)));
      vec3 glow=air+vec3(.112,.033,.005)*smoothstep(-.6,.5,-ray.z)*(1.-.68*rain);
      sky=mix(vec3(.018,.039,.092),vec3(.0026,.0065,.022),smoothstep(.03,.65,ray.y))
        +cloud*vec3(.009,.011,.020);
      sky=mix(glow,sky,smoothstep(-.028,.26,ray.y));
      solar=vec3(.13,.185,.28);
      body*=vec3(.035,.051,.093);
      bubbles=vec3(.036,.058,.103);
    }else{
      sky=mix(sky*vec3(.95,1.04,1.08),sky*vec3(1.27,.76,.56)+vec3(.17,.056,.019),evening);
      sky=mix(air,sky,smoothstep(-.055,.18,ray.y));
      body*=mix(vec3(1.),vec3(.83,.62,.6),evening);
    }
    vec3 col=mix(body,sky*vec3(.77,.86,.92),fresnel);
    col=mix(col,col*vec3(.72,.7,.79)+air*.063,rain);

    // Convolve the sun disc and aureole with the missing slope variance.
    // Widen and dim both together so distant glints do not pulse or vanish
    // as a moving camera compresses the ripples into coarser mip levels.
    float variance=.5*max(0.,dot(weight*weight,vec3(unresolved(large),unresolved(wind),unresolved(fine))));
    float tilt=1.-clamp(dot(normal,normalize(eye+sun)),0.,1.);
    vec2 width=vec2(.00032,.0027);
    vec2 inv=1./(width+variance);
    vec2 glint=width*inv*exp2(-1.442695*tilt*inv);
    col+=(1.-.963*rain)*solar*(dot(glint,vec2(6.5,.63))+.078*exp2(-78.*tilt));
    float cover=1.;
    if(shore < 30.){
      // Foam surges landward as the crest passes, then ebbs more slowly.
      // Carry the two scales along the same orbit with a little shear.
      vec2 drift=p+vec2(.48,.88)*(.115*clock-.235*breaker.y);
      float grit=texture2D(foamTex,drift*.154+wind.rg*.09+large.rg*.082).r;
      float lace=texture2D(foamTex,breeze*drift*.428-large.rg*.15+fine.rg*.048+clock*vec2(.01,-.008)).r;
      // The negative cosine picks out the water behind a breaking crest.
      // Leave torn patches suspended there after the bright lip collapses.
      float peak=breaker.x+large.b*.83+wind.b*.54;
      float spilling=smoothstep(.095,.26,water.y+.093*large.b);
      float shell=smoothstep(.54,1.11,peak)*(.1+.9*spilling)*(1.-smoothstep(3.,19.,shore));
      float wake=smoothstep(.32,1.,.52*breaker.x-.85*breaker.y+large.b+.34*wind.b);
      // Convert depth into distance from the moving contact line on the
      // 4.7% beach slope. Let narrow fingers overtake the thinning film.
      float line=(water.y-.135)/.047+shore;
      // The minimum wash argument is line - .63 - .22 - 1.64 * 1.193.
      // Above 5.5 m even a fully spilling wave is clear of the fringe.
      bool shallow=shore<7. || line<5.5;
      float tip=0.,wash=0.,fringe=0.;
      if(shallow){
        float fingers=large.b*.89+wind.b*.93+fine.b*.36+(lace-.18)*.57;
        tip=line-.63+fingers+.22*breaker.y;
        wash=1.-smoothstep(.02,1.65+spilling,tip+.64*fingers);
        fringe=1.-smoothstep(.035,.36,abs(tip-.11));
      }
      float flecks=smoothstep(.086,.488,grit*.73+lace*.52+large.b*.31+wind.b*.18);
      // Thin, clear troughs separate the collapsing lip from the next wave.
      float white=clamp(wash*(.032+flecks*.72)+fringe*(.13+lace*1.32)+shell*(.14+1.48*flecks)+
        (.054+.49*wake)*flecks*(1.-smoothstep(2.,17.,shore)),0.,.94);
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
        float thickness=depth*inversesqrt(.44+.56*facing*facing);
        float through=(1.-fresnel)*.83*exp2(-5.5*thickness);
        float veil=1.-through*(1.-white)*(1.-smoothstep(3.,7.,shore));
        cover=mix(lip*veil,1.,smoothstep(62.,148.,d));
      }
      col=mix(col,bubbles*(.81+.21*spilling+.24*lace-.25*rain),white);
    }
    col=mix(col,air,smoothstep(390.-rain*310.,7100.-rain*4510.,d)*.94);
    gl_FragColor=vec4(col,cover);
    #include <colorspace_fragment>
  }
`
