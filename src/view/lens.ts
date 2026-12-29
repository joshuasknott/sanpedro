import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Vehicle } from '../game/physics.ts'
import { damp } from '../math.ts'
import { Shutter, shutterShader } from './shutter.ts'
import { commonSamples } from './samples.ts'
import { Glare } from './glare.ts'
import { wetPaving } from './wet.ts'
import { meter, defocus } from './aperture.ts'

const vertexShader = `
  varying vec2 screen;
  void main(){
    screen = uv;
    gl_Position=vec4(position.xy,0.,1.);
  }
`
const distanceShader = `
  uniform sampler2D sceneDepth;
  uniform vec2 planes;
  float metres(vec2 st){
    float d=textureLod(sceneDepth,st,0.).r;
    return planes.x / max(.0000001, (1.-d)+d*planes.y);
  }
`

// The visibility of the solar disc is shared by every pixel. Sample it once
// per vertex of the full-screen triangle, even when a tree hides half of it.
const finishVertex =
  distanceShader +
  meter +
  `
  uniform vec2 sunScreen;
  uniform float sunGain;
  varying vec2 screen;
  flat out float openSky;
  void main(){
    screen=uv;
    gl_Position=vec4(position.xy,0.,1.);
    #ifdef APERTURE
      focusDioptres=1./max(.32,subject());
    #endif
    openSky=0.;
    if(sunGain>0.){
      for(int i=0;i<5;i++){
        float a=float(i)*1.256637;
        vec2 spot=sunScreen+vec2(cos(a),sin(a))*.008;
        openSky+=smoothstep(90.,1250.,metres(spot))*.2;
      }
    }
  }
`

const depth =
  distanceShader +
  `
  uniform vec2 texel;
  uniform vec2 lens;
  varying vec2 screen;

  vec3 point(vec2 st) {
    float z=metres(st);
    return vec3((st*2.-1.)*lens*z,-z);
  }
  float pattern(vec2 p){
    return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));
  }
`

// Reconstruct a view-space surface from the nearest depth neighbours. A
// spiral probes cavities at a fixed physical size, so a curb and a roof
// overhang do not get the same thick, screen-space outline.
const ambient =
  depth +
  `
  uniform float density;
  void main(){
    vec2 st=(floor(screen/texel)+.5)*texel;
    vec3 p=point(st);
    float z=-p.z;
    if(z>108.){gl_FragColor=vec4(0.,1.,0.,1.);return;}
    // The spiral has faded out, but adjacent pixels still need the encoded depth.
    if(z>=102.){gl_FragColor=vec4(0.,sqrt(z/108.),0.,1.);return;}
    vec2 dx=vec2(texel.x,0.),dy=vec2(0.,texel.y);
    vec3 left=p-point(st-dx),right=point(st+dx)-p;
    vec3 bottom=p-point(st-dy),top=point(st+dy)-p;
    vec3 n=normalize(cross(abs(left.z)<abs(right.z)?left:right,abs(bottom.z)<abs(top.z)?bottom:top));
    float random=pattern(floor(gl_FragCoord.xy));
    float a=random*6.2831853;
    vec2 dir=vec2(cos(a),sin(a));
    mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
    float radius=clamp(.285+.089*z,.155,2.1);
    float scale=min(.19,radius/(2.*z*lens.y));
    float bias=.006+min(.043,z*.00092);
    float occlusion=0.;
    for(int i=0;i<16;i++){
      float t=(float(i)+.47+.43*random)*.0625;
      vec2 uv=st+dir*vec2(lens.y/lens.x,1.)*max(texel.y*1.82,t*t*scale);
      dir=rot*dir;
      vec3 offset=point(uv)-p;
      float d2=dot(offset,offset)+.000008;
      float facing=max(0.,(dot(n,offset)-bias)*inversesqrt(d2)-.045);
      float cutoff=1.-smoothstep(.19,1.,d2/(radius*radius));
      // Bias the same 16 samples towards small separations under tyres,
      // feet and joinery without widening the occlusion around whole walls.
      occlusion+=facing*cutoff*(1.3-.6*t);
    }
    float value=clamp(occlusion/16.*density,0.,.74)*(1.-smoothstep(45.,102.,z));
    gl_FragColor=vec4(value,sqrt(z/108.),0.,1.);
  }
`

