import { BufferAttribute, type Mesh, type MeshLambertMaterial, type Texture } from 'three'
import { level } from './site.ts'
import type { Site } from '../heritage/site.ts'
import type { Batch, V } from '../world/batch.ts'

// A stalk continues into the midrib as a narrow strip. Its two margins
// are also the inner edges of the blade, so the vein reads from below
// without a decal, a second pass or displaced faces in the shadow map.
export function paddle(
  batch: Batch,
  [x, y, z]: V,
  turn: number,
  reach: number,
  rise: number,
  fall: number,
  width: number,
  age: number,
  roll: number,
  tint: number,
  light: number,
  depth = 1,
  support = batch,
) {
  const c = Math.cos(turn),
    s = Math.sin(turn)
  const phase = turn * 2.71 + roll * 7
  const sway = Math.sin(phase) * width * 0.52
  const neck = 0.29 + 0.05 * Math.cos(phase)
  // More sections near the hooked tip than on the straight stalk.
  const stations =
    depth < 1 || age < 0.5
      ? [0, neck, 0.44, 0.59, 0.73, 0.85, 0.95, 1]
      : [0, neck, 0.42, 0.54, 0.66, 0.78, 0.88, 0.96, 1]
  const last = stations.length - 1
  const point = (t: number, side: number, span: number): V => {
    const run = reach * (0.57 + 0.86 * t)
    const climb = rise - 3.65 * fall * t ** 2.65
    const twist = roll * (1.47 * t - 0.4) + 0.24 * Math.sin(6.4 * t + phase)
    const offset = side * (span + 0.026 * (1 - t)) + sway * t * t
    // Bend across the local normal, including where the blade turns
    // down. A vertical offset alone would flatten every upright leaf.
    // Limit the fold to half the local radius of curvature. A wide
    // margin on the inside of a tight bend can otherwise turn inside out.
    const speed2 = run * run + climb * climb
    const bend = Math.abs(0.86 * reach * climb + run * 3.65 * 2.65 * fall * t ** 1.65)
    const curl = Math.min((span * (0.32 + twist * side)) / Math.sqrt(speed2), (0.5 * speed2) / bend)
    const along = reach * t * (0.57 + 0.43 * t) + curl * climb
    return [
      x + c * along - s * offset,
      y + rise * t - fall * t ** 3.65 - curl * run,
      z + (s * along + c * offset) * depth,
    ]
  }

  // In profile, a flat stalk vanishes against the glazing. Cross the
  // first strip with a narrow, tapered keel where the walk sees it edge on.
  if (depth === 1 || Math.abs(s) < 0.49) {
    const keel = (t: number, side: number): V => {
      const p = point(t, side, 0)
      const w = side * (1 - t) * 0.026
      p[0] += w * (s + c)
      p[2] += w * (s - c) * depth
      return p
    }
    support.quad(keel(0, -1), keel(0, 1), keel(neck, 1), keel(neck, -1), 0x8b9a50, 1, 1, 0, 0, 0.46, 1.21)
  }
  const spine = stations.map((t) => {
    const color = t < neck ? 0x718244 : age > 0.75 ? 0xb1af63 : 0xb9cb75
    const shine = light * (t === 0 ? 0.31 : 0.94 - 0.32 * t)
    const left = batch.vertex(point(t, -1, 0), color, 0, 0, shine * 0.77)
    const right = t === 1 ? left : batch.vertex(point(t, 1, 0), color, 0, 0, shine)
    return [left, right]
  })
  for (let j = 1; j <= last; j++) {
    const [a, b] = spine[j - 1],
      [d, e] = spine[j]
    batch.triangle(a, b, d)
    if (j < last) batch.triangle(d, b, e)
  }

  for (const side of [-1, 1]) {
    const face = (a: number, b: number, d: number) =>
      side === 1 ? batch.triangle(a, b, d) : batch.triangle(a, d, b)
    const gleam = Math.sin(phase + side * 1.7)
    const edge = (t: number, torn: number) => {
      const w = Math.sin((Math.PI * (t - neck)) / (1 - neck)) ** 0.54
      const wave = Math.sin(phase + t * 18 + side * 2.2)
      const p = point(t, side, width * w * (1 + 0.088 * wave - 0.055 * torn))
      const lip = 0.98 + 0.25 * gleam + 0.23 * wave + 0.36 * t + 0.38 * torn
      return batch.vertex(
        p,
        torn && age > 0.84 ? 0xa99c52 : tint,
        0.5 + 0.5 * side,
        bladeRow + t,
        Math.min(2.08, light * lip),
      )
    }
    // Use the same vertex across consecutive sections for smooth
    // shading. At a tear the two outer corners part independently,
    // retaining a continuous rib with no loose triangular fragments.
    let ridge = batch.vertex(point(neck, side, 0), tint, 0.5, bladeRow + neck, light * 0.55)
    let rim = ridge
    for (let j = 2; j <= last; j++) {
      const t = stations[j]
      const next = batch.vertex(
        point(t, side, 0),
        tint,
        0.5,
        bladeRow + t,
        light * (0.55 + 0.46 * t + 0.15 * side * roll),
      )
      const split = j > 2 && j < last - 1 && Math.sin(phase + j * 2.39 + side * 2.8) > 1.32 - age * 1.75
      const gap = split ? (0.008 + 0.021 * age) * (1 + 0.34 * gleam) : 0
      const end = j === last ? next : edge(t - gap, 0)
      if (j > 2) face(ridge, rim, end)
      if (j < last) face(ridge, end, next)
      rim = split ? edge(t + gap, 1) : end
      ridge = next
    }
  }
}

