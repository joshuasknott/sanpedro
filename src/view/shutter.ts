import { axles } from '../car/body.ts'
import { Matrix4, Quaternion, Vector3, Vector4 } from 'three'
import type { Object3D, PerspectiveCamera } from 'three'
import { ease } from '../math.ts'

// Integrate a short exposure along each surface's projected displacement.
// No history texture is needed. The moving cars live in separate frames of
// reference and should never acquire the velocity of the road beneath them.
export class Shutter {
  private prior = new Matrix4()
  private position = new Vector3()
  private rotation = new Quaternion()
  private zoom = 0
  private armed = false
  private inverse = new Matrix4()
  readonly uniforms = {
    fromEye: { value: new Matrix4() },
    toBody: { value: new Matrix4() },
    toOpponent: { value: new Matrix4() },
    hasOpponent: { value: false },
    exposure: { value: 0 },
    // Steering basis in model space and metres of tyre traversed per exposure.
    wheelMotion: { value: new Vector3() },
    wheelLift: { value: new Vector4() },
  }

  reset() {
    this.armed = false
    this.uniforms.exposure.value = 0
  }

  // Call immediately after the main render, with up-to-date world matrices.
  frame(
    camera: PerspectiveCamera,
    body: Object3D,
    opponent: Object3D | undefined,
    dt: number,
    speed: number,
    boost: number,
    cut: boolean,
    steer = 0,
    travel?: readonly number[],
  ) {
    const u = this.uniforms
    const zoom = camera.projectionMatrix.elements[5]
    const stable =
      this.armed &&
      !cut &&
      dt > 0 &&
      dt < 0.09 &&
      Math.abs(this.rotation.dot(camera.quaternion)) > 0.996 &&
      Math.abs(zoom - this.zoom) < 0.06 * zoom &&
      camera.position.distanceToSquared(this.position) < (dt * 95 + 0.35) ** 2
    // At city speeds the road barely sweeps a pixel during this exposure.
    // Cull the whole pass there, then ease in to full exposure at 26 m/s.
    u.exposure.value = stable ? ease((Math.abs(speed) - 11) / 15) * Math.min(1.2, (0.007 + 0.004 * boost) / dt) : 0
    if (u.exposure.value > 0) {
      u.wheelMotion.value.set(Math.cos(steer), Math.sin(steer), speed * dt * u.exposure.value)
      if (travel) u.wheelLift.value.fromArray(travel)
      else u.wheelLift.value.set(0, 0, 0, 0)
      u.fromEye.value.multiplyMatrices(this.prior, camera.matrixWorld)
      u.toBody.value.multiplyMatrices(this.inverse.copy(body.matrixWorld).invert(), camera.matrixWorld)
      u.hasOpponent.value = !!opponent?.visible
      if (opponent?.visible)
        u.toOpponent.value.multiplyMatrices(this.inverse.copy(opponent.matrixWorld).invert(), camera.matrixWorld)
    }
    this.prior.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.position.copy(camera.position)
    this.rotation.copy(camera.quaternion)
    this.zoom = zoom
    this.armed = dt > 0
  }
}

