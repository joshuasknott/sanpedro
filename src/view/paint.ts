import * as THREE from 'three'
import type { Planting } from '../trees/planting.ts'
import type { Streets } from '../world/town.ts'
import type { Rig } from './rig.ts'
import { PassingLights } from '../urban/night.ts'
import { pixels, Reflectors } from './reflectors.ts'

// Add local parallax only to the glossy lobe. Three still handles the
// Fresnel response, rough paint, sun, sky and horizon in its normal PBR pass.
const nearby = `
  uniform sampler2D localSky;
  uniform vec4 skyOrigin;
  // Sun direction in plan, cloud cover, and the facade lighting level.
  uniform vec4 streetLight;
  uniform vec4 passingLamps[4];
  vec3 streetReflection(vec3 sky, vec3 ray, float roughness) {
    if (skyOrigin.w == 0. || roughness > .175 || ray.y < -.22) return sky;
    vec3 origin = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz - skyOrigin.xyz;
    vec2 place=origin.xz*skyOrigin.w;
    // Both racers share the driver's moving field. Fade to the distant sky
    // before the other car can reach the clamped edge of this texture.
    float local=1.-smoothstep(.33,.48,max(abs(place.x-.5),abs(place.y-.5)));
    if(local==0.) return sky;
    vec3 colour = vec3(0.);
    float clear = 1.;
    vec4 facade=vec4(0.);
    // Shorter intervals close to the car keep the apparent width of
    // overhanging crowns stable as the driver passes underneath.
    for(int i=0; i<13; i++) {
      float k = float(i);
      float t = 1.9 + k*(1.24 + .072*k);
      vec3 p = origin + t*ray;
      vec2 uv=p.xz*skyOrigin.w;
      if (max(abs(uv.x-.5),abs(uv.y-.5))>.5) break;
      vec4 sampleCell = texture2D(localSky,uv);
      if(sampleCell.a < .015) continue;
      vec3 cell = sampleCell.rgb / sampleCell.a;
      vec2 span = cell.rg * 63.75;
      float blur = .24 + t*.038;
      float cover = smoothstep(-blur,blur,min(p.y-span.x,span.y-p.y)) * sampleCell.a;
      cover *= 1.-smoothstep(18.,28.,t);
      float tree=smoothstep(.28,.61,cell.b);
      vec3 leaves = vec3(.034,.063,.028) * (1.95 - cell.b);
      colour+=clear*cover*tree*leaves;
      facade+=clear*cover*(1.-tree)*vec4(p.xz,p.y-span.x,1.);
      clear *= 1.-cover;
      if (clear < .035) break;
    }
    if (facade.w>.002) {
      // Keep the windows fixed in town coordinates when the field reloads.
      // Resolve one diffuse wall per ray, after accounting for intervening leaves.
      vec3 hit=facade.xyz/facade.w;
      vec2 world=hit.xy+skyOrigin.xz;
      float facing=clamp(.52-.68*dot(ray.xz,streetLight.xy),0.,1.);
      float sun=mix(facing,.46,streetLight.z);
      float night=smoothstep(.36,1.,streetLight.w);
      vec3 wall=mix(vec3(.32,.37,.43),vec3(1.09,1.01,.85),sun);
      wall=mix(wall,vec3(.135,.193,.30),night);
      float height=fract(hit.z/3.18);
      float band=smoothstep(.11,.36,height)*(1.-smoothstep(.62,.85,height));
      // Fade between facade orientations on glancing rays.
      vec2 bays=world/3.3;
      vec2 pane=1.-smoothstep(vec2(.16),vec2(.37),abs(fract(bays)-.5));
      float side=smoothstep(-.24,.24,abs(ray.x)-abs(ray.z));
      float glass=band*mix(pane.x,pane.y,side);
      vec2 lit=step(vec2(.61),fract(floor(bays)*.382+floor(hit.z/3.18)*.438));
      vec3 windows=vec3(.065,.115,.16)+streetLight.w*streetLight.w*mix(lit.x,lit.y,side)*vec3(3.6,1.68,.52);
      colour+=facade.w*mix(wall,windows,glass);
    }
    return mix(sky,colour+clear*sky,local*.86*smoothstep(-.22,.05,ray.y));
  }
`

