import { SunScissor } from './shadowScissor.ts'
import { rippleField, seaVS, seaFS } from './swell.ts'
import { columns as xs, edges as rows, waterline } from './waves.ts'
import { offshoreRange } from './offshore.ts'
import { trimSierra } from './sierra.ts'
import * as THREE from 'three'
import { TAU, clamp } from '../math.ts'
import type { Assets } from './assets.ts'
import { canvasTexture } from './batch.ts'
import { createRegion, installDistanceFade, type Air } from './region.ts'

export type Light = 'day' | 'evening' | 'night'
const haze = { day: 0xb3c6d1, evening: 0xead0b8, night: 0x28374f }
const stormHaze = { day: 0x8797a3, evening: 0xa6958c, night: 0x202c3e }
const sunVector = {
  day: new THREE.Vector3(-0.55, 0.74, 0.41).normalize(),
  night: new THREE.Vector3(0.79, 0.285, 0.55).normalize(),
  evening: new THREE.Vector3(-0.84, 0.221, 0.485).normalize(),
}

const skyVS = `
  varying vec3 ray;
  void main(){
    ray = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`
const skyFS = `
  varying vec3 ray;
  uniform sampler2D atlas;
  uniform vec3 sun;
  uniform float evening;
  uniform float night;
  uniform float rain;
  uniform vec3 air;
  void main(){
    vec3 d = normalize(ray);
    float a = atan(d.x,-d.z)-atan(sun.x,-sun.z);
    float e = asin(clamp(d.y,-1.,1.));
    // Place the photographed solar disc on the directional light. Preserve
    // the cloud scale down to the horizon, including its reflection.
    vec2 st = vec2(mix(mix(.599,.6372,evening),.468,rain) + a / 6.283185, .5 + e / 3.1415927);
    vec2 ddx = dFdx(st), ddy = dFdy(st);
    // Keep the panorama sharp at the -pi/+pi seam.
    ddx.x -= round(ddx.x); ddy.x -= round(ddy.x);
    vec3 col = textureGrad(atlas,st,ddx,ddy).rgb;
    float nearHorizon=1.-smoothstep(.08,.8,e);
    if(rain>.5){
      // The low break in the cloud bank catches the last light. At night
      // only the horizon above the town carries the glow of street lamps.
      float glow=pow(max(0.,dot(normalize(sun.xz),d.xz)),6.)*nearHorizon;
      vec3 cool=vec3(.59,.75,.92);
      vec3 dusk=mix(vec3(.50,.56,.68),vec3(1.26,.78,.55),glow);
      col*=mix(cool,dusk,evening);
      col+=vec3(.14,.05,.015)*evening*glow;
      if(night>.5){
        col=col*vec3(.026,.038,.068)+vec3(.004,.006,.012);
        col+=vec3(.036,.012,.003)*smoothstep(-.48,.6,-d.z)*(1.-smoothstep(.01,.31,d.y));
      }
      col=mix(col,air,(1.-smoothstep(-.014,.13,d.y))*.73);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
      return;
    }
    vec3 amber=col*mix(vec3(1.04,.88,.98),vec3(1.29,.73,.50),nearHorizon);
    amber+=vec3(.18,.056,.019)*nearHorizon;
    col = mix(col * vec3(.95,1.04,1.08),amber,evening);
    float h = clamp(1.-max(0.,d.y)*9.,0.,1.);
    col = mix(col,air,h*h*.74);
    float s = max(0.,dot(d,sun));
    col += vec3(1.,.86,.69)*(pow(s,24.)*.12 + pow(s,380.)*.34 + pow(s,7700.)*.9);
    col += evening*vec3(.27,.106,.018)*pow(s,12.);
    if(night>.5){
      // Moisture above the coastal plain catches the town's amber glow.
      vec3 overhead=mix(vec3(.018,.039,.092),vec3(.0026,.0065,.022),smoothstep(.03,.65,d.y));
      float clouds=smoothstep(.09,.85,dot(textureGrad(atlas,st,ddx,ddy).rgb,vec3(.289,.589,.122)));
      col=overhead + clouds*vec3(.009,.011,.020);
      vec2 at=vec2(a*95.,d.y*120.);
      vec2 k=floor(at);
      vec2 rnd=fract(sin(vec2(dot(k,vec2(43.31,37.111)),dot(k,vec2(7.39,39.79))))*2155.);
      float star=smoothstep(.966,1.,rnd.y)*(1.-smoothstep(.01,.15,length(fract(at)-(.20+rnd*.6))));
      float city=smoothstep(-.6,.5,-d.z);
      vec3 edge=air+vec3(.112,.033,.005)*city;
      col=mix(edge,col,smoothstep(-.028,.26,d.y));
      col+=vec3(.36,.46,.65)*star*smoothstep(.07,.3,d.y)*(1.-clouds*.64);
      vec3 silver=vec3(.62,.79,1.);
      float moon=length(sun-d);
      float pixel=max(.0004,fwidth(moon));
      col += silver*(.053*pow(s,30.)+.13*pow(s,740.)+1.74*(1.-smoothstep(.009-pixel,.009+pixel,moon)));
    }
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }
`

