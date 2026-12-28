import * as THREE from 'three'
import { cos, level, sin } from './site.ts'
import { coat, type Lighting } from './reflections.ts'
import { rimShader } from './waterline.ts'
import { foyer } from './foyer.ts'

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
    uniform sampler2D azDisplays;
    float panel(vec2 p, vec2 halfSize, float radius) {
      vec2 q=abs(p)-halfSize+radius;
      float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
      float aa=clamp(fwidth(sd),.002,.03);
      return 1.-smoothstep(-aa,aa,sd);
    }
    ${foyer}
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
    float width=floor(azUV.y)*.01;
    vec2 pane=vec2(azUV.x-tag*2.,fract(azUV.y));
    float edge = min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
    float ambient = smoothstep(.03,.45,dusk);
    bool high = azPoint.y>3.54;
    bool clerestory=high && abs(azNormal.x)>.72 && abs(azNormal.x)<.81 && azPoint.z<0.;
    bool entrance = kind>2.5 || clerestory;
    bool frosted = kind>1.5 && !entrance;
    // Ground-level picture window beside the east arm of the drive.
    bool picture = !high && azPoint.z<.2 && azPoint.z>0. && azPoint.x>-6. && azPoint.x<-2.5;
    // The narrow return above the arrival court has a diffuse pale
    // blind. Its light falls away with the sky, independent of the suite.
    bool blind=high && frosted && azPoint.z>0. && azPoint.z<.2 && abs(azPoint.x+6.2)<.62;
    bool west = !high && azPoint.x< -30. && azPoint.z< -3.8 && width>4.;
    bool garden = azPoint.z>6. && azNormal.z>-.3;
    vec3 street=surroundings(reflect(ray,azNormal),garden);
    vec2 linen=pane+slope*vec2(.039,.064);
    float draw = high && seed==1. ? .45 : seed==6.? .32 : (kind<.5?.047:.115)+seed2*.118;
    float drape = entrance ? .002 : (frosted ? .82 : picture ? .042 : draw*.56);
    float opening=min(linen.x,(1.-linen.x)*(.77+.54*seed2)+.02+(flip-.5)*.09);
    float voile=1.-smoothstep(drape-.008,drape+.008,opening);
    float wave=linen.x*(121.+seed2*63.)+sin(linen.x*32.+seed)*.81+linen.y*.44;
    float pleat=1.+(.187*cos(wave)+.061*sin(wave*2.+.3)+.068*cos(.57*wave))
                  *(1.-smoothstep(.5,4.,fwidth(wave)));
    vec2 back=pane+slope*vec2(.36,.53);
    float lighting = .33+.59*fract(.13+seed*.67);
    // Vary the intensity between bays. The porch has one light well
    // behind the transom and door, independent of the side curtains.
    float lit=entrance?.96:frosted?.095+seed2*.09:lighting;
    if(!entrance && !frosted) {
      if(high) lit*=.22+.84*smoothstep(.17,.52,seed2);
      if(seed==4.||seed==1.) lit*=.31;
      if(picture) lit=1.23;
      else if(azPoint.z<.1 && abs(azNormal.z)>.94 && !high) lit=.83;
    }
    float src=entrance?.52:.23+.54*seed2;
    vec2 r=(back-vec2(src,.86))*vec2(1.,.83);
    float pool=.051/(.032+dot(r,r));
    // Reproject the same two sets of original Blender stills as the
    // neighbourhood windows. Optical width and sill height come from
    // the real mesh. Partition only at the sides, ceiling and back, so
    // adjacent panes share a single view across the full aperture.
    vec2 dims = vec2(max(3.9,width+.24),3.);
    vec2 entry = vec2((pane.x-.5)*width,azPoint.y-(high?3.55:0.)-1.5);
    vec2 front = clamp(entry/dims,vec2(-.49),vec2(.49));
    vec2 direction=slope*(3./dims);
    vec2 hit=(.5-sign(direction)*front)/max(abs(direction),vec2(.0001));
    float depth=min(1.2,min(hit.x,hit.y));
    vec2 through=(front+direction*depth)/(1.+depth);
    if(flip>.5) through.x=-through.x;
    // The front bay is open almost to the reveal. Keep the display's
    // dark side curtains behind the plaster as the eye passes the palms.
    if(picture) {
      // The display is a shallow recess. Project its back directly into
      // the frame so a sideways glance never stretches a wall across it.
      vec2 lean=vec2(dot(ray.xz,axis),ray.y);
      through=front*vec2(.51,.74)+lean*vec2(.151,.146)-vec2(.038,.048);
    }
    vec2 gradX=dFdx(through)*.25;
    vec2 gradY=dFdy(through)*.25;
    vec3 inner=vec3(.0);
    vec3 lightColour = mix(vec3(1.74,.93,.41),vec3(1.56,1.181,.724),seed2);
    float lamp=0.;
    if(entrance) {
      lightColour=vec3(2.28,1.395,.705);
      vec3 decor;
      if (clerestory) {
        // Three staggered perforated lanterns hang behind the transom.
        // The pendants and their wall wash move at different depths.
        decor=mix(vec3(.22,.19,.136),vec3(.65,.574,.46),.31+.32*min(1.3,pool));
        decor*=.73+.27*smoothstep(.018,.18,edge);
        vec2 q=pane+slope*vec2(.232,.31)-vec2(.51,.45);
        float bay=clamp(floor(q.x/.122+.5),-1.,1.);
        q-=vec2(bay*.122,bay*(.052+.136*bay));
        float cable=panel(q-vec2(0.,.56),vec2(.002,.456),0.);
        float body=panel(q,vec2(.051,.18),.046);
        float core=clamp(1.-abs(q.x)*19.3,.0,1.);
        vec2 pitch=q*vec2(56.,19.);
        vec2 grain=fract(pitch+vec2(.45*floor(pitch.y),0.))-.5;
        float mesh=1.-smoothstep(.19,.33,length(grain));
        float weave=mix(mesh,.21,smoothstep(.2,.78,fwidth(pitch.x)));
        decor=mix(decor,vec3(.248,.122,.046)*(.32+core),max(body,cable));
        float metal=panel(vec2(q.x,abs(q.y)-.137),vec2(.052,.011),.007);
        decor=mix(decor,vec3(.204,.128,.064)*(.5+core),metal);
        lamp=body*(.032+core*.37+weave*2.81)*(1.-metal)+.061/(1.+dot(q,q)*38.);
      } else {
        vec4 display=vestibule(pane,slope);
        decor=display.rgb;
        lamp=display.a;
      }
      vec3 wash=mix(vec3(.221,.25,.279),lightColour*lit*(.47+.78*pool)+vec3(.01,.016,.034),ambient);
      inner=mix(decor*wash,decor*(.60+.64*ambient)*mix(vec3(.42,.46,.51),lightColour,ambient),clerestory?.31:.91);
      inner+=lightColour*lamp*(ambient*lit+.047);
    } else if(!frosted) {
      float suite = west ? 6. : picture ? 7. : seed;
      vec2 tile = vec2(mod(suite,4.),3.-floor(suite*.25));
      vec2 uv = (tile+.5+clamp(through,vec2(-.487),vec2(.487)))*.25;
      if(ambient<1.) inner = textureGrad(azDisplays,uv,gradX,gradY).rgb * vec3(.158,.18,.203);
      if(ambient>0.) {
        vec3 warm=textureGrad(azDisplays,uv-vec2(0.,.5),gradX,gradY).rgb;
        if(picture) {
          float spill=1.-smoothstep(.17,.62,abs(pane.x-.5));
          warm=warm*vec3(1.32,1.12,.89)+vec3(.161,.066,.018)*(.52+.48*spill);
        }
        inner=mix(inner,warm*vec3(1.23,1.14,1.08)*lit,ambient);
      }
      inner*=.72+.28*smoothstep(0.,.09,edge);
    }
    vec3 gauze=mix(vec3(.207,.232,.247),lightColour*vec3(.368,.406,.46)*(.048+lit),ambient);
    gauze *= pleat*(.66+.23*smoothstep(.04,.85,linen.y)+.08*cos(linen.x*21.));
    inner=mix(inner,gauze,voile*(frosted?1.:.95));
    if(blind) {
      float wash=.73+.2*smoothstep(.0,.94,pane.y)+.07*pleat;
      inner=mix(vec3(.396,.442,.475),vec3(.131,.134,.137),ambient)*wash;
      inner*=.68+.32*smoothstep(.0,.13,edge);
    }
    float glint = pow(1.-cosine, 3.5);
    // Keep the sky at grazing angles, with a clearer view through the shaded bays.
    float face = picture ? mix(.19,.092,ambient) : mix(.233,.19,ambient);
    float reflectivity = mix(face,.92,glint)+shower*.046;
    outgoingLight=mix(inner,street*vec3(.88,1.,1.02),min(.9,reflectivity))*(.71+.29*smoothstep(0.,.031,edge));
  `,
  )
}

// The porch light reaches across the individual plaster returns and down
// onto the marble landing. Work in the entrance frame on the existing
// masonry pass, so the pools of light don't stop at the edges of quads.
export function porchLight(material: THREE.MeshLambertMaterial, y: number, night: THREE.IUniform<number>) {
  const finish = material.onBeforeCompile
  material.customProgramCacheKey = () => 'azahar-porch'
  material.onBeforeCompile = (s, renderer) => {
    finish.call(material, s, renderer)
    s.uniforms.porchNight = night
    s.uniforms.porchFloor = { value: y }
    const varying = 'varying vec4 vPorch;\n'
    s.vertexShader =
      varying +
      'uniform float porchFloor;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 offset = position.xz - vec2(-10.29,-1.47);
      vec2 right = vec2(-.64172,-.76694);
      vec2 front = vec2(.76694,-.64172);
      vec2 plan = vec2(dot(offset,right),dot(offset,front));
      vec3 toward = vec3(right*(.2-plan.x)+front*(1.59-plan.y), 2.16+porchFloor-position.y);
      // Ambient bounce wraps part of the way around the front posts.
      float wrap = clamp(.48+.58*dot(normal.xzy,normalize(toward)),.26,1.);
      vPorch = vec4(plan.x,position.y-porchFloor,plan.y,wrap);
      `,
      )
    s.fragmentShader =
      varying +
      'uniform float porchNight;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 p = vPorch.xyz;
      p.x=abs(p.x);
      if(porchNight>.01 && p.x<4.2 && p.z>-.86 && p.z<5. && p.y<5.8) {
        float mask = (1.-smoothstep(2.1,4.2,p.x))*smoothstep(-.86,-.32,p.z)
                   * (1.-smoothstep(4.52,5.,p.z))*(1.-smoothstep(4.48,5.8,p.y));
        vec3 lamp=(p-vec3(1.66,2.,.69))*vec3(1.68,.71,1.23);
        vec3 bounce=(p-vec3(0.,2.34,.35))*vec3(.58,.48,.49);
        float pool=1.08/(1.+dot(lamp,lamp)) + .84/(1.+dot(bounce,bounce));
        vec2 cove=vec2(p.x-1.36,p.y-4.26)*vec2(1.94,3.2);
        float lip=.41/(1.+dot(cove,cove));
        // The outboard faces of the front columns catch less direct
        // light than their inner returns and the bearing under the eaves.
        vec2 pier = (p.xz-vec2(1.66,4.12))*vec2(1.96,1.32);
        float wash = .51/(1.+dot(pier,pier)+.192*(p.y-1.87)*(p.y-1.87));
        float gain = mask*smoothstep(.012,.403,porchNight)*(.29+.71*vPorch.w);
        outgoingLight+=diffuseColor.rgb*((pool+wash)*vec3(1.26,.574,.19)
                          +lip*vec3(1.1,.69,.395))*gain;
      }
      #include <opaque_fragment>
      `,
      )
  }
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
        // Soft penumbra cast by the 3.31 m picture window, clipped to
        // its own side of the wall. Only the stone batch sees this.
        vec2 windowGap=vec2(max(0.,abs(forecourt.x+4.265)-1.31)*.86,forecourt.z*.46);
        float through=smoothstep(.04,.87,-forecourt.z);
        spill+=through*.87/(1.+dot(windowGap,windowGap));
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
        // Both recessed strips terminate just ahead of the front
        // posts. Carry their light over the uneven setts at the landing.
        vec2 shoe=vec2((abs(local.x)-1.01)*5.2,(local.y-4.36)*4.);
        float heel=1./(1.+dot(shoe,shoe));
        outgoingLight+=(diffuseColor.rgb*1.87+vec3(.032))*warm*lit*spill;
        outgoingLight+=lit*heel*heel*vec3(1.76,.657,.146)*(diffuseColor.rgb*2.8+.13);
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
