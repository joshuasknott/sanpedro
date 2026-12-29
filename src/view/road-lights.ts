import { Matrix4, Vector3, type Object3D } from 'three'
import type { Vehicle } from '../game/physics.ts'

// Pose in the road frame rather than the spring-mounted shell. The driver's
// camera may hide the shell while both pairs of lights are still on.
export class RoadLight {
  readonly local = new Matrix4()
  readonly power = new Vector3()

  set(root: Object3D | undefined, car: Pick<Vehicle, 'gear' | 'braking'> | undefined, lit: boolean) {
    if (!root || !car) {
      this.power.setScalar(0)
      return
    }
    this.power.set((lit ? 0.26 : 0) + (car.braking ? 1.24 : 0), lit ? 1 : 0, car.gear === -1 ? 1 : 0)
    if (this.power.lengthSq()) this.local.compose(root.position, root.quaternion, root.scale).invert()
  }
}

export class RoadLights {
  readonly driver = new RoadLight()
  readonly rival = new RoadLight()
  readonly uniforms = {
    toDriver: { value: this.driver.local },
    toRival: { value: this.rival.local },
    driverLamp: { value: this.driver.power },
    rivalLamp: { value: this.rival.power },
  }
}

// The short reflection of a lamp can fall on the road even if the lamp
// itself is outside the frame. Intersect the virtual light-to-eye segment
// with the local road plane, broadening the footprint at grazing angles.
// The two lamps remain distinct under braking, even on the lower presets.
export const roadLightShader = `
  uniform mat4 toDriver, toRival;
  uniform vec3 driverLamp, rivalLamp;
  float lampLobe(vec2 source, vec3 p, vec3 eye, float h, float water, float width, float body) {
    vec2 delta=p.xz-source;
    float d2=dot(delta,delta);
    float light=body/(.52+d2*(1.2+.18*d2));
    if(water<.03 || eye.y<=0.)return light;
    vec2 span=eye.xz-source;
    float span2=dot(span,span);
    vec2 dir=span*inversesqrt(max(.01,span2));
    vec2 spec=delta-span*(h/(h+eye.y));
    float longitudinal=dot(dir,spec);
    float lateral=dot(spec,vec2(-dir.y,dir.x));
    float d=sqrt(d2);
    float across=lateral/(width+.045*d);
    float along=longitudinal/(.22+.29*d+min(.74,.025*span2));
    float gloss=1./(1.+across*across+along*along);
    return light+water*gloss*gloss/(1.+.14*d2)*smoothstep(.02,.6,span2);
  }
  vec3 roadLight(vec3 world,mat4 local,vec3 power,vec3 albedo,float water) {
    if(dot(power,power)==0.)return vec3(0.);
    vec3 p=(local*vec4(world,1.)).xyz;
    float radius=dot(p,p);
    if(radius>=81. || abs(p.z)<2.02 || abs(p.y)>.54)return vec3(0.);
    bool rear=p.z>0.;
    if((!rear && power.y==0.) || (rear && power.x+power.z==0.))return vec3(0.);
    vec3 eye=(local*vec4(cameraPosition,1.)).xyz;
    float cover=smoothstep(2.02,2.52,abs(p.z))*(1.-smoothstep(45.,81.,radius))*
      (1.-smoothstep(.18,.54,abs(p.y)));
    float h=rear?.66:.54;
    float z=rear?2.13:-2.11;
    float width=rear?.161:.132;
    float diffuse=dot(albedo,vec3(.28,.56,.16))*(rear?.64:.28);
    float l=lampLobe(vec2(.68,z),p,eye,h,water,width,diffuse)
          +lampLobe(vec2(-.68,z),p,eye,h,water,width,diffuse);
    vec3 hue=rear ? vec3(1.,.009,.004)*power.x+vec3(1.,.88,.68)*.54*power.z
                  : vec3(1.,.864,.615)*1.26*power.y;
    return hue*cover*l;
  }
`