const spokes = 450

function mountainGeometry(heights: Uint16Array) {
  const p = [],
    indices = []
  const rounds = 46
  for (let j = 0; j < rounds; j++) {
    const ring = Math.round((j * 91) / (rounds - 1))
    const r = 900 * Math.pow(19000 / 900, ring / 91)
    for (let i = 0; i < spokes; i++) {
      const t = (i * TAU) / spokes
      const index = j * spokes + i
      const h = heights[index]
      p.push(
        Math.sin(t) * r,
        h * (1 + 0.057 * clamp((r - 4500) / 3600)) - 8 - 180 * (1 - clamp((r - 4200) / 2550)),
        -Math.cos(t) * r,
      )
      if (j > 0) {
        const b = j * spokes + ((i + 1) % spokes)
        indices.push(index - spokes, b, b - spokes, index - spokes, index, b)
      }
    }
  }
  const m = new THREE.BufferGeometry()
  m.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  m.setIndex(indices)
  m.computeVertexNormals()
  return m
}

const mountainVS = `
  uniform vec3 sun;
  uniform vec3 air;
  uniform float evening;
  uniform float night;
  uniform float rain;
  varying vec3 tint;
  varying vec2 sampleAt;
  void main(){
    float d = distance(cameraPosition,position);
    float light = clamp(dot(normal * sign(normal.y),sun)*.94+.15,.0,1.);
    vec3 granite = mix(vec3(.072,.10,.103),vec3(.25,.24,.21),smoothstep(500.,1400.,position.y));
    vec3 base = granite * (.54 + .64 * light);
    base *= mix(vec3(.92,.98,1.17),vec3(1.65,1.,.86),evening);
    vec3 blue = mix(vec3(.175,.272,.366),vec3(.34,.196,.165),evening);
    float optical = 1.-exp(-d*.000105);
    tint = mix(base,blue,optical*.88);
    tint*=mix(vec3(1.),vec3(.026,.062,.132),night);
    tint = mix(tint, air, clamp(.29 + .70 * smoothstep(7800.,20000.,d) + .63*(1.-smoothstep(0.,580.,position.y)),.0,1.));
    tint=mix(tint,air,rain*(.20+.61*smoothstep(2000.,15500.,d)));
    sampleAt = position.xz * .0013;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const mountainFS = `
  varying vec3 tint;
  varying vec2 sampleAt;
  uniform sampler2D grain;
  void main(){
    gl_FragColor=vec4(tint * (.969 + texture2D(grain,sampleAt).r*.22),1.);
    #include <colorspace_fragment>
  }
