import * as THREE from 'three'
import { bar, frame, tri, type Frame, type Site, type P } from '../heritage/site.ts'
import { random, TAU } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import type { GardenVisit, Gate } from './visit.ts'
import { sconce } from './house.ts'

const white = 0xf3eee5,
  iron = 0x302f2a
function pier(site: Site, x: number, z: number, base: number, h: number, w = 0.385) {
  const top = base + h
  const foot = Math.min(base - 0.16, site.ground(x, z) - 0.15)
  site.lime.box(x, (foot + top) / 2, z, w, top - foot, w, white)
  site.main.box(x, top - 0.114, z, w + 0.034, 0.048, w + 0.034, 0xdbd3c2)
  site.main.box(x, top - 0.021, z, w + 0.094, 0.074, w + 0.094, 0xf8f4e8)
  const r = w * 0.617
  const corners: V[] = [
    [x - r, top, z - r],
    [x + r, top, z - r],
    [x + r, top, z + r],
    [x - r, top, z + r],
  ]
  for (let i = 0; i < 4; i++) tri(site.main, corners[i], corners[(i + 1) % 4], [x, top + w * 0.47, z], 0xe7e2d4)
  site.solid(x, z, w * 0.55)
}

function threshold(site: Site, g: Gate) {
  const end = g.point(g.length)
  return Math.max(site.ground(g.x, g.z), site.ground(end.x, end.z))
}

// Powder-coated panels retain their brush pattern while the pool of light
// under each lintel stays on the street as the leaf slides sideways.
export function gateMaterial(
  night: THREE.IUniform<number>,
  rain: THREE.IUniform<number>,
  visit: GardenVisit,
  site: Site,
) {
  // Measure both leaves in their own frame. The driveway falls away at
  // the return, and the rails are skewed by different amounts.
  function panel(g: Gate) {
    const f = (x: number) => x.toFixed(6)
    const along = `dot(position.xz - vec2(${f(g.x)},${f(g.z)}), vec2(${f(g.dx)},${f(g.dz)}))`
    return `vec3(${along},position.y - (${f(threshold(site, g))}),${f(g.length)})`
  }
  const travel = new THREE.Vector2()
  const gate = new THREE.MeshPhongMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    shininess: 48,
    specular: 0x52483c,
  })
  gate.name = 'Azahar · bronce satinado'
  gate.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      dusk: night,
      shower: rain,
      travel: {
        get value() {
          return travel.set(visit.east.offset, visit.west.offset)
        },
      },
    })
    shader.vertexShader =
      'varying vec3 surfacePoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      surfacePoint = position.x > -5. ? ${panel(visit.east)} : ${panel(visit.west)};`,
      )
    shader.fragmentShader =
      `
    varying vec3 surfacePoint;
    uniform float dusk, shower;
    uniform vec2 travel;
    float patina(vec2 u){
      vec3 p=fract(vec3(u.xyx)*vec3(.1031,.11369,.13787));
      p+=dot(p,p.yzx+19.19);
      return fract((p.x+p.y)*p.z);
    }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 s=surfacePoint.xy;
      float aa=fwidth(s.y);
      float brushed=(patina(floor(s*vec2(5.,312.)))-.5)*(1.-smoothstep(.001,.008,aa));
      float grain=(patina(floor(s*vec2(7.,92.)))-.5)*(1.-smoothstep(.003,.021,aa));
      float drip=sin(s.x*38.+.33*sin(s.y*2.6))*sin(s.x*57.56-s.y*1.46);
      float grit=(1.-smoothstep(.045,.37,s.y+.038*drip))*(1.-shower*.63);
      diffuseColor.rgb *= 1.+brushed*.163+grain*.089+drip*.019;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.237,.164,.1),grit*.24);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      bool street = surfacePoint.z > 6.;
      float under = s.x + (street ? travel.x : travel.y);
      float fall = clamp((street ? 2.52 : 2.23) - s.y,0.,3.);
      float edge = min(under,surfacePoint.z-under);
      float occlusion=smoothstep(.0,.19,edge)*smoothstep(.0,.33,fall);
      float grazing=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
      float lobe=1./(1.+pow(abs(s.y-1.32)*.97,2.));
      outgoingLight *= mix(street ? .65 : .79,1.,occlusion);
      outgoingLight+=vec3(.043,.055,.062)*(.34+.61*lobe+grazing)*(1.-dusk)*(.73+.34*shower);
      if (street) {
        float along = min(abs(under-1.34),min(abs(under-3.34),abs(under-5.34)));
        float k=along/(.135+.52*fall);
        float wash = (.085+exp(-1.8*k*k)*smoothstep(.00,.22,fall))/(1.+fall*fall*1.34);
        outgoingLight+=vec3(1.,.64,.28)*diffuseColor.rgb*wash*2.65*smoothstep(.03,.53,dusk)*smoothstep(0.,.38,edge);
      }
      #include <opaque_fragment>
      `,
        )
  }
  return gate
}

