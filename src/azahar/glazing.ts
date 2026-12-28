import * as THREE from 'three'
import { cos, level, sin } from './site.ts'
import { coat, type Lighting } from './reflections.ts'
import { rimShader } from './waterline.ts'

// The reveal, fine linen, decorative panels and diffused back wall sit
// at different optical depths. This is an invented shallow display behind
// each bay, independent of any real floor plan.
export function glazing(lighting: Lighting) {
  const glass = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  return coat(
    glass,
    lighting,
    'cristal y lino',
    `
    float panel(vec2 p, vec2 halfSize, float radius) {
      vec2 q=abs(p)-halfSize+radius;
      float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
      float aa=clamp(fwidth(sd),.002,.03);
      return 1.-smoothstep(-aa,aa,sd);
    }
  `,
    `
    vec3 ray=normalize(azRay);
    float cosine=clamp(abs(dot(ray,azNormal)),0.,1.);
    vec2 axis=azNormal.zx*vec2(1.,-1.);
    vec2 slope=vec2(dot(ray.xz,axis),ray.y)/max(.18,cosine);
    float tag=floor(azUV.x*.5);
    float kind=mod(tag,4.);
    float seed=floor(tag*.25);
    float flip=mod(seed,2.);
    float seed2=fract(seed*.618);
    vec2 pane=azUV-vec2(tag*2.,0.);
    float edge = min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
    float ambient = smoothstep(.03,.45,dusk);
    bool high = azPoint.y>3.54;
    bool clerestory=high && abs(azNormal.x)>.72 && abs(azNormal.x)<.81 && azPoint.z<0.;
    bool entrance = kind>2.5 || clerestory;
    bool frosted = kind>1.5 && !entrance;
    bool garden = azPoint.z>6. && azNormal.z>-.3;
    vec3 street=surroundings(reflect(ray,azNormal),garden);
    vec2 linen=pane+slope*vec2(.039,.064);
    float draw = high && seed==1. ? .45 : seed==6.? .32 : (kind<.5?.047:.115)+seed2*.118;
    float drape = entrance ? .002 : (frosted ? .82 : draw);
    float opening=min(linen.x,(1.-linen.x)*(.77+.54*seed2)+.02+(flip-.5)*.09);
    float voile=1.-smoothstep(drape-.008,drape+.008,opening);
    float wave=linen.x*(121.+seed2*63.)+sin(linen.x*32.+seed)*.81+linen.y*.44;
    float pleat=1.+(.187*cos(wave)+.061*sin(wave*2.+.3)+.068*cos(.57*wave))
                  *(1.-smoothstep(.5,4.,fwidth(wave)));
    vec2 back=pane+slope*vec2(.36,.53);
    vec2 nearPane=pane+slope*vec2(.15,.23);
    if(flip>.5) {back.x=1.-back.x; nearPane.x=1.-nearPane.x;}
    float floorLevel=1.-smoothstep(.12,.26,back.y);
    float lighting = .33+.59*fract(.13+seed*.67);
    // Vary the intensity between bays. The porch has one light well
    // behind the transom and door, independent of the side curtains.
    float lit=entrance?1.04:frosted?.095+seed2*.09:lighting;
    if(!entrance && !frosted) {
      if(high) lit*=.22+.84*smoothstep(.17,.52,seed2);
      if(seed==4.||seed==1.) lit*=.31;
      if(azPoint.z<.1 && abs(azNormal.z)>.94 && !high) lit=.83;
    }
    float src=entrance?.52:.23+.54*seed2;
    vec2 r=(back-vec2(src,.86))*vec2(1.,.83);
    float pool=.051/(.032+dot(r,r));
    float slots=.88+.12*cos(256.*back.x)*(1.-smoothstep(.5,3.,fwidth(back.x)*256.));
    vec3 timber = vec3(.237,.147,.088)*slots;
    vec3 decor = mix(vec3(.57,.547,.49),vec3(.27,.207,.147),floorLevel);
    float shade=panel(back-.5,vec2(.498),.002);
    float lamp=0.;
    if(entrance) {
      float rib = smoothstep(.24,.27,abs(back.x-.5));
      decor=mix(decor,timber*1.21,rib*.74);
      float well=panel(back-vec2(.5,.586),vec2(.175,.323),.003);
      decor=mix(decor,vec3(.68,.62,.52)*(.79+.23*back.y),well);
      if (clerestory) {
        // Three staggered perforated lanterns hang behind the transom.
        // The pendants and their wall wash move at different depths.
        decor=mix(vec3(.47,.436,.37),vec3(.95,.87,.715),.52+.28*pool);
        vec2 q=pane+slope*vec2(.141,.226)-vec2(.51,.42);
        float bay=clamp(floor(q.x/.095+.5),-1.,1.);
        q-=vec2(bay*.095,bay*(.04+.155*bay));
        float cable=panel(q-vec2(0.,.56),vec2(.002,.456),0.);
        float body=panel(q,vec2(.038,.144),.036);
        float core=clamp(1.-abs(q.x)*26.,.0,1.);
        vec2 pitch=q*vec2(77.,25.);
        vec2 grain=fract(pitch+vec2(.45*floor(pitch.y),0.))-.5;
        float mesh=1.-smoothstep(.19,.33,length(grain));
        float weave=mix(mesh,.21,smoothstep(.2,.78,fwidth(pitch.x)));
        decor=mix(decor,vec3(.24,.142,.066)*(.4+core),max(body,cable));
        lamp=body*(.18+core*.42+weave*1.55)+.063/(1.+dot(q,q)*38.);
      } else {
        // Low stone console and a backlit timber surround. These are
        // shallow display layers seen through the glass, not a floor plan.
        float passage=panel(back-vec2(.55,.50),vec2(.237,.353),.003);
        float surround=panel(back-vec2(.55,.5),vec2(.265,.372),.002);
        decor=mix(decor,timber,surround);
        vec2 light=back-vec2(.37,.789);
        float shine=.091/(.044+dot(light,light)*3.);
        decor=mix(decor,vec3(.79,.73,.62)*(.71+.27*back.y+shine),passage);
        decor=mix(decor,vec3(.64,.582,.504)*(.71+.40*cos(8.*back.x)),floorLevel*.86);
        vec2 console=nearPane-vec2(.764,.253);
        float brass=panel(console,vec2(.142,.009),.003);
        brass=max(brass,panel(vec2(abs(console.x)-.116,console.y+.091),vec2(.005,.092),.004));
        decor=mix(decor,vec3(.32,.201,.088),brass);
        vec2 bowl=console-vec2(.024,.062);
        float clay=length(bowl*vec2(1.,1.05));
        float glaze=1.-smoothstep(.05,.055,clay);
        decor=mix(decor,vec3(.355,.316,.246)*(1.11-7.2*bowl.x),glaze);
        lamp=.75*panel(back-vec2(.51,.831),vec2(.185,.005),.003);
        lamp+=.156*exp(-abs(nearPane.x-.373)*25.)*(1.-smoothstep(.055,.28,nearPane.y));
      }
    } else if (seed<2.5) {
      // Deep limewash reveals and a recessed sideboard with paired niches.
      float plinth=panel(back-vec2(.49,.286),vec2(.373,.091),.006);
      vec2 recess=vec2(.3+step(.5,back.x)*.39,.57);
      float niche=panel(back-recess,vec2(.15,.156),.039);
      decor*=1.-.35*niche;
      decor=mix(decor,timber,plinth);
      lamp=niche*.28*smoothstep(.48,.734,back.y);
    } else if (seed<5.5) {
      // Linen, a thin framed diptych and a shaded occasional lamp.
      vec2 q=back-vec2(.336+step(.45,back.x)*.223,.605);
      float frame=panel(q,vec2(.102,.151),.003);
      float art=panel(q,vec2(.095,.142),0.);
      vec3 ink=mix(vec3(.135,.192,.17),vec3(.48,.335,.213),seed2);
      float mark=smoothstep(.015,.022,q.y+.056*sin(q.x*16.+seed));
      decor=mix(decor,vec3(.22,.151,.097),frame);
      decor=mix(decor,mix(ink,vec3(.599,.51,.382),mark),art);
      vec2 stand=nearPane-vec2(.783,.537);
      lamp=panel(stand,vec2(.063-stand.y*.23,.057),.009);
      decor*=1.-.69*panel(stand+vec2(0.,.206),vec2(.003,.15),.002);
    } else {
      float divider=panel(back-vec2(.19,.535),vec2(.151,.371),.002);
      decor=mix(decor,timber,divider);
      float bands=panel(back-vec2(.63,.488),vec2(.221,.248),.005);
      float shelves=1.-smoothstep(.015,.05,abs(fract((back.y+.11)*6.)-.5));
      decor*=1.-(.24+.28*shelves)*bands;
      lamp=bands*.13*smoothstep(.36,.58,back.y);
    }
    vec3 inner=mix(vec3(.25,.216,.18)*(.74-.35*floorLevel),decor,shade);
    if(!entrance && !frosted && seed!=5. && seed!=2.) {
      vec2 edgeOfSeat=nearPane-vec2(.32+seed2*.21,.148);
      float cushion=panel(edgeOfSeat,vec2(.306,.083+seed2*.03),.033);
      float crease=smoothstep(.006,.012,abs(edgeOfSeat.x));
      inner=mix(inner,vec3(.398,.385,.357)*(.64+nearPane.y+.145*crease),cushion);
    }
    vec3 lightColour = mix(vec3(1.74,.93,.41),vec3(1.56,1.181,.724),seed2);
    if(entrance) lightColour=vec3(2.28,1.395,.705);
    float spill = .47+.78*pool;
    vec3 illumination=mix(vec3(.221,.25,.279),lightColour*lit*spill+vec3(.01,.016,.034),ambient);
    inner *= illumination;
    if (entrance && !clerestory) inner *= 1. + .55*ambient;
    inner += lightColour*lamp*(ambient*lit+.047);
    vec3 gauze=mix(vec3(.207,.232,.247),lightColour*vec3(.368,.406,.46)*(.048+lit),ambient);
    gauze *= pleat*(.66+.23*smoothstep(.04,.85,linen.y)+.08*cos(linen.x*21.));
    inner=mix(inner,gauze,voile*(frosted?1.:.95));
    float glint = pow(1.-cosine, 3.5);
    // Keep the sky at grazing angles, with a clearer view through the shaded bays.
    float face = mix(.233,.19,ambient);
    float reflectivity = mix(face,.92,glint)+shower*.046;
    outgoingLight=mix(inner,street*vec3(.88,1.,1.02),min(.9,reflectivity))*(.71+.29*smoothstep(0.,.031,edge));
  `,
  )
}