`

export function seaMesh(streets: Assets['streets'], material: THREE.ShaderMaterial) {
  const p: number[] = [],
    edge: number[] = [],
    triangles: number[] = []
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]
    const line = waterline(streets, x)
    for (let j = 0; j < rows.length; j++) {
      p.push(x, 0, line + rows[j])
      edge.push(rows[j])
      if (i && j) {
        const b = p.length / 3 - 1,
          a = b - rows.length
        triangles.push(a - 1, a, b, b, b - 1, a - 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1))
  g.setIndex(triangles)
  const mesh = new THREE.Mesh(g, material)
  const position = g.getAttribute('position')
  // seaVS moves only y. Even summing all unattenuated amplitudes gives
  // .143 +/- (.13 + .049 + .059 + .043 + .083) = [-.221, .507] metres.
  const columns = xs.map((_, i) => ({
    x: position.getX(i * rows.length),
    near: position.getZ(i * rows.length),
  }))
  const clip = new THREE.Matrix4(),
    frustum = new THREE.Frustum()
  function outside(i: number, row: number) {
    const a = columns[i],
      b = columns[i + 1]
    // The shore is oblique, especially at the east horizon. Test the
    // extreme corner on each column against the same plane. A strip is
    // safe to omit only if one plane excludes its entire convex hull.
    for (let j = 0; j < 4; j++) {
      const plane = frustum.planes[j]
      const { x, y, z } = plane.normal
      const limit = -plane.constant - y * (y < 0 ? -0.221 : 0.507) - 0.1
      if (
        x * a.x + z * (z < 0 ? a.near : position.getZ(i * rows.length + row)) < limit &&
        x * b.x + z * (z < 0 ? b.near : position.getZ((i + 1) * rows.length + row)) < limit
      )
        return true
    }
    return false
  }
  // seaVS uses world positions directly. Recompute for every mirror and
  // main pass. Leave depth clipping to the GPU (low precision at 24.5 km).
  mesh.frustumCulled = false
  const selectRange = offshoreRange(g, outside)
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    selectRange(camera.id)
  }
  return mesh
}

export class Horizon {
  readonly air: Air
  readonly sun = new THREE.DirectionalLight()
  readonly hemi = new THREE.HemisphereLight()
  readonly fog = new THREE.Fog(haze.day, 65, 570)
  private scissor = new SunScissor(this.sun.shadow)
  private shadowRight = new THREE.Vector3()
  private shadowUp = new THREE.Vector3()
  private sky: THREE.Mesh
  private uniforms = {
    sun: { value: sunVector.day.clone() },
    clock: { value: 0 },
    air: { value: new THREE.Color(haze.day) },
    evening: { value: 0 },
    night: { value: 0 },
    rain: { value: 0 },
    atlas: { value: null as THREE.Texture | null },
    ripple: { value: rippleField() },
    foamTex: { value: null as THREE.Texture | null },
    grain: { value: null as THREE.Texture | null },
  }
  private scene: THREE.Scene
  private assets: Assets
  private reflections: Partial<Record<'day' | 'evening' | 'rain', THREE.Texture>> = {}
  light: Light = 'day'
  wet = false
  constructor(scene: THREE.Scene, assets: Assets) {
    installDistanceFade()
    this.assets = assets
    this.scene = scene
    const uniforms = this.uniforms
    this.air = {
      tideClock: uniforms.clock,
      tideSun: uniforms.sun,
      tideSlope: uniforms.ripple,
      atmosphere: uniforms.air,
      lowSun: uniforms.evening,
      night: uniforms.night,
      rain: uniforms.rain,
      tRegion: new THREE.Uniform(assets.textures.region),
      tTown: new THREE.Uniform(assets.textures.ortho),
    }
    scene.add(createRegion(assets, this.air))
    uniforms.grain.value = assets.textures.worn
    uniforms.foamTex.value = assets.textures.foam
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(21500, 48, 24),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: skyVS,
        fragmentShader: skyFS,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    this.sky.renderOrder = 10
    this.sky.frustumCulled = false
    const mountains = new THREE.Mesh(
      mountainGeometry(assets.sierra),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: mountainVS,
        fragmentShader: mountainFS,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    )
    const water = seaMesh(
      assets.streets,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: seaVS,
        fragmentShader: seaFS,
        // Keep water in the opaque depth pass after the beach. Only the
        // advancing wash blends over the lit sand already in the buffer.
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    )
    trimSierra(mountains, spokes)
    mountains.renderOrder = 6
    water.renderOrder = 5
    scene.fog = this.fog
    this.sun.castShadow = true
    this.sun.shadow.camera = new THREE.OrthographicCamera(-43, 43, 43, -43, 1, 250)
    this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.bias = -0.000079
    scene.add(this.sky, mountains, water, this.hemi, this.sun, this.sun.target)
    this.setLight('day')
  }
  private reflection(key: 'day' | 'evening' | 'rain') {
    const evening = key === 'evening'
    // A compact environment probe for glass and clear coat. The lower hemisphere
    // is asphalt, roofs and the silhouette of a Mediterranean street.
    const { ctx, texture } = canvasTexture(1024, 512)
    ctx.drawImage(
      this.assets.textures[key === 'rain' ? 'showers' : evening ? 'evening' : 'sky'].image as CanvasImageSource,
      0,
      0,
      1024,
      512,
    )
    ctx.fillStyle = evening ? '#776457' : '#6d7375'
    ctx.fillRect(0, 256, 1024, 256)
    for (let i = 0; i < 1024; i += 29) {
      const h = 12 + Math.abs(Math.sin(i * 32.84)) * 58
      if (i % 8 < 2) continue
      ctx.fillStyle = i % 3 ? '#dad4be' : '#363e44'
      ctx.fillRect(i, 258 - h, 30, h)
      ctx.fillStyle = '#303945'
      for (let j = 0; j < 3; j++) ctx.fillRect(i + 3, 266 - h + j * 14, 19, 7)
    }
    texture.mapping = THREE.EquirectangularReflectionMapping
    return texture
  }
  releaseGraphics() {
    this.uniforms.atlas.value?.dispose()
    for (const map of Object.values(this.reflections)) map.dispose()
  }
  setLight(mode: Light, wet = false) {
    const dusk = mode === 'evening',
      night = mode === 'night'
    this.light = mode
    this.wet = wet
    this.uniforms.rain.value = +wet
    this.uniforms.sun.value.copy(sunVector[mode])
    this.shadowRight.crossVectors(this.sun.shadow.camera.up, sunVector[mode]).normalize()
    this.shadowUp.crossVectors(sunVector[mode], this.shadowRight)
    this.uniforms.evening.value = +dusk
    this.uniforms.night.value = +night
    this.uniforms.air.value.setHex((wet ? stormHaze : haze)[mode])
    // Day and night sample the same panorama. Release a previous GPU atlas
    // only when it changes, keeping its source image available for reuse.
    const atlas = wet
      ? this.assets.textures.showers
      : dusk
        ? this.assets.textures.evening
        : this.assets.textures.sky
    if (this.uniforms.atlas.value !== atlas) {
      this.uniforms.atlas.value?.dispose()
      this.uniforms.atlas.value = atlas
    }
    this.fog.color.copy(this.uniforms.air.value)
    if (wet) {
      // Cloud cover shifts some direct light into diffuse skylight.
      this.scene.environmentIntensity = night ? 0.14 : dusk ? 0.6 : 0.84
      this.sun.color.setHex(night ? 0x96adcf : dusk ? 0xffc59d : 0xeeeef3)
      this.sun.intensity = night ? 0.35 : dusk ? 1.06 : 0.69
      this.hemi.color.setHex(night ? 0x9faedb : dusk ? 0xc6ccdf : 0xd2e0ef)
      this.hemi.groundColor.setHex(night ? 0xc9957e : dusk ? 0xb49281 : 0xb8b1ac)
      this.hemi.intensity = night ? 0.48 : dusk ? 1.33 : 2.1
      return
    }
    // Keep the sky fill cool but leave detail in shaded asphalt and foliage.
    // The lens already warms highlights on sunlit plaster.
    this.scene.environmentIntensity = night ? 0.15 : dusk ? 0.72 : 0.89
    this.sun.color.setHex(night ? 0x94b6ff : dusk ? 0xffc483 : 0xfff4e5)
    this.sun.intensity = night ? 0.78 : dusk ? 4.2 : 4.48
    this.hemi.color.setHex(night ? 0xa7c3fa : dusk ? 0xbbcff2 : 0xd4e6fd)
    this.hemi.groundColor.setHex(night ? 0xdca484 : dusk ? 0xc69e87 : 0xdfcfb9)
    this.hemi.intensity = night ? 0.4 : dusk ? 1.03 : 1.32
  }
  update(cam: THREE.Camera, time: number, range: number, reflections: boolean, fullShadow = false) {
    // Both the rear-view mirrors and the villa water reuse the previous shadow map.
    this.scissor.view = fullShadow ? undefined : cam
    // Build compact reflection probes only when first used. Retain their
    // filtered versions across quick trips to the menu and lighting changes.
    const key = this.wet ? 'rain' : this.light === 'evening' ? 'evening' : 'day'
    this.scene.environment = reflections ? (this.reflections[key] ??= this.reflection(key)) : null
    this.sky.position.copy(cam.position)
    this.uniforms.clock.value = time
    this.fog.far = range
    this.fog.near = this.wet ? Math.min(12, range * 0.035) : Math.min(30, range * 0.11)
    const t = this.sun.target.position.copy(cam.position)
    t.y = this.assets.streets.height(t.x, t.z)
    if (this.sun.castShadow) {
      // Snap in the shadow camera's plane. Rounding world XYZ still moves
      // static scenery by fractional texels under an oblique sun.
      const shadow = this.sun.shadow
      const texel = (shadow.camera.right - shadow.camera.left) / shadow.mapSize.x
      const x = t.dot(this.shadowRight)
      const y = t.dot(this.shadowUp)
      t.addScaledVector(this.shadowRight, Math.round(x / texel) * texel - x)
      t.addScaledVector(this.shadowUp, Math.round(y / texel) * texel - y)
      // PCF radius is in texels. Limit the footprint at grazing angles,
      // where both filtering and normal offset stretch along the street.
      const low = this.light !== 'day'
      const radius = this.wet ? 0.084 : low ? 0.05 : 0.06
      shadow.radius = clamp(radius / texel, this.wet ? 1.45 : 1.1, this.wet ? 2.35 : 2.05)
      shadow.normalBias = clamp(0.6 * texel, 0.02, 0.028) * (low ? 0.85 : 1)
    }
    this.sun.position.copy(t).addScaledVector(this.uniforms.sun.value, 122)
  }
}