function fanIron(site: Site, p: Frame, lo: number, hi: number, y: number) {
  const n = Math.round((hi - lo) / 0.143)
  for (const h of [0.105, 0.485]) bar(site.main, p(lo, y + h, 0), p(hi, y + h, 0), 0.031, iron)
  for (let i = 0; i < n; i++) {
    const u = lo + ((i + 0.5) * (hi - lo)) / n
    bar(site.fine, p(u, y, 0), p(u, y + 0.566, 0), 0.018, iron)
    const b = p(u, y + 0.545, 0),
      t = p(u, y + 0.667, 0)
    for (const side of [-1, 1]) {
      const a = p(u + side * 0.035, y + 0.58, 0)
      tri(site.fine, b, a, t, 0x383734)
    }
    if (i % 3 === 1) bar(site.fine, p(u - 0.033, y + 0.53, 0), p(u + 0.033, y + 0.53, 0), 0.034, 0x4f4b40)
  }
}

// Blind openings in the west return. Share the rear face and the two
// horizontal reveals so the whole run needs only six triangles per slot.
function fluting(m: Batch, point: Frame, w: number, top: number) {
  const d = 0.1255
  const high = top - 0.19,
    low = high - 0.88
  const strip = (a: number, x: number, b: number, z: number, tint: number, light = 1) =>
    m.quad(point(a, low, x), point(b, low, z), point(b, high, z), point(a, high, x), tint, 1, 1, 0, 0, light, light)
  strip(w, -d, 0, -d, white)
  strip(0, -d, 0, d, white)
  strip(w, d, w, -d, white)
  m.quad(
    point(0, low, 0.027),
    point(w, low, 0.027),
    point(w, high, 0.027),
    point(0, high, 0.027),
    white,
    1,
    1,
    0,
    0,
    0.94,
    0.66,
  )
  m.quad(point(0, high, 0.027), point(w, high, 0.027), point(w, high, d), point(0, high, d), 0xd3cbbd)
  const count = Math.max(3, Math.round((w - 0.67) / 0.458))
  const pitch = (w - 0.67) / count
  let start = 0
  for (let j = 0; j < count; j++) {
    const centre = 0.335 + (j + 0.5) * pitch
    const left = centre - 0.104,
      right = centre + 0.104
    strip(start, d, left, d, white)
    strip(left, d, left, 0.027, white, 0.86)
    strip(right, 0.027, right, d, white, 0.86)
    start = right
  }
  strip(start, d, w, d, white)
}

// Approach wall and the slotted white returns facing the second street.
// Keep each cap level. Small changes in height are hidden inside the piers.
function wall(site: Site, start: P, end: P, kind: 'east' | 'west' | 'side') {
  const [x, z] = start,
    [a, b] = end
  const bearing = Math.atan2(b - z, a - x)
  const p = frame(x, z, bearing)
  const at = (u: number) => {
    const [x, , z] = p(u, 0, 0)
    return site.ground(x, z)
  }
  const len = Math.hypot(a - x, b - z)
  site.barrier(start, end, 0.136)
  const n = Math.max(1, Math.round(len / (kind === 'west' ? 5.6 : 4.06)))
  const width = len / n
  const m = site.lime
  for (let i = 0; i < n; i++) {
    const lo = i * width,
      hi = lo + width
    const foot = Math.min(at(lo), at(hi)) - 0.4
    const top = Math.max(at(lo), at(hi)) + (kind === 'east' ? 1.66 : kind === 'west' ? 2.24 : 2.06)
    const point = (u: number, h: number, d: number) => p(lo + u, h, d)
    const box = (u: number, w: number, h: number, upper: number, t: number, c: number) => {
      const [x, , z] = point(u, (h + upper) * 0.5, 0)
      m.box(x, (h + upper) * 0.5, z, w, upper - h, t, c, Math.cos(bearing), Math.sin(bearing))
    }
    if (kind === 'west' && width > 2.7) {
      box(width / 2, width, foot, top - 1.07, 0.251, white)
      box(width / 2, width, top - 0.19, top, 0.251, white)
      fluting(m, point, width, top)
    } else box(width / 2, width, foot, top, 0.256, white)
    box(width / 2, width, top, top + 0.062, 0.302, 0xddd5c4)
    const [cx, , cz] = point(width, 0, 0)
    if (i < n - 1) pier(site, cx, cz, top, kind === 'east' ? 0.652 : 0.17)
    if (kind === 'east' && width > 0.8) fanIron(site, p, lo + 0.164, hi - 0.164, top + 0.061)
  }
}

