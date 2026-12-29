import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  RepeatWrapping,
  type MeshStandardMaterial,
} from 'three'
import { random } from '../math.ts'

// A seamless 36 cm sample of water on wax. RG stores the outward slope, so
// minification averages the surface back toward a flat panel. Allocate once,
// on the first wet close-up, and share it between the hood, shells and glass.
function slopeMap() {
  const size = 512,
    mask = size - 1,
    rand = random(137591)
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 1] = 128
    pixels[i + 3] = 255
  }
  for (let i = 0; i < 1780; i++) {
    const x = rand() * size,
      y = rand() * size
    const w = 0.9 + 5.2 * rand() ** 3.6
    const h = w * (0.93 + 0.26 * rand()) * (rand() < 0.07 ? 1.65 : 1)
    for (let v = Math.ceil(y - h); v <= y + h; v++) {
      const t = (v - y) / h
      for (let u = Math.ceil(x - w); u <= x + w; u++) {
        const s = (u - x) / w,
          r2 = s * s + t * t
        if (r2 >= 1) continue
        const k = 4 * ((v & mask) * size + (u & mask))
        // Joined beads share the higher dome. Leave a feathered meniscus
        // where the cap runs back into the clearcoat.
        const depth = Math.round(((255 * w) / 6.1) * (1 - r2))
        if (depth <= pixels[k + 2]) continue
        const rise = 124 * Math.min(1, (1 - r2) * 6) * (0.65 + 0.43 * r2)
        pixels[k] = Math.round(128 + s * rise)
        pixels[k + 1] = Math.round(128 + (t * rise * w) / h)
        pixels[k + 2] = depth
      }
    }
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}
let shared: DataTexture | undefined

// Work in body coordinates so there is no sliding as the car moves. Blend
// projections over curved shoulders, then transform the height gradient into
// the camera frame using the same surface derivatives as the mip footprint.
const drops = `
  uniform bool wetBody;
  uniform sampler2D tBeads;
  vec2 slopeAt(vec2 uv, vec2 dx, vec2 dy) {
    return (textureGrad(tBeads,uv/.36,dx/.36,dy/.36).rg - vec2(128./255.)) * 2.;
  }
  vec3 waterNormal(vec3 p,vec3 n,vec3 pos) {
    if (!wetBody) return n;
    vec3 dx=dFdx(p), dy=dFdy(p);
    vec3 viewX=dFdx(pos), viewY=dFdy(pos);
    float detail=1.-smoothstep(.0014,.0075,max(length(dx),length(dy)));
    if (detail<=0.) return n;
    vec3 w=abs(cross(dx,dy));
    w /= max(max(w.x,w.y),max(1e-12,w.z));
    w *= w;
    w *= w;
    w /= max(1e-8,w.x+w.y+w.z);
    vec3 slope=vec3(0.);
    slope.zy+=w.x*slopeAt(p.zy,dx.zy,dy.zy);
    slope.xz+=w.y*slopeAt(p.xz,dx.xz,dy.xz);
    slope.xy+=w.z*slopeAt(p.xy,dx.xy,dy.xy);
    vec3 a=cross(viewY,n), b=cross(n,viewX);
    float det=dot(viewX,a);
    vec3 g=dot(slope,dx)*a+dot(slope,dy)*b;
    return normalize(n + g*(1.12*detail*sign(det)/max(1e-11,abs(det))));
  }
`

// The driver, rival and cockpit use the same data texture. Invalidate
// its GPU upload once on context loss, retaining the pixels for restore.
export function releaseBeads() {
  shared?.dispose()
}

export function fitRain(enamel: MeshPhysicalMaterial, ...panes: MeshStandardMaterial[]) {
  const wetBody = { value: false },
    tBeads = { value: null as DataTexture | null }
  for (const material of [enamel, ...panes]) {
    const coat = material === enamel
    const previous = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer)
      Object.assign(shader.uniforms, { wetBody, tBeads })
      if (!coat) {
        shader.vertexShader =
          'varying vec3 bodyPoint;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbodyPoint=position;')
        shader.fragmentShader = 'varying vec3 bodyPoint;\n' + shader.fragmentShader
      }
      const anchor = coat ? '#include <clearcoat_normal_fragment_maps>' : '#include <normal_fragment_maps>'
      const normal = coat ? 'clearcoatNormal' : 'normal'
      shader.fragmentShader =
        drops +
        shader.fragmentShader.replace(
          anchor,
          anchor + '\n' + normal + '=waterNormal(bodyPoint,' + normal + ',-vViewPosition);',
        )
    }
    material.customProgramCacheKey = () => key + '-water'
  }
  return (enabled: boolean) => {
    wetBody.value = enabled
    if (enabled && !tBeads.value) tBeads.value = shared ??= slopeMap()
  }
}