// Six triangles per sword. Let the outer edge fall below the ridge and
// rotate the tip as the older blades turn back towards the bed.
export function sword(
  batch: Batch,
  [x, y, z]: V,
  a: number,
  d: number,
  h: number,
  fall: number,
  w: number,
  roll: number,
  tint: number,
  light: number,
) {
  const c = Math.cos(a),
    s = Math.sin(a)
  const at = (t: number, side: number, value: number) => {
    const wide = side * w * (1 - 0.53 * t)
    const along = d * t * (0.32 + 0.68 * t)
    const across = wide + roll * d * t * t
    const p: V = [
      x + c * along - s * across,
      y + h * t - fall * t ** 3 - Math.abs(wide) * 0.42 + wide * roll * 2.7,
      z + s * along + c * across,
    ]
    // Reserve the first fifth of the row for parallel fibres. The
    // broad blades only start beyond their bare stalk at t >= 0.24.
    return batch.vertex(p, tint, 0.5 + 0.5 * side, bladeRow + 0.2 * t, light * value)
  }
  const foot = at(0, 0, 0.26),
    rib = at(0.51, 0, 0.68),
    tip = at(1, 0, 1.38)
  for (const side of [-1, 1]) {
    const low = at(0.37, side, 0.71 + 0.2 * side)
    const high = at(0.77, side, 1.24 + 0.25 * side)
    if (side === 1) {
      batch.triangle(foot, low, rib)
      batch.triangle(rib, low, high)
      batch.triangle(rib, high, tip)
    } else {
      batch.triangle(rib, low, foot)
      batch.triangle(rib, high, low)
      batch.triangle(tip, high, rib)
    }
  }
}

// A fan of taller leaves grows along the wall in the narrow street bed.
// The court shares a random stream with the palms, pots and flowering
// plants. Retain all five draws per shoot, even behind overlapping blades.
export function foliage(site: Site, x: number, z: number, r: number, h: number, tint: number, rand: () => number) {
  const y = site.ground(x, z)
  const broad = h > 1.9
  const count = broad ? 14 : r > 0.4 ? 16 : 9
  for (let i = 0; i < count; i++) {
    const age = (i + rand()) / count
    const rise = h * (0.92 - 0.16 * age + 0.24 * rand())
    const roll = rand() - 0.5
    const width = r * (broad ? 0.16 + 0.066 * rand() : 0.085 + 0.084 * rand())
    const light = 0.97 + 0.57 * rand()
    if (broad) {
      if (i % 2) continue
      const a = x + 1.2 * i + roll * 0.58
      const reach = r * (0.43 + 0.62 * age)
      paddle(site.main, [x, y, z], a, reach, rise, h * age ** 1.75 * 0.58, width, age, roll, tint, light, 0.39)
    } else if (i % 4 !== 2) {
      const a = 2.4 * i + x + roll * 0.64
      sword(
        site.main,
        [x, y, z],
        a,
        r * (0.17 + 0.78 * age),
        rise,
        h * age ** 1.8 * 0.69,
        width,
        0.41 * roll,
        tint,
        light,
      )
    }
  }
}

