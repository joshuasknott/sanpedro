import * as THREE from 'three'
import type { Planting } from '../trees/planting.ts'
import type { Streets } from '../world/town.ts'
import type { Rig } from './rig.ts'
import { pixels, Reflectors } from './reflectors.ts'

// Add local parallax only to the glossy lobe. Three still handles the
// Fresnel response, rough paint, sun, sky and horizon in its normal PBR pass.
const nearby = `
  uniform sampler2D localSky;
  uniform vec4 skyOrigin;
  vec3 streetReflection(vec3 sky, vec3 ray, float roughness) {
    if (skyOrigin.w == 0. || roughness > .175 || ray.y < -.22) return sky;
    vec3 origin = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz - skyOrigin.xyz;
    vec3 colour = vec3(0.);
    float clear = 1.;
    // Shorter intervals close to the car keep the apparent width of
    // overhanging crowns stable as the driver passes underneath.
    for(int i=0; i<13; i++) {
      float k = float(i);
      float t = 1.9 + k*(1.24 + .072*k);
      vec3 p = origin + t*ray;
      vec4 sampleCell = texture2D(localSky,p.xz*skyOrigin.w);
      if(sampleCell.a < .015) continue;
      vec3 cell = sampleCell.rgb / sampleCell.a;
      vec2 span = cell.rg * 63.75;
      float blur = .24 + t*.038;
      float cover = smoothstep(-blur,blur,min(p.y-span.x,span.y-p.y)) * sampleCell.a;
      cover *= 1.-smoothstep(18.,28.,t);
      float floorY = fract((p.y-span.x) / 3.18);
      float band = smoothstep(.07,.34, floorY) * (1.-smoothstep(.61,.93,floorY));
      float aspect = .66 + .32*ray.x;
      vec3 wall = vec3(.93,.89,.78) * aspect * (1.-band*.58);
      vec3 leaves = vec3(.029,.062,.022) * (1.95 - cell.b);
      vec3 reflected = mix(wall,leaves,smoothstep(.28,.61,cell.b));
      colour += clear*cover*reflected;
      clear *= 1.-cover;
      if (clear < .035) break;
    }
    return mix(sky,colour+clear*sky,.86*smoothstep(-.22,.05,ray.y));
  }
`

export class PaintReflections {
  private field?: Reflectors
  private map = { value: null as THREE.DataTexture | null }
  private bounds = { value: new THREE.Vector4(0, 0, 0, 0) }
  private streets: Streets
  private plants: readonly Planting[]

  constructor(rig: Rig, streets: Streets, plants: readonly Planting[]) {
    this.streets = streets
    this.plants = plants
    const source = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
      'return envMapColor.rgb * envMapIntensity;',
      'return streetReflection(envMapColor.rgb,reflectVec,roughness) * envMapIntensity;',
    )
    for (const material of [rig.car.enamel, rig.car.windows, rig.cockpit.enamel]) {
      const previous = material.onBeforeCompile.bind(material)
      const key = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        previous(shader, renderer)
        shader.uniforms.localSky = this.map
        shader.uniforms.skyOrigin = this.bounds
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <envmap_physical_pars_fragment>',
          nearby + source,
        )
      }
      material.customProgramCacheKey = () => key + '-street-reflections'
    }
  }

  update(x: number, z: number, active: boolean) {
    if (!active) {
      this.bounds.value.w = 0
      return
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
