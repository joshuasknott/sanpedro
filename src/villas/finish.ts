// Both batches use the same metre coordinates. In particular, changing the
// number of windows or splitting an entrance bay doesn't restart the plaster.
export const finishVertex = `
  varying vec2 vFinish;
  vec2 finishPlane(vec3 p, vec3 n) {
    return abs(n.y) > .55 ? p.xz : vec2(dot(p.xz, vec2(n.z, -n.x)), p.y);
  }
`

export const finishFragment = `
  varying vec2 vFinish;
  uniform sampler2D stucco;

  // Aggregate at 3 mm/texel. A second, vertically stretched scale breaks
  // the repeat and carries the tide mark left by splashback and watering.
  vec3 limewash(vec2 dx, vec2 dy, float rise) {
    vec2 streak = vec2(.181, .075);
    float fines = textureGrad(stucco, vFinish * .64, dx * .64, dy * .64).r - .32;
    float wash = textureGrad(stucco, vFinish * streak, dx * streak, dy * streak).r - .32;
    float grain = clamp(.995 + fines * .93 + wash * .72, .77, 1.11);
    float soil = clamp(.49 - 4.3 * wash - 2.2 * fines, .08, 1.);
    float stain = soil * (1. - smoothstep(.015, .19 + .33 * soil, rise));
    float contact = 1. - smoothstep(0., .095, rise);
    return grain * (1. - .16 * contact - stain * vec3(.18, .20, .24));
  }
`
