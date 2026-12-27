import * as THREE from 'three'
import { coat, type Lighting } from './reflections.ts'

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
    float ambient = smoothstep(.03,.53,dusk);
    bool entrance = kind>2.5;
    bool frosted = kind>1.5 && !entrance;
    bool garden = azPoint.z>6. && azNormal.z>-.3;
    vec3 street=surroundings(reflect(ray,azNormal),garden);
    vec2 linen=pane+slope*vec2(.046,.068);
    float drape = entrance ? .003 : (frosted ? .69 : (kind<.5?.055:.139)+seed2*.097);
    float opening = min(linen.x,1.-linen.x+.022+(flip-.5)*.087);
    float voile = 1. - smoothstep(drape-.009,drape+.009,opening);
    float wave = linen.x*142. + sin(linen.x*31.+seed)*.81+linen.y*.44;
    float pleat = 1.+(.21*cos(wave)+.065*sin(wave*2.+.3)+.066*cos(.57*wave))
                  *(1.-smoothstep(.5,4.,fwidth(wave)));
    vec2 back=pane+slope*vec2(.36,.53);
    vec2 nearPane=pane+slope*vec2(.15,.23);
    if(flip>.5) {back.x=1.-back.x; nearPane.x=1.-nearPane.x;}
    vec2 reeded=vec2(.18+.055*seed2,.5);
    float wall=panel(back-.5,vec2(.5),0.);
    float floorLevel=1.-smoothstep(.14,.29,back.y);
    float radius=length((back-vec2(.7,.84))*vec2(1.,.73));
    float pool=.048/(.018+radius*radius);
    float slots=.89+.11*cos(260.*back.x)*(1.-smoothstep(.5,3.,fwidth(back.x)*260.));
    float timber=panel(back-reeded,vec2(.115,.35),.003);
    float frieze=panel(back-vec2(.61,.59),vec2(.169,.117),.004);
    float spot=panel(back-vec2(.66,.61),vec2(.049),.048);
    vec3 decor=mix(vec3(.59,.54,.468),vec3(.29,.235,.165),floorLevel);
    decor=mix(decor,vec3(.195,.107,.058)*slots,timber);
    decor=mix(decor,vec3(.16,.28,.27)+vec3(.32,.16,.04)*spot,frieze*(1.-step(.77,seed2)));
    vec3 inner=mix(vec3(.219,.182,.143)*(.88-.45*floorLevel),decor,wall);
    float cushion=panel(nearPane-vec2(.41,.20),vec2(.29,.09),.02);
    float join=panel(nearPane-vec2(.415,.205),vec2(.008,.082),.005);
    inner=mix(inner,vec3(.37,.345,.31)*(.67+nearPane.y-.14*join),cushion*(entrance?0.:1.));
    float lit=entrance?1.:(frosted?.12:(.31+.68*seed2));
    float lamp=panel(nearPane-vec2(.817,.575),vec2(.061,.054),.009);
    float stem=panel(nearPane-vec2(.817,.323),vec2(.003,.20),.002);
    inner=mix(inner,vec3(.12,.082,.044),stem);
    vec3 illumination = mix(vec3(.23,.26,.27),vec3(1.76,1.025,.42)*lit*(.49+pool*.87),ambient);
    inner *= illumination;
    inner += vec3(1.64,1.06,.56)*lamp*(ambient*lit+.08);
    vec3 gauze=mix(vec3(.21,.242,.25),vec3(.71,.466,.214)*(.28+lit),ambient);
    gauze *= pleat*(.66+.23*smoothstep(.04,.85,linen.y)+.08*cos(linen.x*21.));
    inner = mix(inner,gauze,voile*(frosted?1.:.94));
    float glint = pow(1.-cosine, 3.5);
    float reflectivity = mix(.32,.19,ambient)+.63*glint+shower*.046;
    outgoingLight=mix(inner,street*vec3(.88,1.,1.02),min(.9,reflectivity))*(.71+.29*smoothstep(0.,.031,edge));
  `,
  )
}

// The tiny up/down wall lights have a bounded pool of illumination. An
// additive decal avoids dozens of dynamic point lights on the town scene.
export function wash() {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  })
  material.name = 'Azahar · luz rasante'
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 offsetUV;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      offsetUV = uv*2.-1.;
    `,
      )
    s.fragmentShader =
      'varying vec2 offsetUV;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 d=abs(offsetUV);
      float beam=1.-smoothstep(.019+.45*d.y,.16+.89*d.y,d.x);
      float hot=exp(-23.*length(d*vec2(.61,1.)));
      float light=beam*exp(-3.8*d.y)+hot*1.9 +.21*exp(-6.*length(d));
      diffuseColor.a*= light*(1.-smoothstep(.69,1.,max(d.x,d.y)));
      #include <opaque_fragment>
    `,
      )
  }
  return material
}