function trailing(site: Site, p: Frame, span: number, y: number, face: number) {
  const r = random(face > 1 ? 1405 : 13379)
  const foliage = [0x344e28, 0x607835, 0x697f39, 0x405c25, 0x263c22, 0x698739]
  // Several vines share each planting pocket. Keep the layer on the
  // coping dense and let the individual leaders thin out as they drop.
  for (let i = 0; i < 10; i++) {
    const root = (span * (i + 0.28 + r() * 0.46)) / 10
    const height = 0.24 + r() * 0.47 + (i === 2 || i === 7 ? 0.15 : 0)
    const cluster = 0.15 + r() * 0.17
    const count = 4 + Math.floor(r() * 4)
    for (let j = 0; j < count; j++) {
      const u = root + (j / count - 0.5) * cluster
      const length = height * (0.35 + 0.67 * r())
      const tucks = 6 + Math.floor(length * 10)
      const phase = TAU * r()
      const drift = 0.39 * (r() - 0.5)
      let last = p(u, y + 0.077, face - 0.115)
      let right = p(u + 0.009, y + 0.077, face - 0.115)
      for (let k = 0; k <= tucks; k++) {
        const t = k / tucks
        const h = y + 0.104 - t * length + 0.038 * Math.sin(phase + t * 5)
        const x = u + drift * t + 0.038 * Math.sin(phase + t * 7.9)
        const depth = face + 0.117 * Math.sin(t * 2.62 + 0.19) + 0.05 * r()
        const start = p(x, h, depth)
        const end = p(x + 0.005, h, depth + 0.004)
        site.fine.quad(last, right, end, start, 0x525335)
        right = end
        last = start
        const a = phase + 2.4 * k + r() * 0.38
        const w = (0.043 + 0.034 * r()) * (1.1 - 0.5 * t)
        const dir = Math.cos(a) * w * 1.48,
          raised = k < 3 ? 0.049 : 0.0
        const tip = p(x + dir, h - w * 1.34 + raised, depth + 0.08 + 0.046 * Math.sin(a))
        const mid = p(x + dir * 0.49, h - w * 0.7 + raised * 0.65, depth + 0.091)
        const left = p(x + 0.51 * dir - w, h - 0.32 * w + raised, depth + 0.058)
        const side = p(x + 0.47 * dir + w, h - 0.54 * w + raised, depth + 0.065)
        const c = foliage[Math.floor(r() * foliage.length)]
        site.main.quad(start, left, tip, mid, c, 1, 1, 0, 0, 0.79, 1)
        site.main.quad(start, mid, tip, side, c, 1, 1, 0, 0, 0.94, 0.73)
      }
    }
  }
}