// The villa's two paint meshes are mapless. Reserve a row above the
// ordinary UV range for foliage and keep just two bytes per vertex, with
// v=0 on the walls, paving, stalks and anything else sharing the material.
const bladeRow = 1024
// Reserve (1,0) for the split limestone at the waterline. The two
// paint batches need no extra attribute or material for the ledges.
export const limestoneRow = -1024

export function packLeafUV(mesh: Mesh) {
  const g = mesh.geometry
  const uv = g.getAttribute('uv')
  const packed = new Uint8Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) >= limestoneRow && uv.getY(i) <= limestoneRow + 1) {
      packed[i * 2] = 255
      continue
    }
    const t = uv.getY(i) - bladeRow
    if (t < 0 || t > 1) continue
    packed[i * 2] = Math.round(uv.getX(i) * 255)
    packed[i * 2 + 1] = 1 + Math.round(t * 254)
  }
  g.setAttribute('uv', new BufferAttribute(packed, 2, true))
}

// Apply after lightFoliage, before the paint batches are built. The same
// blade coordinates describe both faces. Fade the fine secondary veins
// once filtering would merge them into a single pixel.
export function leafVeins(paint: MeshLambertMaterial, grain?: Texture) {
  const lighting = paint.onBeforeCompile
  paint.onBeforeCompile = function (shader, renderer) {
    lighting.call(this, shader, renderer)
    shader.uniforms.rockGrain = { value: grain }
    shader.vertexShader =
      'varying vec2 bladeUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bladeUV=uv;')
    shader.fragmentShader =
      'varying vec2 bladeUV; uniform sampler2D rockGrain;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if (bladeUV.y > 0.0) {
          float strap = 1.0 - step(0.22,bladeUV.y);
          float t = bladeUV.y * (1.0+4.0*strap);
          float side = bladeUV.x * 2.0 - 1.0;
          float across = abs(side);
          float wave = sin(17.0*t + 0.67*side);
          float row = mix(31.0*t - across*(0.76 + 1.19*t), 6.0*across, strap) + 0.29*wave;
          float px = fwidth(row);
          float line = abs(fract(row) - 0.5);
          float veins = 1.0 - smoothstep(0.025,0.082 + px*0.48,line);
          float relief = (0.37*veins - 0.074 + 0.078*sin(row*6.283))*(1.0-smoothstep(0.26,0.64,px));
          float edge = smoothstep(0.932,0.993,across);
          float spine = strap*(1.0 - smoothstep(0.015,0.075,across));
          float highlight = max(0.0,1.0-abs(3.9*(t-0.63)+side*0.73+0.11*wave));
          float wax = highlight*highlight*(0.37+0.63*across);
          outgoingLight *= vec3(0.94,1.02,0.99) + relief*(1.0-0.53*strap) + 0.07*wave + 0.29*spine;
          outgoingLight += outgoingLight.g*(wax*vec3(0.28,0.23,0.32) + edge*vec3(0.55,0.48,0.13));
        } else if (bladeUV.x > .5){
          // Sample the same mineral grain on two oblique planes. Both
          // continue through the cut faces, even across the damp line.
          vec3 pt=cameraPosition-vViewPosition*mat3(viewMatrix);
          float height=pt.y-${level.toFixed(3)};
          vec2 uv1=pt.xz+height*vec2(.62,-.93);
          vec2 uv2=vec2(pt.z+.34*pt.x, height+.32*pt.x-.17*pt.z);
          float vein=texture2D(rockGrain,uv1*vec2(1.27,2.12)).g;
          float grain=texture2D(rockGrain,uv2*vec2(4.83,7.11)).r;
          float band=height+.22*(vein-.25)+.063*(grain-.28);
          float salt=1.-smoothstep(.006,.025,abs(band-.118));
          float dry=smoothstep(.01,.115,band);
          float pitting=clamp(.94+4.25*(vein-.25)+2.18*(grain-.305),.48,1.33);
          vec3 sand=mix(vec3(.77,.74,.71),vec3(1.08,1.015,.903),smoothstep(.157,.295,vein));
          outgoingLight*=sand*pitting*(.52+.48*dry)+vec3(.21,.208,.195)*salt;
        }
        #include <opaque_fragment>
      `,
      )
  }
}
