import type { MeshPhysicalMaterial } from 'three'

// The aligned flakes darken off-axis under the lacquer. Model their aggregate
// response, not individual glints that alias as the car moves. The lower panels
// get less indirect fill beside the car's shadow. Leave the clearcoat's own
// Fresnel term and the reflected street above both effects.
const basecoat = `
  #include <aomap_fragment>
  float oblique = 1. - saturate(dot(geometryNormal, geometryViewDir));
  float pigment = 1. - oblique * (.34 + .26 * oblique);
  float fill = pigment * mix(.58, 1., smoothstep(.13, .61, bodyPoint.y));
  reflectedLight.directDiffuse *= pigment;
  reflectedLight.directSpecular *= pigment;
  reflectedLight.indirectDiffuse *= fill;
  reflectedLight.indirectSpecular *= fill;
`

// Stripe coordinates stay in body space, so the coachwork, lamp pods and
// cockpit view share one design. Coverage is smoothed at sub-pixel widths.
export function fitLivery(enamel: MeshPhysicalMaterial, cockpit = false, rival = false) {
  // A broad, coloured flake lobe below a sharper, neutral surface. Only the
  // latter should fall within PaintReflections' .175 roughness cutoff.
  enamel.metalness = 0.54
  enamel.roughness = 0.365
  enamel.specularIntensity = 0.58
  enamel.clearcoat = 1
  enamel.clearcoatRoughness = 0.126
  const enabled = { value: 0 }
  enamel.onBeforeCompile = (shader) => {
    shader.uniforms.paintLimit = enabled
    const coord = cockpit
      ? 'vec3(position.x-.346,position.y*.999 + position.z*.045+1.097,position.z*.999-position.y*.045+.195)'
      : 'position'
    shader.vertexShader =
      'varying vec3 bodyPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bodyPoint=' + coord + ';')
    shader.fragmentShader =
      `
      uniform float paintLimit;
      varying vec3 bodyPoint;
      float ink(float sdf) {
        float pixel=max(.0001, fwidth(sdf)*.65);
        return 1.-smoothstep(-pixel,pixel,sdf);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      if(paintLimit>.5) {
        vec3 ivory=vec3(.98,.90,.715),sun=vec3(1.,.427,.044),hot=vec3(.975,.071,.019);
        vec3 p=bodyPoint;
        vec3 coat=diffuseColor.rgb;
        // Driver's side band on the deck and roof.
        float x=p.x+.192;
        coat=mix(coat,ivory,ink(abs(x+.116)-.022));
        coat=mix(coat,hot,ink(abs(x)-.083));
        coat=mix(coat,sun,ink(abs(x-.121)-.026));
        float side=abs(p.x);
        if(side>.66 && p.y<.83) {
          float lane=p.y-.342-.193*smoothstep(.16,1.85,p.z);
          float band=ink(.77-side);
          coat=mix(coat,ivory,band*ink(abs(lane+.068)-.014));
          coat=mix(coat,hot,band*ink(abs(lane)-.043));
          coat=mix(coat,sun,band*ink(abs(lane-.073)-.021));
          // Door roundels. The rival runs number 9, the player runs 8.
          vec2 q=vec2(p.z+.06,p.y-.519);
          float edge=length(q);
          coat=mix(coat,ivory,ink(edge-.225));
          vec3 blue=vec3(.002,.024,.044);
          coat=mix(coat,blue,ink(abs(edge-.207)-.005));
          q.x-=q.y*.135*sign(p.x);
          float top=length(q-vec2(0.,.078));
          float bottom=length(q-vec2(0.,-.065));
          float numeral=min(abs(top-.065)-.024,abs(bottom-.077)-.026);
          if(paintLimit>1.5) {
            // Round upper bowl with a diagonal tail.
            q.x*=sign(p.x);
            vec2 a=vec2(.067,.046),line=vec2(-.105,-.192);
            float t=clamp(dot(q-a,line)/dot(line,line),0.,1.);
            numeral=min(abs(length(q-vec2(.0,.063))-.077)-.026,length(q-a-t*line)-.026);
          }
          coat=mix(coat,blue,ink(numeral));
        }
        diffuseColor.rgb=coat;
      }
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', basecoat)
  }
  enamel.customProgramCacheKey = () => (cockpit ? 'riviera-hood' : 'riviera-body')
  return (stripes: boolean) => {
    enabled.value = stripes ? (rival ? 2 : 1) : 0
  }
}