function portal(site: Site, g: Gate, east: boolean) {
  const { length: w, dx, dz } = g
  const sign = east ? 1 : -1
  const point: Frame = (u, y, d) => {
    const a = g.point(u, sign * d)
    return [a.x, y, a.z]
  }
  const y = threshold(site, g)
  const top = y + (east ? 2.52 : 2.23)
  const moving = new Batch()
  const body = (
    batch: Batch,
    u: number,
    h: number,
    d: number,
    width: number,
    height: number,
    thickness: number,
    c: number,
  ) => {
    const [x, , z] = point(u, h, d)
    batch.box(x, h, z, width, height, thickness, c, dx, dz, true)
  }
  const end = g.point(w)
  const base = Math.min(site.ground(g.x, g.z), site.ground(end.x, end.z)) - 0.065
  const h = top - base
  // Only the large covered portal has bronze bands and a brass inset.
  // The opposite return is shallower, with a broad satin panel and
  // restraint rails visible from the drive.
  body(moving, w / 2, base + h / 2, 0, w + 0.04, h, 0.085, 0x302c27)
  if (east) {
    const bands = [0x625044, 0x665347, 0x625044, 0x69564a, 0x625044]
    for (const [i, color] of bands.entries()) {
      body(moving, w / 2, base + ((i + 0.5) * h) / 5, 0.006, w + 0.016, h / 5 - 0.019, 0.107, color)
      body(moving, w / 2, base + ((i + 1) * h) / 5 - 0.013, 0.062, w, 0.009, 0.008, 0x8e7967)
    }
    body(moving, 0.434, y + 1.22, 0.066, 0.388, 0.112, 0.037, 0xb29768)
    body(moving, 0.434, y + 1.22, 0.087, 0.301, 0.021, 0.008, 0x4e4132)
    for (const u of [0.93, w - 1.32]) body(moving, u, base + h / 2, 0.059, 0.012, h, 0.009, 0x42382c)
  } else {
    for (const [i, tint] of [0x726b63, 0x787169, 0x777067].entries()) {
      body(moving, w / 2, base + ((i + 0.5) * h) / 3, 0, w + 0.016, h / 3 - 0.013, 0.112, tint)
    }
    for (const v of [top - 0.04, base + 0.16]) body(moving, w / 2, v, 0, w + 0.028, 0.069, 0.14, 0x68625b)
    for (const u of [0.07, w - 0.07]) body(moving, u, base + h / 2, -0.071, 0.075, h, 0.034, 0x625b53)
  }
  for (const u of [-0.2, w + 0.2]) {
    const a = g.point(u, sign * 0.345)
    site.lime.box(a.x, y + 1.034, a.z, 0.41, 3.07, 0.55, white, dx, dz)
    const b = g.point(u, -sign * 0.634)
    site.lime.box(b.x, y + 1.1, b.z, 0.41, 3.2, 0.95, white, dx, dz)
    site.barrier([a.x, a.z], [b.x, b.z], 0.217)
    if (east) sconce(site, (a, h, d) => point(a, h, 0.62 + d), u, y + 1.63, 0.208)
  }
  if (east) {
    body(site.lime, w / 2, top + 0.34, -0.245, w + 0.92, 0.716, 1.78, white)
    body(site.main, w / 2, top + 0.704, -0.245, w + 0.96, 0.059, 1.825, 0xc7bdaa)
    body(site.main, w / 2, top - 0.029, -0.255, w - 0.07, 0.052, 1.709, 0xdcd4c3)
    for (const side of [1, -1]) {
      const face = side === 1 ? 0.667 : 1.145
      const p: Frame = (u, h, d) => point(u, h, side * d)
      trailing(site, p, w, top + 0.686, face)
    }
    for (const u of [1.34, 3.34, 5.34]) body(site.fine, u, top - 0.064, 0.3, 0.189, 0.018, 0.099, 0xffe8ae)
  } else {
    body(site.lime, w / 2, top + 0.089, -0.035, w + 0.84, 0.164, 0.26, white)
    body(site.main, w / 2, top + 0.182, -0.035, w + 0.88, 0.037, 0.314, 0xd4cebf)
    body(site.main, w / 2, top - 0.012, 0.098, w, 0.032, 0.022, 0x7a7065)
  }
  return moving
}

export function frontage(site: Site, visit: GardenVisit) {
  const a = portal(site, visit.east, true),
    b = portal(site, visit.west, false)
  const first: P = [3.23, -10.08],
    last: P = [3.65, 31.15]
  const rearStart: P = [-39.39, -10.87],
    rearEnd: P = [-44.12, 31.45]
  wall(site, first, [3.24, -9.47], 'east')
  wall(site, [3.31, -2.18], last, 'east')
  wall(site, rearStart, [-39.52, -9.82], 'west')
  wall(site, [-40.16, -4.13], rearEnd, 'west')
  wall(site, [-21.96, -10.64], rearStart, 'side')
  wall(site, [-16.19, 31.42], rearEnd, 'side')
  for (const [x, z] of [
    [3.31, -1.92],
    [3.24, -9.76],
    [-40.18, -3.99],
  ])
    pier(site, x, z, site.ground(x, z), 2.35, 0.43)
  return [a, b]
}
