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
    // Both panels and every fitting are closed, outward-facing boxes.
    shadowSide: THREE.DoubleSide,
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
    // Measure the stock from the same buried edge as portal(). Using
    // the clear height alone would shift the lower folds up the slope.
    function pitch(g: Gate, head: number, count: number) {
      const low = site.ground(g.x, g.z)
      const high = site.ground(g.x + g.dx * g.length, g.z + g.dz * g.length)
      return ((head + 0.065 + Math.abs(high - low)) / count).toFixed(6)
    }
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
    float coatNoise(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f*=f*(3.-2.*f);
      return mix(mix(patina(i),patina(i+vec2(1.,0.)),f.x),
                 mix(patina(i+vec2(0.,1.)),patina(i+1.),f.x),f.y);
    }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 s=surfacePoint.xy;
      bool street=surfacePoint.z>6.;
      float fall=clamp((street ? 2.52 : 2.23)-s.y,0.,3.);
      float pitch=street ? ${pitch(visit.east, 2.52, 5)} : ${pitch(visit.west, 2.23, 3)};
      float fold=mod(fall,pitch);
      vec2 sx=dFdx(s), sy=dFdy(s), aa=abs(sx)+abs(sy);
      // Soft changes in powder density break up the broad reflection.
      // Resolve the individual brush lines only within arm's reach.
      float cloud=coatNoise(s*vec2(1.47,2.8))-.5;
      float brush=(patina(floor(s*vec2(4.,267.)))-.5)*(1.-smoothstep(.001,.005,aa.y));
      // Each recessed joint catches a different amount of water. Break
      // up the long vertical combs across the five bronze panels.
      float panelRow=floor(fall/pitch);
      float wetLine=coatNoise(vec2(s.x*20.+cloud*.43+panelRow*4.8,panelRow*6.7+fold*.91));
      float wetness=smoothstep(.29,.78,wetLine+.36*cloud);
      float runoff=wetness*smoothstep(.6,.96,wetLine)*
                   (1.-smoothstep(.005,.14+.17*wetness+.16*cloud,fold))*
                   (1.-smoothstep(.01,.065,aa.x));
      float grit=(1.-smoothstep(.04,.34,s.y+.092*cloud))*(1.-shower*.63);
      float brass=smoothstep(.36,.52,diffuseColor.r);
      float touch=(1.-smoothstep(.04,.39,s.x))*(1.-smoothstep(.06,.49,abs(s.y-1.14)));
      float joint=1.-.19*(1.-smoothstep(.008,.054,min(fold,pitch-fold)));
      // Viewed from Calle 16 the east leaf runs right to left. Keep
      // the slot shadow and polished surround off the plain reverse.
      if(street && sx.x*sy.y<sx.y*sy.x){
        float rebate=min(abs(s.x-.93),abs(surfacePoint.z-s.x-1.32));
        joint*=.8+.2*smoothstep(.004,.042,rebate);
        vec2 rim=abs(s-vec2(.462,1.219))-vec2(.1985,.0635);
        float dist=length(max(rim,0.));
        float outside=smoothstep(-.003,.004,max(rim.x,rim.y));
        joint*=1.-.41*outside*(1.-smoothstep(0.,.045,dist));
        touch=max(touch,(1.-smoothstep(.0,.17,dist))*(.76+.41*cloud));
      }
      diffuseColor.rgb*=1.+cloud*.118+brush*.086-runoff*.061+touch*.049;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.237,.164,.1),grit*.24);
      `,
        )
        .replace(
          '#include <lights_phong_fragment>',
          `
      // Roll the outer lip towards the sky. The narrow glint loses
      // contrast as it becomes smaller than a pixel.
      vec3 gateUp=viewMatrix[1].xyz;
      float lip=abs(fold-(street ? .013 : .009));
      float bevel=(1.-smoothstep(.002,.009+aa.y,lip))*.009/(.009+aa.y);
      bevel*=1.-abs(dot(normal,gateUp));
      normal=normalize(normal+gateUp*(.23*bevel+.019*cloud));
      float polish=clamp(.42+cloud*.43+.29*touch+.21*shower+.23*bevel-.16*runoff+.42*brass,0.,1.);
      #include <lights_phong_fragment>
      material.specularShininess=shininess*mix(.44,1.94,polish);
      material.specularStrength*=mix(.48,1.19,polish);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Everything above moves with the leaf. Only the opening and
      // the three pools from the east lintel stay fixed in the street.
      float under=s.x+(street ? travel.x : travel.y);
      float edge=min(under,surfacePoint.z-under);
      float occlusion=smoothstep(.0,.19,edge)*smoothstep(.0,.33,fall);
      vec3 eye=normalize(vViewPosition);
      float grazing=pow(max(0.,1.-abs(dot(eye,normal))),3.);
      float horizon=dot(reflect(-eye,normal),gateUp);
      vec3 sheen=mix(vec3(.066,.045,.028),vec3(.041,.059,.071),smoothstep(-.28,.32,horizon));
      outgoingLight*=mix(street ? .65 : .79,1.,occlusion);
      outgoingLight+=sheen*(.28+.54*polish+1.48*grazing)*(1.-dusk)*(.73+.61*shower)*(.35+.65*occlusion);
      float glint=bevel*(.48+.65*polish+grazing);
      outgoingLight+=vec3(.064,.068,.071)*glint*occlusion*(1.-.88*dusk);
      if (street && dusk>.03) {
        float along=min(abs(under-1.34),min(abs(under-3.34),abs(under-5.34)));
        float k=along/(.135+.52*fall);
        float wash=(.085+exp(-1.8*k*k)*smoothstep(.00,.22,fall))/(1.+fall*fall*1.34);
        outgoingLight+=vec3(1.,.64,.28)*(diffuseColor.rgb*(2.28+.69*polish)+.15*glint)*
                       wash*smoothstep(.03,.53,dusk)*smoothstep(0.,.38,edge);
      }
      outgoingLight*=joint;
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
      m.box(
        x,
        (h + upper) * 0.5,
        z,
        w,
        upper - h,
        t,
        c,
        Math.cos(bearing),
        Math.sin(bearing),
        false,
        kind === 'east' && h === foot,
      )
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
    batch.box(x, h, z, width, height, thickness, c, dx, dz, true, east && batch === site.lime)
  }
  const end = g.point(w)
  const base = Math.min(site.ground(g.x, g.z), site.ground(end.x, end.z)) - 0.065
  const h = top - base
  // Only the large covered portal has bronze bands and a brass inset.
  // The opposite return is shallower, with a broad satin panel and
  // restraint rails visible from the drive.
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
    site.lime.box(a.x, y + 1.034, a.z, 0.41, 3.07, 0.55, white, dx, dz, false, east)
    const b = g.point(u, -sign * 0.634)
    site.lime.box(b.x, y + 1.1, b.z, 0.41, 3.2, 0.95, white, dx, dz, false, east)
    site.barrier([a.x, a.z], [b.x, b.z], 0.217)
    // The centre barrier ends at the box centres. Cover the square ends
    // and the longer inner cheeks without rounding off the whole opening.
    for (const d of [-1.05, -0.837, 0.56]) {
      for (const side of [-0.15, 0.15]) {
        const corner = g.point(u + side, sign * d)
        site.solid(corner.x, corner.z, 0.089)
      }
    }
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
  // The recessed body only shows through joints in the outer bands.
  body(moving, w / 2, base + h / 2, 0, w + 0.04, h, 0.085, 0x302c27)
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
