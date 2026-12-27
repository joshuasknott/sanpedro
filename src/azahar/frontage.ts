import * as THREE from 'three'
import { bar, frame, tri, type Frame, type Site, type P } from '../heritage/site.ts'
import { trailing } from './trailing.ts'
import { local, northCorner, northPier } from './site.ts'
import { Batch, type V } from '../world/batch.ts'
import type { GardenVisit, Gate } from './visit.ts'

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
      float grazing=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
      float lobe=1./(1.+pow(abs(s.y-1.32)*.97,2.));
      outgoingLight *= mix(street ? .65 : .79,1.,occlusion);
      // Broad cool reflection in the upper leaves, warm light reflected off
      // the setts below. Feather both at the inset jambs and the head.
      vec3 sheen=mix(vec3(.066,.045,.028),vec3(.041,.059,.071),smoothstep(.32,2.12,s.y));
      outgoingLight+=sheen*(.24+.47*lobe+1.63*grazing)*(1.-dusk)*(.7+.64*shower)*(.35+.65*occlusion);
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
function wall(site: Site, start: P, end: P, kind: 'east' | 'west' | 'side', solidStart: P = start) {
  const [x, z] = start,
    [a, b] = end
  const bearing = Math.atan2(b - z, a - x)
  const p = frame(x, z, bearing)
  const at = (u: number) => {
    const [x, , z] = p(u, 0, 0)
    return site.ground(x, z)
  }
  const len = Math.hypot(a - x, b - z)
  site.barrier(solidStart, end, 0.136)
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
    if (kind === 'east' && width > 0.8) {
      // The two wide posts are set in from the ends of the opening.
      // Sink each crossbar into the plaster, clear of the sloping caps.
      const left = i === 0 && start[1] > -3 ? 0.462 : 0.164
      const right = i === n - 1 && end[1] < -9 ? 0.543 : 0.164
      fanIron(site, p, lo + left, hi - right, top + 0.061)
    }
  }
}

// The small flat-roofed volume next to the gate is visible in the oblique
// exterior view. Its roof edge sits behind the railings in the next garden.
function gardenReturn(site: Site) {
  const x = 1.35,
    z = -11.78
  const y = site.ground(x, z)
  const width = 2.22,
    depth = 2.42
  const roof = y + 2.06
  site.lime.box(x, y + 0.86, z, width, 2.4, depth, 0xe8dec9)
  site.main.box(x, roof + 0.006, z, width + 0.12, 0.052, depth + 0.12, 0x453631)
  site.main.box(x, roof + 0.055, z, width + 0.17, 0.056, depth + 0.17, 0x725b4d)
  site.fine.box(x, roof - 0.06, z, width + 0.034, 0.078, depth + 0.034, 0xb9a990)
  site.fine.box(x, y + 0.01, z, width + 0.048, 0.41, depth + 0.048, 0xc5b79f)
  site.solid(x, z, 1.08)
  for (const dx of [-0.77, 0.77]) for (const dz of [-0.88, 0.88]) site.solid(x + dx, z + dz, 0.38)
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
    const bands = [0x634f42, 0x735745, 0x705743, 0x765d49, 0x6c5341]
    for (const [i, color] of bands.entries()) {
      body(moving, w / 2, base + ((i + 0.5) * h) / 5, 0.006, w + 0.016, h / 5 - 0.019, 0.107, color)
      body(moving, w / 2, base + ((i + 1) * h) / 5 - 0.013, 0.062, w, 0.009, 0.008, 0x8e7967)
    }
    // Narrow rebated edges on the sliding panel and a folded brass flap.
    for (const u of [0.023, w - 0.023]) body(moving, u, base + h / 2, 0.063, 0.047, h, 0.022, 0x4d392c)
    body(moving, w / 2, y + 0.044, 0.058, w, 0.09, 0.025, 0x4c3c31)
    body(moving, 0.462, y + 1.219, 0.071, 0.397, 0.127, 0.034, 0x504332)
    body(moving, 0.462, y + 1.222, 0.09, 0.382, 0.112, 0.021, 0xcaab75)
    body(moving, 0.462, y + 1.214, 0.103, 0.311, 0.034, 0.008, 0x372c21)
    body(moving, 0.462, y + 1.239, 0.111, 0.326, 0.022, 0.024, 0xd8be89)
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
    if (east) {
      const light = y + 1.63
      body(site.main, u, light, 0.639, 0.232, 0.116, 0.043, 0x685e50)
      body(site.fine, u, light, 0.678, 0.23, 0.074, 0.067, 0x867c6d)
      for (const side of [-1, 1]) body(site.fine, u, light + 0.041 * side, 0.673, 0.198, 0.012, 0.066, 0xffeabe)
      site.veil.quad(
        point(u - 0.19, light - 1.11, 0.628),
        point(u + 0.19, light - 1.11, 0.628),
        point(u + 0.19, light + 1.11, 0.628),
        point(u - 0.19, light + 1.11, 0.628),
        0xffc067,
      )
    }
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
  const last: P = [3.65, 31.15]
  const rearStart: P = [-39.39, -10.87],
    rearEnd: P = [-44.12, 31.45]
  gardenReturn(site)
  // Both gardens meet at one white post. Carry the ironwork up to the
  // first separate pyramid cap, leaving the neighbouring masonry beyond it.
  const corner = local(northCorner.x, northCorner.z)
  wall(site, [northPier.x, northPier.z], [3.24, -9.47], 'east', [corner.x, corner.z])
  wall(site, [3.31, -2.18], last, 'east')
  wall(site, rearStart, [-39.52, -9.82], 'west')
  wall(site, [-40.16, -4.13], rearEnd, 'west')
  wall(site, [-21.96, -10.64], rearStart, 'side')
  wall(site, [-16.19, 31.42], rearEnd, 'side')
  for (const [x, z] of [
    [3.31, -1.92],
    [3.24, -9.81],
    [-40.18, -3.99],
  ])
    pier(site, x, z, site.ground(x, z), 2.35, 0.43)
  return [a, b]
}