export const shutterShader = `
  uniform mat4 fromEye, toBody, toOpponent;
  uniform bool hasOpponent;
  uniform float exposure;
  uniform vec3 wheelMotion;
  uniform vec4 wheelLift;

  bool insideCar(vec3 p) {
    // Exclude the road under the sill, except at a tyre's contact patch.
    if(any(greaterThanEqual(abs(p-vec3(0.,.73,0.)),vec3(1.07,.77,2.37))))return false;
    return p.y>.06 || (abs(p.x)>.58 && min(abs(p.z-(${axles[0].z})),abs(p.z-${axles[1].z}))<.33);
  }

  // A tracking camera freezes the body, but a spoke still sweeps out an
  // arc. Rotate that point around its sprung hub, then reproject into
  // the same colour buffer. Do not sample over near-side bodywork.
  vec3 rollWheel(vec3 p,vec3 view,vec3 center) {
    if(abs(p.x)<.58 || p.y>.76)return center;
    bool front=p.z<0.;
    vec3 axle=front ? vec3(${axles[0].halfTrack},${axles[0].radius},${axles[0].z})
                    : vec3(${axles[1].halfTrack},${axles[1].radius},${axles[1].z});
    vec2 lift=front ? wheelLift.xy : wheelLift.zw;
    vec3 pivot=vec3(sign(p.x)*axle.x,axle.y+(p.x<0.?lift.x:lift.y),axle.z);
    vec3 tangent=front ? vec3(wheelMotion.y,0.,wheelMotion.x) : vec3(0.,0.,1.);
    vec2 radius=vec2(p.y-pivot.y,dot(p-pivot,tangent));
    float rim=length(radius)/axle.y;
    if(rim>1. || rim<.07 || abs(dot((p-pivot).xz,tangent.zx*vec2(1.,-1.)))>.149)return center;
    mat3 eye=transpose(mat3(toBody));
    vec3 up=eye[1], along=eye*tangent;
    float sweep=wheelMotion.z/axle.y;
    float coverage=smoothstep(.8,3.,abs(sweep)*length(radius)/(-2.*view.z*lens.y*texel.y));
    if(coverage<.001)return center;
    vec3 sum=center;
    float weight=1.;
    float jitter=pattern(floor(gl_FragCoord.xy))-.5;
    for(int i=-6;i<=6;i++){
      if(i==0)continue;
      float t=(float(i)+.7*jitter)/13.;
      float a=t*sweep;
      vec2 turn=(cos(a)-1.)*radius+sin(a)*vec2(-radius.y,radius.x);
      vec3 tap=view+up*turn.x+along*turn.y;
      vec2 st=.5-.5*tap.xy/(tap.z*lens);
      float w=(1.-1.25*t*t)*(1.-smoothstep(.04,.145,abs(metres(st)+tap.z)));
      sum+=textureLod(colorBuffer,st,0.).rgb*w;
      weight+=w;
    }
    return mix(center,sum/weight,coverage*(1.-smoothstep(.84,1.,rim)));
  }
  vec3 exposeRoad(vec2 uv,float z,vec3 center) {
    if(exposure<=.001 || z>165.)return center;
    vec4 pos=vec4((uv*2.-1.)*lens*z,-z,1.);
    vec3 car=(toBody*pos).xyz;
    if(insideCar(car))return rollWheel(car,pos.xyz,center);
    // Suppress the dashboard, but keep the moving foreground of a low
    // exterior tracking shot. Do not project through the old eye plane.
    if(z<1.9 && insideCar(toBody[3].xyz))return center;
    vec4 prior=fromEye*pos;
    if(prior.w<=.01)return center;
    vec2 delta=((prior.xy/prior.w)*.5+.5-uv)*exposure;
    float span=length(delta/texel);
    if(span<.8 ||
       (hasOpponent && insideCar((toOpponent*pos).xyz)))return center;
    // Let wing mirrors, fences and tree trunks cut the streak short.
    float amplitude=min(1.,.012/(span*texel.y));
    vec2 stepUV=delta*(amplitude/7.);
    float jitter=pattern(floor(gl_FragCoord.xy))-.5;
    vec3 gather=center;
    float weight=1.;
    for(int i=-3;i<=3;i++){
      if(i==0)continue;
      float t=float(i)+.67*jitter;
      vec2 st=uv+stepUV*t;
      float depth=metres(st);
      float w=(1.-.032*t*t)*(1.-smoothstep(.06,.29,abs(depth-z)/z));
      gather+=textureLod(colorBuffer,st,0.).rgb*w;
      weight+=w;
    }
    return mix(center,gather/weight,smoothstep(.8,2.6,span));
  }
`
