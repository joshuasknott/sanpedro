// Trace only the nearby patches tagged by the ground material. A rough
// sky reflection is already present if a ray leaves the screen or misses.
export const wetPaving = `
  uniform bool traceRain;
  uniform vec3 worldUp;
  vec3 reflection(vec3 base,vec3 origin,vec3 slope,float amount){
    float weight=amount*(1.-smoothstep(32.,75.,-origin.z));
    if(weight<.045)return base;
    vec3 up=worldUp;
    float length2=dot(slope,slope);
    if(length2>1.e-18){
      vec3 n=slope*inversesqrt(length2);
      // Reject derivatives across silhouettes, including the car's wheels.
      float confidence=smoothstep(.988,.999,dot(n,up));
      up=normalize(mix(up,n,.62*confidence));
    }
    vec3 ray=reflect(normalize(origin),up);
    float incidence=dot(up,ray);
    weight*=smoothstep(.038,.065,incidence);
    if(weight<.012||ray.z>-.08)return base;
    float gap=.04-.016*origin.z;
    float t=.20-.018*origin.z;
    float last=0.;
    vec3 start=origin+up*.048;
    for(int i=0;i<12;i++){
      vec3 test=start+ray*t;
      vec2 uv=.5-.5*test.xy/(test.z*lens);
      vec2 edge=min(uv,1.-uv);
      if(min(edge.x,edge.y)<.003)break;
      float delta=-test.z-metres(uv);
      if(delta>=0.){
        float hi=t;
        // A thin silhouette should not smear across everything behind it.
        for(int j=0;j<4;j++){
          float mid=(last+hi)*.5;
          vec3 q=start+ray*mid;
          vec2 st=.5-.5*q.xy/(q.z*lens);
          if(-q.z>=metres(st))hi=mid;
          else last=mid;
        }
        test=start+ray*hi;
        uv=.5-.5*test.xy/(test.z*lens);
        delta=-test.z-metres(uv);
        float visibility=1.-smoothstep(gap+.17*hi,gap+.17*hi+1.65,delta);
        visibility*=smoothstep(.005,.068,min(edge.x,edge.y));
        visibility*=1.-smoothstep(19.,66.,hi);
        if(visibility<.02)break;
        // Blur the returned radiance along the direction to the object.
        // Rougher tracks scatter the highlight more than deeper pools do.
        vec2 spread=normalize(uv-screen+vec2(.00001))*texel;
        spread*=min(3.2,.4+hi*.062)*(1.7-amount);
        vec4 sampleA=textureLod(colorBuffer,uv,0.);
        if(sampleA.a>1.03)break;
        vec3 glow=sampleA.rgb*.5;
        glow+=.25*(textureLod(colorBuffer,uv+spread,0.).rgb+
                    textureLod(colorBuffer,uv-spread,0.).rgb);
        float fresnel=.089+.65*pow(1.-clamp(incidence,0.,1.),3.4);
        float blend=weight*visibility;
        // Replace part of the fallback so dark silhouettes also reflect.
        return base*(1.-blend*(.39+.51*fresnel))+
          min(glow,vec3(4.))*blend*fresnel;
      }
      last=t;
      t=t*1.52+.074;
    }
    return base;
  }
`
