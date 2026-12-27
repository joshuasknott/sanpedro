import * as THREE from 'three'
import { additiveLight } from '../view/additive.ts'
import { random } from '../math.ts'
import { Batch, paint, type V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'

// One small light field per installation. The point profile replaces bloom on
// the individual diodes, including in mirrors and on the direct render path.
export function finishes() {
  const clock = new THREE.Uniform(0)
  const reach = new THREE.Uniform(200)
  const viewport = new THREE.Vector4()
  const leds = new THREE.ShaderMaterial({
    uniforms: { clock, reach, pixels: new THREE.Uniform(720) },
    vertexColors: true,
    transparent: true,
    ...additiveLight,
    depthTest: true,
    depthWrite: false,
    vertexShader: `
      uniform float clock, reach, pixels;
      attribute vec2 lamp;
      varying vec3 tint;
      varying float power, core;
      void main(){
        vec4 p = modelViewMatrix * vec4(position, 1.);
        float d = length(p.xyz);
        // Seat the luminous lens in front of its own narrow mounting rail.
        p.xyz *= 1. - .014 / max(.05, d);
        gl_Position = projectionMatrix * p;
        float scale = .5 * pixels * projectionMatrix[1][1] / max(.2, -p.z);
        float size = clamp(.38 * scale, 4., 76.);
        gl_PointSize = size;
        core = min(.42, max(1.35, .032 * scale) / size);
        float shimmer = .94 + .06 * sin(2.4 * clock + lamp.x);
        float wave = .5 + .5 * cos(.81 * clock + .073 * position.z + .51 * position.y);
        power = lamp.y * shimmer * (.76 + .32 * wave * wave)
          * (1. - smoothstep(.65 * reach, reach, d))
          * min(1., .0013 * scale * scale + .026);
        tint = color;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float power, core;
      void main(){
        vec2 uv = 2. * gl_PointCoord - 1.;
        float r2 = dot(uv, uv);
        float bulb = exp2(-1.6 * r2 / (core * core));
        float bloom = .24 * (1. - min(1., r2)) / (1. + 22. * r2);
        gl_FragColor = vec4(tint, power * (.96 * bulb + bloom));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  leds.onBeforeRender = (renderer) => {
    leds.uniforms.pixels.value = renderer.getCurrentViewport(viewport).w
  }
  const frame = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const spill = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    ...additiveLight,
    opacity: 0.16,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  return { clock, reach, leds, frame, spill }
}

export class Lights {
  readonly frame = new Batch()
  private pools = new Batch()
  private positions: number[] = []
  private colors: number[] = []
  private lamps: number[] = []
  private rand = random(261226)

  bulb(p: V, tint: number, power = 1) {
    const c = paint(tint)
    this.positions.push(...p)
    this.colors.push(2.5 * c.r, 2.5 * c.g, 2.5 * c.b)
    this.lamps.push(this.rand() * 6.28, power * (0.8 + 0.4 * this.rand()))
  }

  // A shallow patch on the pedestrian paving. Each sample follows the actual
  // surface triangles. The low emitters throw most of their light at the foot.
  pool(streets: Streets, x: number, z: number) {
    const steps = 12
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        const u = (i - steps / 2) * 0.4,
          v = (j - steps / 2) * 0.4
        const r2 = u * u + v * v
        const flux = Math.max(0, 1 - r2 / 5.76) / (1 + r2) ** 1.5
        const h = streets.surface(x + u, z + v)
        const n = this.pools.vertex([x + u, h + 0.009, z + v], 0xffaf50, 0, 0, flux)
        if (i && j) {
          this.pools.triangle(n - steps - 2, n - steps - 1, n)
          this.pools.triangle(n - steps - 2, n, n - 1)
        }
      }
    }
  }

  build(name: string, mat: ReturnType<typeof finishes>) {
    const group = new THREE.Group()
    group.name = name
    this.frame.addTo(group, mat.frame, false, false)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('lamp', new THREE.Float32BufferAttribute(this.lamps, 2))
    geometry.computeBoundingSphere()
    const points = new THREE.Points(geometry, mat.leds)
    group.add(points)
    const spill = this.pools.addTo(group, mat.spill, false, false)
    return { group, bounds: geometry.boundingSphere!, spill, points }
  }
}
