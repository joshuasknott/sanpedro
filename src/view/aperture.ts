// Photo mode only. Pick a single focal plane for the frame on the vertices of
// the full-screen triangle. A five-pixel median ignores an isolated railing,
// roadside twig or mixed depth sample right on the edge of the car.
export const meter = `
  #ifdef APERTURE
    uniform vec2 focusAt;
    uniform vec2 texel;
    flat out float focusDioptres;
    float subject(){
      vec2 dx=vec2(texel.x*1.75,0.),dy=vec2(0.,texel.y*1.75);
      float a=metres(focusAt-dx),b=metres(focusAt+dx);
      float c=metres(focusAt-dy),d=metres(focusAt+dy);
      float low=max(min(a,b),min(c,d));
      float high=min(max(a,b),max(c,d));
      return clamp(metres(focusAt),min(low,high),max(low,high));
    }
  #endif
`

// Gather in linear light, before the display curve, so sun glints can open
// into bright discs. The signed circle of confusion comes from the difference
// of reciprocal distances. Limit its diameter relative to the short edge on
// a phone. Do not drag a sharp subject into the background across a silhouette.
export const defocus = `
  #ifdef APERTURE
    flat in float focusDioptres;

    vec3 aperture(vec2 uv, float z, vec3 pixel, inout float occlusion) {
      float dimension = 1. / max(texel.x,texel.y);
      float scale = .062 * dimension * clamp(.445 / lens.y,.68,1.75);
      float defocus = (focusDioptres - 1. / max(.32,z)) * scale;
      float radius = min(.014 * dimension, abs(defocus) - .55);
      if(radius < .48) return pixel;

      // Rotate a low-discrepancy disc a little between sensor pixels. Do
      // the same on every frame, including the frame exported to the file.
      float seed = pattern(floor(gl_FragCoord.xy));
      float angle=seed*6.283185;
      vec2 dir=vec2(cos(angle),sin(angle));
      mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
      vec3 sum=pixel;
      float weight=1.;
      for (int i=0;i<44;i++) {
        float r=radius*sqrt((float(i)+.5)/44.);
        vec2 tap=uv+dir*texel*r;
        dir=rot*dir;
        float distanceToTap=max(.32,metres(tap));
        float circle=(focusDioptres-1./distanceToTap)*scale;
        float visible=smoothstep(-1.15,.55,abs(circle)-r);
        // A large foreground silhouette can obscure the background, but
        // an in-focus car must not tint a defocused building behind it.
        if(defocus>0.) visible*=smoothstep(-1.8,.82,circle);
        else visible*=1.-smoothstep(-.82,1.8,circle);
        // Some pixels return early above. The frame has a single mip
        // level, so avoid estimating derivatives across inactive neighbours.
        vec3 sampleColor=textureLod(colorBuffer,tap,0.).rgb;
        float w=visible*(1.+.48*smoothstep(.66,2.5,luma(sampleColor)));
        sum+=w*sampleColor;
        weight+=w;
      }
      float mixAmount=smoothstep(.48,1.65,radius);
      occlusion*=1.-.87*mixAmount;
      return mix(pixel,sum/weight,mixAmount);
    }
  #endif
`