// Four analytic area highlights, limited to the car materials. Attenuate
// by the solid angle of the fitting. No extra shadow or world draws.
const glints = `
  if(streetLight.w>0.) {
    vec3 nLamp=normal;
    #ifdef USE_CLEARCOAT
      nLamp=clearcoatNormal;
    #endif
    vec3 nWorld=inverseTransformDirection(nLamp,viewMatrix);
    vec3 surface=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec3 reflected=reflect(normalize(surface-cameraPosition),nWorld);
    for(int lamp=0;lamp<4;lamp++){
      vec4 head=passingLamps[lamp];
      if(head.w==0.) continue;
      vec3 delta=head.xyz-surface;
      float d2=max(1.,dot(delta,delta));
      vec3 direction=delta*inversesqrt(d2);
      float side=max(0.,dot(direction,nWorld));
      vec3 tint=head.w<0.?vec3(1.,.50,.20):vec3(1.,.82,.65);
      vec3 incident=tint*abs(head.w)*side/(1.+.018*d2);
      float error=max(0.,1.-dot(direction,reflected));
      float streak=1./(1.+error*(170.+1.6*d2));
      reflectedLight.directDiffuse+=incident*material.diffuseColor*.37;
      reflectedLight.directSpecular+=incident*(.035+streak*streak*3.5);
    }
  }
  #include <lights_fragment_end>
`

export class PaintReflections {
  private field?: Reflectors
  private rig: Rig
  private rival?: Rig['opponentCar']
  private light = { value: new THREE.Vector4() }
  private driver = new PassingLights()
  private other = new PassingLights()
  private source: string
  private map = { value: null as THREE.DataTexture | null }
  private bounds = { value: new THREE.Vector4(0, 0, 0, 0) }
  private streets: Streets
  private plants: readonly Planting[]

  constructor(rig: Rig, streets: Streets, plants: readonly Planting[]) {
    this.streets = streets
    this.plants = plants
    this.rig = rig
    this.source = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
      'return envMapColor.rgb * envMapIntensity;',
      'return streetReflection(envMapColor.rgb,reflectVec,roughness) * envMapIntensity;',
    )
    this.fit(this.driver, rig.car.enamel, rig.car.windows, rig.cockpit.enamel)
  }

  private fit(lamps: PassingLights, ...materials: THREE.MeshStandardMaterial[]) {
    for (const material of materials) {
      const previous = material.onBeforeCompile.bind(material)
      const key = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        previous(shader, renderer)
        shader.uniforms.localSky = this.map
        shader.uniforms.skyOrigin = this.bounds
        shader.uniforms.streetLight = this.light
        shader.uniforms.passingLamps = lamps
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <envmap_physical_pars_fragment>', nearby + this.source)
          .replace('#include <lights_fragment_end>', glints)
      }
      material.customProgramCacheKey = () => key + '-street-reflections'
    }
  }

  update(x: number, z: number, active: boolean, evening = 0, sun?: THREE.Vector3, wet = false) {
    const rival = this.rig.opponentCar
    if (rival && this.rival !== rival) {
      this.fit(this.other, rival.enamel, rival.windows)
      this.rival = rival
    }
    this.light.value.set(sun?.x ?? 0, sun?.z ?? 0, +wet, active ? evening : 0)
    if (!active) {
      this.bounds.value.w = 0
      return
    }
    if (evening > 0) {
      this.driver.update(this.streets, x, z, evening)
      if (rival?.root.visible) {
        const p = rival.root.position
        this.other.update(this.streets, p.x, p.z, evening)
      }
    }
    const field = (this.field ??= new Reflectors(this.streets, this.plants))
    if (field.move(x, z)) {
      const t = (this.map.value ??= new THREE.DataTexture(field.data, pixels, pixels))
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.needsUpdate = true
    }
    this.bounds.value.set(field.x, field.bottom, field.z, 2 / pixels)
  }

  release() {
    this.map.value?.dispose()
  }
}
