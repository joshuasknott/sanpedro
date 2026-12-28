import * as THREE from 'three'
import { kerb, TILE } from './surface.ts'
import { trimBatch } from './chunks.ts'
import { lowerKerbs } from './kerbs.ts'
import { fieldMap, fieldShader } from '../groundcover/fields.ts'
import { sandTrail } from '../bajada/sand.ts'
import { mouthDrift } from '../mouth/drift.ts'
import { streetProfile } from './road-profile.ts'
import { pavingShader } from './pavers.ts'
import type { Assets, Textures } from './assets.ts'
import type { Streets } from './town.ts'
import { streetUniforms, streetShader } from '../urban/night.ts'
import { aerialShader, orthoBounds, type Air } from './region.ts'
import type { Planting } from '../trees/planting.ts'
import { fronts } from '../estates/fronts.ts'
import { applyTerraces } from '../estates/terraces.ts'
import { hardstanding } from '../estates/hardstanding.ts'

function contactMap(streets: Streets, plants: Planting[], maxTextureSize: number) {
  // Sky occlusion around foundations. Contact darkness also anchors buildings
  // that are outside the near dynamic shadow cascade.
  const canvas = document.createElement('canvas')
  const size = Math.min(maxTextureSize, 3072)
  const scale = size / 5120
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  ctx.setTransform(scale, 0, 0, scale, 3520 * scale, 1760 * scale)
  ctx.fillStyle = '#565656'
  ctx.strokeStyle = '#adadad'
  ctx.lineWidth = 3.4
  ctx.lineJoin = 'round'
  for (const b of streets.data.buildings) {
    ctx.beginPath()
    for (let i = 2; i < b.length; i += 2) ctx.lineTo(b[i], b[i + 1])
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
  }
  // A diffuse penumbra where masonry meets the verge. Stop the stroke
  // at both sides of a gate so the sunlit apron stays open between them.
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const wall of fronts) {
    ctx.moveTo(wall[2], wall[3])
    for (let i = 4; i < wall.length; i += 2) {
      if (i === 4 + 2 * wall[0]) ctx.moveTo(wall[i], wall[i + 1])
      else ctx.lineTo(wall[i], wall[i + 1])
    }
  }
  ctx.strokeStyle = '#dcdcdc'
  ctx.lineWidth = 3.3
  ctx.stroke()
  ctx.strokeStyle = '#999999'
  ctx.lineWidth = 1.16
  ctx.stroke()
  ctx.restore()
  // Soft, baked contact underneath each canopy. The shadow follows the
  // sun at runtime, but this low-frequency sky occlusion remains stationary.
  const dab = document.createElement('canvas')
  dab.width = dab.height = 32
  const brush = dab.getContext('2d')!
  const fall = brush.createRadialGradient(16, 16, 0, 16, 16, 16)
  // The mask is read as linear irradiance. Let the canopy absorb
  // skylight without extinguishing the bounce from the surrounding
  // paving and walls, even where several dozen shrubs overlap.
  fall.addColorStop(0, '#383838bc')
  fall.addColorStop(0.38, '#3b3b3b65')
  fall.addColorStop(0.71, '#4040402e')
  fall.addColorStop(1, '#40404000')
  brush.fillStyle = fall
  brush.fillRect(0, 0, 32, 32)
  for (const p of plants) {
    const r =
      p.width *
      (p.kind === 'pine'
        ? 7.25
        : p.kind === 'fan' || p.kind === 'date'
          ? 3.77
          : p.kind === 'carob' || p.kind === 'gum'
            ? 5.1
            : 2.41)
    ctx.drawImage(dab, p.x - r, p.z - r, 2 * r, 2 * r)
  }
  // Only the red channel reaches the shader. Pack rows in strips to keep
  // temporary storage small, including on browsers without OffscreenCanvas.
  const values = new Uint8Array(size * size)
  const strip = 64
  for (let y = 0; y < size; y += strip) {
    const { data } = ctx.getImageData(0, y, size, Math.min(strip, size - y))
    for (let i = 0, j = y * size; i < data.length; i += 4) values[j++] = data[i]
  }
  canvas.width = canvas.height = 1
  const texture = new THREE.DataTexture(values, size, size, THREE.RedFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function surfaceMaterial(
  textures: Textures,
  streets: Streets,
  air: Air,
  plants: Planting[],
  maxTextureSize: number,
) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  const ao = contactMap(streets, plants, maxTextureSize)
  const clearings = fieldMap()
  m.onBeforeCompile = (shader) => {
    const maps = {
      tAsphalt: textures.asphalt,
      tWear: textures.worn,
      tPaving: textures.stone,
      tSoil: textures.soil,
      tLawn: textures.lawn,
      tBeach: textures.sand,
      tPaseo: textures.paseo,
      tContact: ao,
      tField: clearings,
    }
    Object.assign(shader.uniforms, air, streetUniforms(streets))
    const b = orthoBounds
    shader.uniforms.orthoBounds = { value: new THREE.Vector4(b.x, b.z, b.w, b.h) }
    for (const [name, value] of Object.entries(maps)) shader.uniforms[name] = { value }
    shader.vertexShader =
      'attribute float kind; attribute vec2 streetUV; varying vec3 gStreet; varying vec4 gFloor; flat varying float gFinish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngFinish=floor(kind/16.); gFloor = vec4(position.xz,kind-16.*gFinish,position.y); gStreet=vec3(streetUV,abs(streetUV.y))/64.;',
      )
    shader.fragmentShader =
      streetShader +
      aerialShader +
      pavingShader +
      'uniform vec4 orthoBounds; uniform float tideClock; uniform vec3 tideSun; varying vec3 gStreet; varying vec4 gFloor; flat varying float gFinish; uniform sampler2D ' +
      Object.keys(maps).join(',') +
      ';\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 p = gFloor.xy;
      float k = floor(gFloor.z + 0.5);
      vec3 surf;
      float slick=0.;
      float trail=0.;
      float noiseA = texture2D(tSoil, p * 0.023).r;
      vec2 coord=(p-orthoBounds.xy)/orthoBounds.zw;
      // Capture gradients before the surface branches. Only vegetation
      // needs the aerial colour, including at grazing camera angles.
      vec2 townUV=vec2(coord.x,1.-coord.y);
      vec2 townDx=dFdx(townUV), townDy=dFdy(townUV);
      if (k == 1.0 || k == 6.0) {
        // Fine aggregate, a larger repair pattern and uneven sun bleaching.
        // A single large sample of the worn map makes aggregate look like gravel.
        vec3 fresh = texture2D(tAsphalt, p * .46).rgb;
        vec3 cracks = texture2D(tWear, mat2(.94,-.342,.342,.94)*p*.176).rgb;
        float wear = smoothstep(.065,.185,noiseA);
        float repairMask = texture2D(tSoil, p*.057).r;
        vec3 binder = vec3(.074,.075,.078) * (.92+.71*repairMask);
        surf = mix(fresh*vec3(1.18,1.19,1.21), cracks*vec3(.67,.69,.73), .22+.21*wear);
        surf = mix(binder, surf, .75) * (.835+.91*repairMask+.54*noiseA);
        if(rain>.5){
          // Aggregate pokes through the water film. Shallow depressions in
          // the patches collect smoother pools near the wheel tracks.
          float fleck = smoothstep(.065,.198,fresh.r);
          float basin = .82*repairMask + .46*noiseA + .26*cracks.r;
          slick=(.38+.58*smoothstep(.134,.221,basin))*(1.-.47*fleck);
        }
        if (k==6.) {
          surf *= 1.33;
        } else {
          // The sign encodes lane count. Measure width at each vertex,
          // before different signs cancel across a junction. Only the
          // two-lane vertices contribute a wheel-track offset.
          float width=gStreet.z;
          float crossRoad=abs(gStreet.x);
          float lane=.25*(width+gStreet.y);
          float wander=clamp(.78*(repairMask-.09)+.44*(noiseA-.09),-.17,.17);
          // One pair of softened, partly polished wheel bands per travel lane.
          float path=abs(abs(crossRoad-lane+wander)-.765);
          float rolled=1.-smoothstep(.035,.46,path);
          float edge=1.-smoothstep(-.02,.51,width-crossRoad);
          float detail=1.-smoothstep(.04,.32,fwidth(gStreet.x));
          surf *= 1.-detail*(.118*rolled*(.55+3.8*repairMask)+.255*edge);
          surf += vec3(.009,.007,.005)*edge*wear;
          if(gFinish>0.) {
            // Sediment collects against the kerb in broken, uneven bands.
            float silt = detail*(1.-smoothstep(.02,.13+.82*repairMask,width-crossRoad));
            surf = mix(surf, vec3(.37,.255,.155)*cracks.r, silt*(.82-.56*wear));
          }
          slick *= 1.-.30*detail*rolled;
        }
      } else if (gFinish>0.) {
        // Use aggregate without the staggered joints baked into tPaving.
        vec2 aggregate=k==11. ? vec2(gStreet.x,gFloor.w) : p;
        float grit=texture2D(tSoil,aggregate*.46).r;
        float patina=.38+2.46*grit+1.46*noiseA;
        // The same aggregate breaks up the lip of the mortar by about 1 mm.
        float jointWidth=clamp(.010-.019*grit,.005,.009);
        vec2 footprint=fwidth(gStreet.xy);
        if(k==5.) {
          // 30 cm squares between brick runners. On Calle 16 the wider
          // footway has a double course of reddish clay on the road side.
          float start=gFinish==4. ? .52 : .40;
          float end=gFinish==4. ? 2.32 : 1.60;
          float v=gStreet.y-start;
          bool brick=v<0. || gStreet.y>=end;
          vec2 pitch=brick ? vec2(.20,.12) : vec2(.30);
          vec2 uv=vec2(gStreet.x,gStreet.y>=end ? gStreet.y-end : v)/pitch;
          if(brick) uv.x+=.5*mod(floor(uv.y),2.);
          vec2 cell=floor(uv);
          float batch=paverGrain(cell);
          float relief=paverRelief(uv,pitch,footprint,jointWidth);
          vec3 tile=gFinish==4. ? vec3(.398,.223,.127) :
                    gFinish==3. ? vec3(.287,.285,.27) :
                    gFinish==2. ? vec3(.391,.218,.176) : vec3(.451,.327,.156);
          if(brick) tile=gFinish==3. ? vec3(.214,.212,.207) :
                         gFinish==4. ? vec3(.282,.104,.062) : tile*vec3(.82,.73,.68);
          // Small, contiguous repairs from a different batch of concrete.
          float repair=step(.933,paverGrain(floor(cell*vec2(.25,.5))+17.));
          // Fired pieces vary in hue as well as value. Keep the grey lanes neutral.
          if(gFinish!=3.) tile.gb*=1.+(batch-.5)*(brick ? .26 : .13);
          tile=mix(tile,vec3(.34,.284,.223),repair*.35);
          float margin=1.-smoothstep(.0,.35,min(gStreet.y-.28,end+.12-gStreet.y));
          surf=tile*patina*(.88+.24*batch)*relief*(1.-margin*(.30-1.05*grit));
          if(gFinish==4. && abs(p.x+1411.)<8. && abs(p.y-982.)<11.)
            surf=palmOpening(surf,p,footprint,grit);
        } else {
          // Share metre joints and the same casting shade across cap and face.
          float relief=paverRelief(vec2(gStreet.x,.5),vec2(1.),footprint,jointWidth+.003);
          float shade=paverGrain(vec2(floor(gStreet.x),.38));
          surf=mix(vec3(.241,.226,.202),vec3(.338,.329,.307),shade)*patina*relief;
          if(k==11.) surf*=.35+.59*smoothstep(.02,.97,gStreet.y);
          else {
            // Weathered nose with a narrow highlight and a darker bed at the bricks.
            float lip=abs(gStreet.y);
            surf*=.79+.21*smoothstep(.0,.075,.28-lip)+.12*(1.-smoothstep(.0,.036,lip));
          }
        }
      } else if (k == 2.0 || k >= 11.0) {
        bool upright=k>=11.;
        vec2 uv = upright?vec2(gStreet.x,gFloor.w)*.92:p*.64;
        vec3 stone = texture2D(tPaving,uv).rgb;
        float joint=abs(fract(gStreet.x+.5)-.5);
        float seam=(1.-smoothstep(.003,.012,joint))*(1.-smoothstep(.01,.042,fwidth(gStreet.x)));
        surf=stone*vec3(1.89,1.93,1.99)*(.87+.89*noiseA)*(1.-.36*seam);
        if(upright) {
          surf *= .45+.43*smoothstep(.02,.94,gStreet.y);
        }else{
          surf *= .91+.14*(1.-smoothstep(.01,.09,abs(gStreet.y)));
        }
      } else if (k == 3.0) {
        surf = texture2D(tWear, p * 0.21).rgb * vec3(2.38,0.66,0.5);
      } else if (k == 4.0) {
        surf = texture2D(tPaseo, p * 0.31).rgb * vec3(2.95,4.45,5.3);
      } else if (k == 9.0 || (k == 5.0 && abs(gStreet.x)<1.9*gStreet.y)) {
        surf = texture2D(tBeach, p * 0.095).rgb * vec3(1.68,1.65,1.4);
        // The band left by a retreating wave stays dark and glints in low light.
        float coquina = texture2D(tBeach, mat2(.81,-.59,.59,.81)*p*.43).r;
        surf *= mix(.59,1.02,smoothstep(.01,1.35,gFloor.w-.07));
        float grains = .85+.39*coquina+.53*noiseA;
        // Beyond .44 + .042 + .079 m the wetness term is always zero.
        if (gFloor.w < .562) {
          float backwash = .042*sin(p.x*.176+tideClock*1.11+sin(.71*p.x));
          float damp = 1.-smoothstep(.22,.44,gFloor.w + backwash + .043*noiseA - .079*coquina);
          surf *= grains*(1.-.38*damp);
          vec3 eye = normalize(cameraPosition-vec3(p.x,gFloor.w,p.y));
          float shine = pow(max(0.,dot(eye,reflect(-tideSun,normalize(vec3(.02,1.,.04))))),13.);
          surf+=damp*(.029+.16*shine)*vec3(1.,.94,.87)*(.43+1.85*coquina);
        } else {
          surf *= grains;
        }
        if(k==5.) {
          // Signed distance interpolates across both edges of the strip.
          // Let the darker tread wander inside the loose, undisturbed sand.
          float grit=texture2D(tSoil,p*.57).r;
          float shift=clamp(2.6*(noiseA-.157)+1.35*(coquina-.226),-.21,.21);
          float r=abs(gStreet.x+shift)+.9*(grit-.157);
          float tread=1.-smoothstep(.28,.87,max(r,abs(gStreet.x)-.15));
          vec3 packedGrains=surf*vec3(.69,.72,.79)*(.72+1.8*grit);
          surf=mix(surf,packedGrains,tread);
          // Fade only at connecting paths and hard-surfaced landings.
          trail=smoothstep(0.,1.,gStreet.y)*(1.-smoothstep(1.17*gStreet.y,1.9*gStreet.y,abs(gStreet.x)));
          if(trail<1.) surf=mix(texture2D(tPaving,p*.35).rgb*vec3(1.65,1.68,1.74),surf,trail);
        }
        // Garden overlays can use k==9. here, excluding the public trail.
      } else if (k == 5.0 || k == 10.0) {
        if(k==10. && gStreet.y>1.5) {
          // Raked albero and warm limestone chips beneath the orchard.
          float chip=texture2D(tSoil,p*1.14).r;
          vec3 fines=texture2D(tBeach,mat2(.799,-.601,.601,.799)*p*.33).rgb;
          surf=mix(fines*vec3(1.41,1.23,.93),vec3(1.63,1.32,.91)*chip,.37)*(.83+noiseA);
          trail=.76;
        } else if(k==10. && gStreet.y>.5) {
          // Align pale stone courses with the two wings on Calle 14.
          vec2 axis=mat2(.99369,-.11216,.11216,.99369)*p;
          float pores=texture2D(tSoil,axis*.59).r;
          vec3 stone=texture2D(tPaving,axis*.41).rgb;
          surf=stone*vec3(1.71,1.60,1.41)*(.8+.72*pores+.52*noiseA);
        } else surf = texture2D(tPaving, p * 0.35).rgb * vec3(1.65,1.68,1.74);
      } else {
        vec3 grass = texture2D(tLawn,p * 0.22).rgb * vec3(.52,.81,.47);
        vec3 soil = texture2D(tSoil,p * 0.11).rgb * vec3(1.2,1.06,.84);
        surf = mix(grass,soil,k == 7.0 ? 0.07 : k == 8.0 ? 0.24 : smoothstep(0.052,0.23,noiseA));
        surf *= .75 + .94*noiseA;
        vec3 regional=textureGrad(tTown,townUV,townDx,townDy).rgb;
        float shade = dot(regional,vec3(.20,.70,.10));
        float vigor = smoothstep(-.039,.08,regional.g-regional.r);
        vec3 evergreen=mix(surf,surf*vec3(.62,1.07,.84),vigor);
        surf = evergreen*(.61+.69*smoothstep(.012,.219,shade));
        surf *= .85 + .13 * sin(p.x*.31+p.y*.29+noiseA*2.) + .42*texture2D(tLawn,p.yx*.07).r;
        // Bare earth inside the screened garden on the golf return. Fade
        // to the existing verge before each of the four parcel edges.
        vec2 lot = p - vec2(-1459.01,1931.47);
        if(dot(lot,lot)<625.) {
          float u=dot(lot,vec2(.56334,.82623));
          float v=dot(lot,vec2(-.82623,.56334));
          float setback = min(v+1.32*(1.-smoothstep(2.6,3.1,abs(u))),22.8-.32*u-v);
          float side = min(u+12.4-.49*v, min(8.3-u,5.5+v-u));
          float grit=texture2D(tSoil,p*.52).r;
          float lip=clamp(4.*(grit-.155)+6.*(noiseA-.17),-.6,1.1);
          float disturbed=smoothstep(.0,1.55,min(setback,side)+lip);
          float rut=abs(abs(u-.23*v*sin(v*.16))-.88);
          float wheel=(1.-smoothstep(.11,.33,rut))*(1.-smoothstep(6.,13.,v));
          vec3 ochre=soil*vec3(1.64,1.48,1.27)*(.62+1.68*grit+.93*noiseA-.13*wheel);
          surf=mix(surf,ochre,disturbed);
        }
        ${fieldShader}
        // Windblown sand extends past the mapped beach line in broken
        // patches. Match dry sand at the seam and leave hard surfaces alone.
        if(k==0. && gStreet.x<9.) {
          float coquina = texture2D(tBeach, mat2(.81,-.59,.59,.81)*p*.43).r;
          vec3 grains = texture2D(tBeach,p*.095).rgb*vec3(1.68,1.65,1.4)*1.02*(.85+.39*coquina+.53*noiseA);
          float clump = texture2D(tSoil,p*.175).r;
          float tuft = texture2D(tLawn,p*.79).r;
          float drift = clamp(2.55+17.*(noiseA-.16)+35.*(clump-.16)+7.*(tuft-.32),.49,6.5);
          float sand = 1.-smoothstep(.22,1.45,gStreet.x-drift);
          surf = mix(surf,grains,sand);
        }
        ${mouthDrift}
      }
      // Artistic wear on Calle 9A spur 1379142745 and foot track 614282765.
      // The asphalt cap reaches z=2051.6, beyond the surveyed road endpoint.
      if(abs(p.x+1505.)<26. && abs(p.y-2069.)<47. && (k<=2. || k==5. || k==11.)) {
        // South increases along the whole path. Interpolate its surveyed bends
        // to keep the soft shoulders on the 2.2 m strip, even past the dogleg.
        float z=p.y;
        float x=-1513.73-12.22*clamp((z-2022.94)/25.39,0.,1.)
          -1.43*clamp((z-2048.33)/4.33,0.,1.)+.26*clamp((z-2052.66)/7.46,0.,1.)
          +5.13*clamp((z-2060.12)/12.42,0.,1.)+5.24*clamp((z-2072.54)/10.84,0.,1.)
          +5.41*clamp((z-2083.38)/7.53,0.,1.)+10.14*clamp((z-2090.91)/9.55,0.,1.)
          +17.79*clamp((z-2100.46)/13.66,0.,1.);
        float across=abs(p.x-x)*mix(.94,.63,smoothstep(2072.,2105.,z));
        if(across<2.) {
          float dust=texture2D(tSoil,p*.481).r;
          vec3 sand=texture2D(tBeach,p*.215).rgb;
          float grit=texture2D(tBeach,mat2(.81,-.59,.59,.81)*p*1.16).r;
          float drift=clamp(2.8*(dust-.155)+1.8*(noiseA-.155)+.95*(grit-.22),-.33,.33);
          float lip=smoothstep(2046.,2052.,z);
          float r=across+drift;
          float edge=1.-smoothstep(.74,1.45,r+.28*lip);
          float wear=smoothstep(2024.,2036.,z+7.*drift)*(1.-smoothstep(2112.,2114.12,z));
          // Fine, dark compacted earth down the middle, lighter loose grains
          // pushed to the edges. Leave the raised stone riser visible.
          float tread=1.-smoothstep(.28,.89,r);
          vec3 loose=sand*vec3(1.53,1.46,1.31)*(.68+1.46*grit);
          vec3 compacted=mix(loose,vec3(1.28,1.03,.75)*dust,.48);
          float cover=k==1. ? .19+.42*lip : k==11. ? .32 : .96;
          surf=mix(surf,mix(loose,compacted,tread),edge*wear*cover);
        }
      }
      if(rain>.5) {
        if(k>=2. && k<=5. || k==10.) slick=(1.-trail)*(.095+.15*smoothstep(.1,.3,noiseA));
        surf*=mix(.83,.42,clamp(slick*1.31,0.,1.));
      }
      float contactShade=texture2D(tContact,(p+vec2(3520.,1760.))/5120.).r;
      diffuseColor.rgb *= surf * contactShade;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Warm light reflected by the ochre verge reaches the road even
        // under trees. Keep direct sun, headlamps and wet reflections intact.
        if((k==1. || k==6.) && rain<.5 && lowSun+night==0.)
          outgoingLight+=reflectedLight.indirectDiffuse*vec3(.10,.035,-.035);
        vec3 pool=vec3(0.);
        if(lowSun + night > .0) {
          pool=streetGround(gFloor.xy)*mix(.32,1.,night);
          outgoingLight+=diffuseColor.rgb*pool;
        }
        if(slick>0.) {
          // A sky lobe for all devices, even when a reflecting object falls
          // outside the viewport or the renderer is drawing a mirror.
          vec3 view=normalize(cameraPosition-vec3(p.x,gFloor.w,p.y));
          float fresnel=.06+.61*pow(1.-clamp(view.y,0.,1.),4.);
          float scatter=pow(clamp(dot(view,reflect(-tideSun,vec3(0.,1.,0.))),0.,1.),14.);
          vec3 glint=atmosphere*(fresnel+.47*scatter);
          outgoingLight+=slick*contactShade*(glint+pool*(.049+.12*fresnel));
        }
        #include <opaque_fragment>
        // The off-screen RGBA16F target can hold coverage above one. The
        // scene remains opaque on 8-bit displays and in the rear-view mirrors.
        if(slick>0.) gl_FragColor.a=1.+slick*contactShade;
      `,
        )
        .replace(
          '#include <fog_fragment>',
          `
        float aspectDistance=distance(cameraPosition,vec3(gFloor.x,gFloor.w,gFloor.y));
        float hint=smoothstep(89.,fogFar,aspectDistance);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.27*hint);
        float transition=smoothstep(.47*fogFar,.96*fogFar,aspectDistance);
        if(transition>0.) {
          vec3 farField=distantColor(gFloor.xy,aspectDistance);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(farField,1.)).rgb,transition);
        }
      `,
        )
  }
  return m
}

const key = (x: number, z: number) => x * 256 + z
interface Tile {
  x: number
  z: number
  start: number
  mesh?: THREE.Mesh
  last: number
}

function nearTile(tile: Tile, x: number, z: number, limit: number) {
  const dx = tile.x + TILE / 2 - x,
    dz = tile.z + TILE / 2 - z
  return dx * dx + dz * dz < limit
}

function releaseTile(tile: Tile) {
  if (!tile.mesh) return
  tile.mesh.removeFromParent()
  tile.mesh.geometry.dispose()
  tile.mesh = undefined
}

// surface.bin is gzip-compressed little-endian int16. Each tile starts with
// origin (east, south), vertex count and triangle count, followed by triples
// (local east × 20, local south × 20, surface kind) then counter-clockwise index triples.
export function groundTile(streets: Streets, src: Int16Array, start: number) {
  const east = src[start],
    south = src[start + 1],
    { height } = streets
  const count = src[start + 2],
    faces = src[start + 3]
  const pos = new Float32Array(count * 3),
    normals = new Float32Array(count * 3)
  const kind = new Uint8Array(count)
  let o = start + 4
  for (let i = 0; i < count; i++) {
    const x = east + src[o++] * 0.05,
      z = south + src[o++] * 0.05,
      k = src[o++]
    const y = height(x, z)
    pos[i * 3] = x
    pos[i * 3 + 1] = y + kerb(k)
    pos[i * 3 + 2] = z
    normals[i * 3] = (y - height(x + 2, z)) * 0.5
    normals[i * 3 + 1] = 1
    normals[i * 3 + 2] = (y - height(x, z + 2)) * 0.5
    kind[i] = k === 12 ? 11 : k
  }
  const indices = src.subarray(o, o + faces * 3)
  const tile = lowerKerbs(east, south, streetProfile(streets, pos, normals, kind, indices))
  sandTrail(streets, east, south, tile)
  hardstanding(streets, east, south, tile)
  applyTerraces(east, south, tile)
  return tile
}

export class Ground {
  root = new THREE.Group()
  private tiles = new Map<number, Tile>()
  private assets: Assets
  private mat: THREE.Material
  private tick = 0
  private previousX = NaN
  private previousZ = NaN
  constructor(assets: Assets, air: Air, plants: Planting[], maxTextureSize: number) {
    this.assets = assets
    this.mat = surfaceMaterial(assets.textures, assets.streets, air, plants, maxTextureSize)
    const buffer = assets.ground
    let i = 0
    while (i < buffer.length) {
      const x = buffer[i],
        z = buffer[i + 1]
      this.tiles.set(key(x / TILE, z / TILE), { x, z, start: i, last: 0 })
      i += 4 + (buffer[i + 2] + buffer[i + 3]) * 3
    }
    if (i !== buffer.length) throw Error('Incomplete terrain mesh')
  }
  private build(tile: Tile) {
    const data = groundTile(this.assets.streets, this.assets.ground, tile.start)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3))
    geometry.setAttribute('kind', new THREE.BufferAttribute(data.kind, 1))
    geometry.setAttribute('streetUV', new THREE.BufferAttribute(data.coords, 2))
    geometry.setIndex(new THREE.BufferAttribute(data.elements, 1))
    const mesh = new THREE.Mesh(geometry, this.mat)
    mesh.receiveShadow = true
    // The aerial transition still writes depth all the way to the tile edge.
    // Limit metadata even where alternating road edges would split every face.
    trimBatch(mesh, 48, { fixed: true })
    mesh.renderOrder = -3
    this.root.add(mesh)
    tile.mesh = mesh
  }
  update(x: number, z: number, radius: number) {
    this.tick++
    const limit = (radius + 114) ** 2
    const dx = x - this.previousX,
      dz = z - this.previousZ
    this.previousX = x
    this.previousZ = z
    // On a relocation, release the old surface before building the new one.
    if (dx * dx + dz * dz >= TILE ** 2) {
      for (const t of this.tiles.values()) {
        if (t.mesh && !nearTile(t, x, z, limit)) releaseTile(t)
      }
    }
    for (const t of this.tiles.values()) {
      const near = nearTile(t, x, z, limit)
      if (near) {
        t.last = this.tick
        if (!t.mesh) this.build(t)
      }
      if (t.mesh) {
        t.mesh.visible = near
        if (!near && this.tick - t.last > 96) releaseTile(t)
      }
    }
  }
}
