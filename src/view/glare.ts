import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Recover the shoulder of the HDR image before the display curve clips it.
// A diffuse white wall should stay sharp. Only concentrated sources like a
// lamp filament, the sun in a windscreen or a wet specular return spread.
const highlights = `
  uniform float threshold;
  vec3 light(vec2 p) {
    vec3 c=max(texture2D(sourceImage,p).rgb,vec3(0.));
    float peak=max(max(c.r,c.g),c.b);
    float k=max(0.,peak-threshold);
    return c * (min(1.,k/(2.5+.34*k))*smoothstep(0.,.28,k)/max(.001,peak));
  }
  void main(){
    // The four bilinear footprints cover the sixteen original pixels. Extract
    // their highlights first so distant points don't wink out between cells.
    vec2 d=spacing;
    gl_FragColor=vec4(.25*(light(screen+d)+light(screen-d)+
      light(screen+vec2(-d.x,d.y))+light(screen+vec2(d.x,-d.y))),1.);
  }
`
const spread = `
  void main(){
    vec3 c=texture2D(sourceImage,screen).rgb*.19648;
    // Pair neighbouring taps using hardware interpolation.
    vec2 u=spacing*1.411765;
    vec2 v=spacing*3.294118;
    vec2 w=spacing*5.176471;
    c+=(texture2D(sourceImage,screen+u).rgb+texture2D(sourceImage,screen-u).rgb)*.29691;
    c+=(texture2D(sourceImage,screen+v).rgb+texture2D(sourceImage,screen-v).rgb)*.09447;
    c+=(texture2D(sourceImage,screen+w).rgb+texture2D(sourceImage,screen-w).rgb)*.01038;
    gl_FragColor=vec4(c,1.);
  }
`

export class Glare {
  readonly uniforms = {
    glareMap: { value: null as THREE.Texture | null },
    glareStrength: { value: 0 },
  }
  private input = {
    sourceImage: { value: null as THREE.Texture | null },
    spacing: { value: new THREE.Vector2() },
    threshold: { value: 1 },
  }
  private buffers?: THREE.WebGLRenderTarget[]
  private extract = this.pass(highlights)
  private blur = this.pass(spread)

  private pass(fragment: string) {
    return new FullScreenQuad(
      new THREE.ShaderMaterial({
        vertexShader: `
      varying vec2 screen;
      void main(){
        screen=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
        fragmentShader:
          `
      varying vec2 screen;
      uniform vec2 spacing;
      uniform sampler2D sourceImage;
      ` + fragment,
        uniforms: this.input,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
  }

  release() {
    this.input.sourceImage.value = this.uniforms.glareMap.value = null
    this.uniforms.glareStrength.value = 0
    for (const target of this.buffers ?? []) target.dispose()
    this.buffers = undefined
  }

  // Called between the ambient pass and the final full-screen resolve. No
  // history, extra world draws, multisampling or full-size surfaces.
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.WebGLRenderTarget,
    level: number,
    dusk: boolean,
    wet: boolean,
    sunGain: number,
  ) {
    if (level < 3) {
      if (this.buffers) this.release()
      return
    }
    // In clear daylight on High the sun supplies the only sustained
    // highlight. Fade with the disc at the edge of the frame, then skip
    // all three passes. Keep the small targets warm through camera turns.
    const gain = level === 3 && !wet && !dusk ? sunGain : 1
    if (gain <= 0) {
      this.uniforms.glareStrength.value = 0
      return
    }
    const width = Math.ceil(scene.width / 4),
      height = Math.ceil(scene.height / 4)
    if (!this.buffers) {
      const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false })
      this.buffers = [target, target.clone()]
    }
    const [a, b] = this.buffers
    a.setSize(width, height)
    b.setSize(width, height)
    const { sourceImage, spacing, threshold } = this.input
    sourceImage.value = scene.texture
    spacing.value.set(1 / scene.width, 1 / scene.height)
    threshold.value = dusk ? 0.74 : wet ? 1.02 : 1.4
    renderer.setRenderTarget(a)
    this.extract.render(renderer)

    // Scale by the shorter side to keep the same visual angle on a phone
    // in either orientation. Moist air spreads the beam a little farther.
    const radius = THREE.MathUtils.clamp(Math.min(width, height) / 270, 0.7, 1.5)
    sourceImage.value = a.texture
    spacing.value.set((radius * (wet ? 1.34 : 1.08)) / width, 0)
    renderer.setRenderTarget(b)
    this.blur.render(renderer)
    sourceImage.value = b.texture
    spacing.value.set(0, (radius * (wet ? 1.05 : 0.93)) / height)
    renderer.setRenderTarget(a)
    this.blur.render(renderer)
    this.uniforms.glareMap.value = a.texture
    this.uniforms.glareStrength.value = dusk ? (wet ? 0.3 : 0.219) : wet ? 0.146 : 0.087 * gain
  }
}