const finish =
  depth +
  `
  flat in float openSky;
  uniform sampler2D colorBuffer;
  uniform sampler2D skyVisibility;
  uniform vec2 aoStep;
  uniform vec2 sunScreen;
  uniform float sunGain;
  uniform float evening;
  uniform sampler2D glareMap;
  uniform float glareStrength;
  ${shutterShader}
  float luma(vec3 c){return dot(c,vec3(.213,.715,.072));}

  ${wetPaving}
  ${defocus}
  vec3 readColor(vec2 p,float z){
    vec4 pixel=texture2D(colorBuffer,p);
    vec3 center=exposeRoad(p,z,pixel.rgb);
    if(traceRain){
      vec3 pos=vec3((p*2.-1.)*lens*z,-z);
      vec3 slope=cross(dFdx(pos),dFdy(pos));
      if(pixel.a>1.04 && z<75.)center=reflection(center,pos,slope,min(1.,pixel.a-1.));
    }

    return center;
  }
  void main(){
    vec2 uv=screen;
    float z=metres(uv);
    float ao=0.;
    if (z<105.) {
      // Keep all nine filtered samples in row order. Unroll for constant array indices.
      const vec2 offsets[9]=vec2[9](
        vec2(-1.,-1.),vec2(0.,-1.),vec2(1.,-1.),
        vec2(-1., 0.),vec2(0., 0.),vec2(1., 0.),
        vec2(-1., 1.),vec2(0., 1.),vec2(1., 1.)
      );
      vec2 taps[9];
      float peak=0.;
      #pragma unroll_loop_start
      for(int i=0;i<9;i++){
        taps[i]=textureLod(skyVisibility,uv+offsets[i]*aoStep,0.).rg;
        peak=max(peak,taps[i].r);
      }
      #pragma unroll_loop_end
      // A clear footprint has zero occlusion for every set of depth weights.
      if(peak>0.){
        float current=sqrt(z/108.);
        float wsum=.001;
        float edge,weight;
        #pragma unroll_loop_start
        for(int i=0;i<9;i++){
          edge=(current-taps[i].g)*190.;
          weight=1./(1.+edge*edge+.64*dot(offsets[i],offsets[i]));
          wsum+=weight;
          ao+=taps[i].r*weight;
        }
        #pragma unroll_loop_end
        ao/=wsum;
      }
    }
    vec3 source=readColor(uv,z);
    #ifdef APERTURE
      source=aperture(uv,z,source,ao);
    #endif
    vec3 col=source*(1.-ao*vec3(1.09,1.04,.95));
    if(glareStrength>0.)col+=texture2D(glareMap,uv).rgb*glareStrength;
    // Balance the cool reflected light in shade and warm the sunlit whites.
    float l=luma(col);
    col*=mix(vec3(.955,.995,1.038),vec3(1.027,1.008,.982),smoothstep(.015,.52,l));
    col=mix(col,vec3(l),.034);
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    vec3 outColor=gl_FragColor.rgb;
    // Sky and distant sea use radiance calibrated from the panoramas.
    outColor=mix(outColor,source,smoothstep(220.,1150.,z)*.75);
    if(sunGain>0. && openSky>0.){
      vec2 v=(uv-sunScreen)*vec2(lens.x/lens.y,1.);
      float d=dot(v,v);
      float air=(.055/(1.+6.*d)+.138*exp(-14.*d)+.07*exp(-45.*d));
      outColor+=vec3(1.,.69,.36)*openSky*air*sunGain*mix(.43,1.,evening);
    }
    // Soft optical roll-off with an elliptical vignette.
    vec2 p=(uv-.5)*vec2(1.36,1.11);
    float mask=smoothstep(.024,.82,dot(p,p));
    gl_FragColor.rgb=outColor*(1.-mask*.185);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(pattern(floor(gl_FragCoord.xy))-.5)*.0045;
  }
`