// Low spill falls on the actual paving, planks and sloping soffits. Evaluate
// in house space, so rain and shadows move across a stationary pool of light.
export function illuminate(material: THREE.MeshPhongMaterial, night: THREE.IUniform<number>, rim?: THREE.Texture) {
  const timber = !!rim
  material.customProgramCacheKey = () => (timber ? 'az-timber' : 'az-drive')
  material.onBeforeCompile = (s) => {
    s.uniforms.dusk = night
    if (rim) s.uniforms.poolRim = { value: rim }
    else {
      // The pale grout is lower than the dark stone. Use the linear height
      // stored in the same texel, retaining Three's screen-space derivatives.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <bumpmap_pars_fragment>',
        THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll(/(texture2D\(\s*bumpMap,[^)]+\))\.x/g, '$1.a'),
      )
    }
    s.vertexShader =
      'varying vec3 forecourt;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      forecourt = vec3(position.x,position.y + modelMatrix[3].y - ${level.toFixed(3)},position.z);`,
      )
    s.fragmentShader =
      'uniform float dusk; varying vec3 forecourt;\n' +
      (timber ? rimShader : '') +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 approach=forecourt.xz-vec2(-10.29,-1.47);
        vec2 local=vec2(dot(approach,vec2(-.64172,-.76694)),dot(approach,vec2(.76694,-.64172)));
        float lit=smoothstep(.02,.49,dusk);
        vec3 warm=vec3(1.,.59,.245);
        ${
          timber
            ? `
        if (forecourt.z<0.) {
          float side=abs(local.x);
          float canopy=smoothstep(2.,3.,forecourt.y);
          vec2 v=vec2(local.x*.62,(local.y-1.29)*.53);
          float glow=.35+1.55/(1.+dot(v,v));
          float led=1.-smoothstep(0.,.27,abs(side-.91));
          vec3 planks=diffuseColor.rgb;
          outgoingLight+=warm*(planks*vec3(1.,1.28,1.6)+vec3(.038,.023,.012))*
              (glow*(.072+.39*lit+canopy*1.15*lit)+lit*led*.26);
          outgoingLight+=planks*vec3(.26,.3,.34)*canopy;
        } else if(forecourt.y>3.3) {
          // Teak over the high, open-sided dining porch.
          outgoingLight+=diffuseColor.rgb*vec3(.28,.24,.17)*(.42+lit);
        } else if(forecourt.z>11.) {
          // Splash darkens the end grain. Use the actual planks' colour
          // here so the damp margin breaks across individual boards.
          float wood=clamp(diffuseColor.g*4.,0.,1.);
          float damp=1.-smoothstep(.045,.17+.21*wood,rimDistance(forecourt.xz));
          outgoingLight*=mix(vec3(1.),vec3(.66,.61,.59),damp);
        }
        `
            : `
        vec2 v=vec2(local.x*.5,(local.y-3.65)*.56);
        vec2 door=forecourt.xz-vec2(3.2,-5.84);
        vec2 lamps=vec2(door.x*.86,(abs(door.y)-2.)*.81);
        float spill=1.07/(1.+dot(v,v))+.32/(1.+dot(lamps,lamps));
        float shade=smoothstep(.01,.45,abs(door.x));
        // The original grey setts give way to a pale apron at Calle 16.
        // A cross-band of larger slabs meets the runner at the gate.
        float opening=abs(door.y)-.208*max(0.,forecourt.x-3.57);
        float apron=smoothstep(3.30,3.54,forecourt.x)*(1.-smoothstep(3.418,3.447,opening));
        float sill=abs(forecourt.x-3.88);
        float aa=clamp(fwidth(sill),.001,.055);
        float strip=1.-smoothstep(.156-aa,.156+aa,sill);
        float joint=abs(fract((door.y+.07)/.84)-.5)*.84;
        float seam=1.-smoothstep(.005,.014+aa,min(abs(sill-.155),mix(1.,joint,strip)));
        float dry=1.-.085*smoothstep(27.,65.,shininess);
        vec3 chalk=vec3(1.,.94,.83);
        vec3 limestone=diffuseColor.rgb*vec3(1.68,1.56,1.37)+.155*chalk;
        vec3 band=diffuseColor.rgb*.44+chalk*.51;
        outgoingLight+=(mix(limestone,band,strip)*dry*(1.-.48*seam)-diffuseColor.rgb)*
          (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(vec3(.022),diffuseColor.rgb)*apron;
        outgoingLight*=.88+.12*shade;
        outgoingLight+=(diffuseColor.rgb*1.69+vec3(.031))*warm*lit*spill;
        // A broad reflection of the entrance light runs across the uneven
        // setts as the eye moves. It tightens on the rain-polished faces.
        if (lit>0. && dot(approach,approach)<105.) {
          vec3 lamp=vec3(-8.37,2.87,-3.07)-forecourt;
          vec2 axis=vec2(${cos.toFixed(6)},${sin.toFixed(6)});
          lamp.xz=mat2(axis,vec2(-axis.y,axis.x))*lamp.xz;
          vec3 L=normalize(mat3(viewMatrix)*lamp);
          vec3 H=normalize(L+normalize(vViewPosition));
          float sheen=pow(max(0.,dot(normal,H)),shininess*.84);
          float attenuation=(1.-smoothstep(49.,105.,dot(approach,approach)))/(1.+.067*dot(lamp,lamp));
          outgoingLight+=warm*lit*sheen*attenuation*(.12+.27*smoothstep(32.,66.,shininess));
        }
        `
        }
        #include <opaque_fragment>
      `,
      )
  }
}