export class Lens {
  supported = false
  focus?: { x: number; y: number }
  private packedSamples = 0
  private halfSamples = { standard: 0, ultra: 0 }
  private renderer: THREE.WebGLRenderer
  private scene?: THREE.WebGLRenderTarget
  private ao?: THREE.WebGLRenderTarget
  get worldTarget() {
    return this.scene ?? null
  }
  private level = -1
  private sun = new THREE.Vector3()
  private q = new THREE.Quaternion()
  private glare = new Glare()
  private shutter = new Shutter()
  private boost = 0
  private uniforms = {
    ...this.glare.uniforms,
    ...this.shutter.uniforms,
    sceneDepth: { value: null as THREE.DepthTexture | null },
    colorBuffer: { value: null as THREE.Texture | null },
    skyVisibility: { value: null as THREE.Texture | null },
    lens: { value: new THREE.Vector2() },
    planes: { value: new THREE.Vector2() },
    texel: { value: new THREE.Vector2() },
    aoStep: { value: new THREE.Vector2() },
    density: { value: 2.69 },
    sunScreen: { value: new THREE.Vector2() },
    focusAt: { value: new THREE.Vector2() },
    sunGain: { value: 0 },
    evening: { value: 0 },
    traceRain: { value: false },
    worldUp: { value: new THREE.Vector3(0, 1, 0) },
  }
  private shade = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: ambient,
      uniforms: this.uniforms,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    }),
  )
  private glass = this.finalPass(false)
  private portrait?: FullScreenQuad

  private finalPass(focused: boolean) {
    return new FullScreenQuad(
      new THREE.ShaderMaterial({
        defines: focused ? { APERTURE: 1 } : {},
        vertexShader: finishVertex,
        fragmentShader: finish,
        uniforms: this.uniforms,
        depthWrite: false,
        depthTest: false,
      }),
    )
  }
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    this.detectFormats()
  }
  detectFormats() {
    this.supported = this.renderer.extensions.has('EXT_color_buffer_float')
    this.packedSamples = 0
    this.halfSamples = { standard: 0, ultra: 0 }
    if (!this.supported) return
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const counts = (type: number) =>
      gl.getInternalformatParameter(gl.RENDERBUFFER, type, gl.SAMPLES) as Int32Array | null
    const depth = counts(gl.DEPTH_COMPONENT24)
    const limit = this.renderer.capabilities.maxSamples
    this.packedSamples = commonSamples(counts(gl.R11F_G11F_B10F), depth, limit).standard
    this.halfSamples = commonSamples(counts(gl.RGBA16F), depth, limit)
  }
  release() {
    this.glare.release()
    this.shutter.reset()
    this.scene?.dispose()
    this.ao?.dispose()
    this.scene = this.ao = undefined
    this.level = -1
    this.uniforms.sceneDepth.value = this.uniforms.colorBuffer.value = this.uniforms.skyVisibility.value = null
  }
  private size(level: number, traceRain: boolean) {
    const { width: w, height: h } = this.renderer.domElement
    const enabled = level >= 2 && this.supported
    const packed = level < 4 && !traceRain && this.packedSamples > 0
    const format = packed ? THREE.RGBFormat : THREE.RGBAFormat
    this.uniforms.traceRain.value = traceRain
    if (
      enabled &&
      this.scene?.width === w &&
      this.scene?.height === h &&
      this.level >= 4 === level >= 4 &&
      this.scene.texture.format === format
    ) {
      this.level = level
      return
    }
    this.release()
    this.level = level
    if (!enabled) return
    // Wet pavement coverage requires a fourth channel on High and Ultra.
    // Auto at lower levels keeps compact HDR with sky and lamp reflections.
    const samples = level >= 4 ? this.halfSamples.ultra : packed ? this.packedSamples : this.halfSamples.standard
    const scale = level >= 4 ? 0.75 : 0.5
    const width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale))
    const scene = (this.scene = new THREE.WebGLRenderTarget(w, h, {
      depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
      type: packed ? THREE.UnsignedInt101111Type : THREE.HalfFloatType,
      format,
      depthBuffer: true,
      samples,
    }))
    const ao = (this.ao = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGFormat,
      depthBuffer: false,
    }))
    const u = this.uniforms
    u.colorBuffer.value = scene.texture
    u.sceneDepth.value = scene.depthTexture
    u.skyVisibility.value = ao.texture
    u.texel.value.set(1 / w, 1 / h)
    u.aoStep.value.set(1 / width, 1 / height)
  }

  render(
    world: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    sun: THREE.DirectionalLight,
    level: number,
    dusk: boolean,
    boosting: boolean,
    motion: number,
    reset: boolean,
    wet = false,
    subject?: Vehicle,
    body?: THREE.Object3D,
    rival?: THREE.Object3D,
    travel?: readonly number[],
  ) {
    const r = this.renderer
    // Temporary depth target on low presets at the player's current pixel
    // budget. Going back to the road releases it and restores their preset.
    const focus = this.supported && this.focus
    const targetLevel = focus ? Math.max(2, level) : level
    if (this.scene || targetLevel !== this.level) this.size(targetLevel, wet && level >= 3)
    if (!this.scene || !this.ao) {
      r.render(world, camera)
      return
    }
    const u = this.uniforms
    u.lens.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    u.planes.value.set(camera.near, camera.near / camera.far)
    u.evening.value = +dusk
    this.boost = reset ? 0 : damp(this.boost, +boosting, boosting ? 10 : 6, motion)
    this.sun
      .copy(sun.position)
      .sub(sun.target.position)
      .normalize()
      .applyQuaternion(this.q.copy(camera.quaternion).invert())
    if (u.traceRain.value) u.worldUp.value.set(0, 1, 0).applyQuaternion(this.q)
    const forward = -this.sun.z
    this.sun.applyMatrix4(camera.projectionMatrix)
    const p = u.sunScreen.value.set(0.5 + 0.5 * this.sun.x, 0.5 + 0.5 * this.sun.y)
    const margin = Math.min(p.x, p.y, 1 - p.x, 1 - p.y)
    u.sunGain.value =
      wet || sun.intensity < 1 ? 0 : forward > 0 ? THREE.MathUtils.smoothstep(margin, -0.057, 0.1) : 0
    r.setRenderTarget(this.scene)
    r.render(world, camera)
    if (level >= 3 && body && subject && !focus)
      this.shutter.frame(camera, body, rival, motion, subject.speed, this.boost, reset, subject.steer, travel)
    else this.shutter.reset()
    // The post passes overwrite their entire target with depth testing disabled.
    const autoClear = r.autoClear
    r.autoClear = false
    try {
      r.setRenderTarget(this.ao)
      this.shade.render(r)
      this.glare.render(r, this.scene, level, dusk, wet, u.sunGain.value)
      r.setRenderTarget(null)
      if (focus) {
        u.focusAt.value.set(focus.x, 1 - focus.y)
        this.portrait ??= this.finalPass(true)
        this.portrait.render(r)
      } else this.glass.render(r)
    } finally {
      r.autoClear = autoClear
    }
  }
}
