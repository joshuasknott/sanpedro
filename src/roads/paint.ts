import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { roadLightShader, type RoadLights } from '../view/road-lights.ts'
import { asphaltGrain } from '../roadwear/asphalt.ts'
import { CELLS, FaceIndex, TILE, kerb } from '../world/surface.ts'
import { ink, uv } from './atlas.ts'
import type { Frame, Track } from './path.ts'
import { shift } from './path.ts'

export interface Mark {
  a: Frame
  b: Frame
  width: number
  slot: number
  colour: number
  cycle: boolean
}

const white = 0xe6e3d9
export const yellow = 0xe5af38

export class Paint {
  marks: Mark[] = []
  print(p: Frame, width: number, length: number, slot: number = ink.plain, colour = white, cycle = false) {
    this.marks.push({ a: shift(p, 0, -length / 2), b: shift(p, 0, length / 2), width, slot, colour, cycle })
  }
  line(t: Track, start: number, end: number, offset: number, width: number, colour = white, cycle = false) {
    if (end - start < 0.1) return
    let a = t.section(start, offset)
    for (let i = t.index(start) + 1; i < t.path.length; i++) {
      const s = Math.min(t.path[i].s, end),
        b = t.section(s, offset)
      // Split very long tangents across streaming cells, never across dash gaps.
      const count = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 25)
      for (let j = 0; j < count; j++) {
        const next = j === count - 1 ? b : t.section(start + ((s - start) * (j + 1)) / count, offset)
        this.marks.push({ a, b: next, width, slot: ink.plain, colour, cycle })
        a = next
      }
      if (s >= end) break
      start = s
    }
  }
}

interface Corner {
  x: number
  z: number
  u: number
  v: number
}
function corner(f: Frame, w: number, u: number, v: number): Corner {
  return { x: f.x - w * f.dz, z: f.z + w * f.dx, u, v }
}

// Retain the right half-plane of a clockwise (x, z) ground triangle.
// Interpolate the decal UVs at the cut as well as the world coordinates.
function cut(poly: Corner[], x: number, z: number, xx: number, zz: number) {
  const result: Corner[] = []
  if (!poly.length) return result
  let a = poly[poly.length - 1]
  const dx = xx - x,
    dz = zz - z
  let da = dx * (a.z - z) - dz * (a.x - x)
  for (const b of poly) {
    const db = dx * (b.z - z) - dz * (b.x - x)
    if (da > 0 !== db > 0) {
      const k = da / (da - db)
      result.push({
        x: a.x + k * (b.x - a.x),
        z: a.z + k * (b.z - a.z),
        u: a.u + k * (b.u - a.u),
        v: a.v + k * (b.v - a.v),
      })
    }
    if (db <= 0) result.push(b)
    a = b
    da = db
  }
  return result
}

// Paint and roadwear clip to the same immutable ground, but each keeps
// its own assets and output batches.
const roadFaces = new WeakMap<Int16Array, FaceIndex>()

/** Clip paint to the same faces that Ground renders. Even a short straight
 * stripe can cross several metre-grid facets or a 135 mm kerb. Simply draping
 * its four corners leaves hanging or buried paint on those transitions. */
export class Projection {
  private faces: FaceIndex
  private assets: Assets
  constructor(assets: Assets) {
    this.assets = assets
    let faces = roadFaces.get(assets.ground)
    if (!faces) {
      faces = new FaceIndex(assets.ground, true)
      roadFaces.set(assets.ground, faces)
    }
    this.faces = faces
  }
  // Test the actual two road layers. A pole can appear to fit between two
  // centrelines and still stand on a cycle track or a rounded road fillet.
  pavedLane = (x: number, z: number) => {
    const tx = Math.floor(x / TILE),
      tz = Math.floor(z / TILE)
    const faces = this.faces.at(tx, tz)
    if (!faces) return true
    const d = this.assets.ground
    const px = (x - tx * TILE) * 20,
      pz = (z - tz * TILE) * 20
    const cell = Math.floor(pz / 200) * CELLS + Math.floor(px / 200)
    for (let i = faces[cell], end = faces[cell + 1]; i < end; i += 3) {
      const a = faces[i],
        b = faces[i + 1],
        c = faces[i + 2]
      if ((d[b] - d[a]) * (pz - d[a + 1]) > (d[b + 1] - d[a + 1]) * (px - d[a])) continue
      if ((d[c] - d[b]) * (pz - d[b + 1]) > (d[c + 1] - d[b + 1]) * (px - d[b])) continue
      if ((d[a] - d[c]) * (pz - d[c + 1]) > (d[a + 1] - d[c + 1]) * (px - d[c])) continue
      return true
    }
    return false
  }
  stamp(out: Batch, mark: Mark) {
    const { ground: d, streets } = this.assets
    const { a, b, width, colour, slot, cycle } = mark,
      w = width / 2
    const p = [corner(a, -w, 0, 0), corner(a, w, 1, 0), corner(b, w, 1, 1), corner(b, -w, 0, 1)]
    const x0 = Math.floor(Math.min(p[0].x, p[1].x, p[2].x, p[3].x) / 10)
    const x1 = Math.floor(Math.max(p[0].x, p[1].x, p[2].x, p[3].x) / 10)
    const z0 = Math.floor(Math.min(p[0].z, p[1].z, p[2].z, p[3].z) / 10)
    const z1 = Math.floor(Math.max(p[0].z, p[1].z, p[2].z, p[3].z) / 10)
    const kind = cycle ? 3 : 1
    const tint = 0.83 + 0.09 * Math.sin(a.x * 0.07 + a.z * 0.12)
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const tx = Math.floor(x / CELLS),
          tz = Math.floor(z / CELLS)
        const faces = this.faces.at(tx, tz)
        if (!faces) continue
        const cell = (z - tz * CELLS) * CELLS + x - tx * CELLS
        const ox = tx * TILE,
          oz = tz * TILE
        for (let i = faces[cell], end = faces[cell + 1]; i < end; i += 3) {
          const ia = faces[i],
            ib = faces[i + 1],
            ic = faces[i + 2]
          if (d[ia + 2] !== kind) continue
          const ax = ox + d[ia] / 20,
            az = oz + d[ia + 1] / 20
          const bx = ox + d[ib] / 20,
            bz = oz + d[ib + 1] / 20
          const cx = ox + d[ic] / 20,
            cz = oz + d[ic + 1] / 20
          let clipped = cut(p, ax, az, bx, bz)
          if (clipped.length < 3) continue
          clipped = cut(clipped, bx, bz, cx, cz)
          if (clipped.length < 3) continue
          clipped = cut(clipped, cx, cz, ax, az)
          if (clipped.length < 3) continue
          // At a shared boundary sample() can return either side of the kerb.
          // Use the selected facet for that ambiguous edge, never the riser.
          const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
          if (Math.abs(det) < 1e-7) continue
          const ya = streets.height(ax, az),
            yb = streets.height(bx, bz),
            yc = streets.height(cx, cz)
          let first = 0
          for (let j = 0; j < clipped.length; j++) {
            const v = clipped[j]
            const u1 = ((v.x - ax) * (cz - az) - (v.z - az) * (cx - ax)) / det
            const u2 = ((bx - ax) * (v.z - az) - (bz - az) * (v.x - ax)) / det
            const exact = ya + u1 * (yb - ya) + u2 * (yc - ya) + kerb(kind)
            const h = streets.surface?.(v.x, v.z) ?? streets.height(v.x, v.z)
            const y = Math.abs(h - exact) < 0.001 ? h : exact
            const [u, t] = slot === ink.plain ? uv(0, 0.5, 0.5) : uv(slot, v.u, v.v)
            const n = out.vertex([v.x, y + 0.003, v.z], colour, u, t, tint)
            if (!j) first = n
            if (j > 1) {
              const m = clipped[j - 1],
                f = clipped[0]
              if ((m.x - f.x) * (v.z - f.z) - (m.z - f.z) * (v.x - f.x) < -0.00001) {
                out.triangle(first, n - 1, n)
              }
            }
          }
        }
      }
  }
}

export function paintMaterial(
  map: THREE.Texture,
  assets: Pick<Assets, 'textures'>,
  lights: RoadLights,
  rain: THREE.IUniform<number>,
) {
  const m = new THREE.MeshLambertMaterial({
    map,
    alphaTest: 0.36,
    vertexColors: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -0.65,
    polygonOffsetUnits: -1,
    depthWrite: false,
  })
  m.name = 'Termoplástico • desgaste'
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lights.uniforms, { rain })
    shader.uniforms.tAsphalt = { value: assets.textures.asphalt }
    shader.uniforms.tWear = { value: assets.textures.worn }
    shader.vertexShader =
      'varying vec3 paintPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npaintPoint = position;')
    shader.fragmentShader =
      roadLightShader +
      'uniform float rain; uniform sampler2D tAsphalt, tWear; varying vec3 paintPoint;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        vec2 p = paintPoint.xz;
        ${asphaltGrain}
        // Recessed pigment wears through over open cracks. Fade towards
        // intact chalk as the footprint grows, keeping the atlas silhouette
        // and alpha test stable on distant lines, digits and arrows.
        vec2 span = fwidth(p);
        float closeUp = 1.-smoothstep(.014,.095,max(span.x,span.y));
        float tooth = smoothstep(.041,.077,fresh.r);
        float chalk = .63+.17*tooth+.12*(smoothstep(.066,.149,cracks.r)-.5);
        float loss = max(.68*fissure,.41*(1.-smoothstep(.035,.051,fresh.r)));
        // Thermoplastic sheds water a little faster than the surrounding asphalt.
        float water = rain * (.48 - .12 * tooth - .12 * fissure);
        diffuseColor.rgb *= mix(.72,chalk*(1.-loss),closeUp) * (1.-.61*water);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // A stripe lies above the ground in the colour buffer. Carry lamp
        // spill and reflection coverage through the same alpha-tested edge.
        float film = water * (.14+.72*water);
        outgoingLight += roadLight(paintPoint,toDriver,driverLamp,diffuseColor.rgb,film)
                       + roadLight(paintPoint,toRival,rivalLamp,diffuseColor.rgb,film);
        #include <opaque_fragment>
        if (water>0.) gl_FragColor.a=1.+water;
      `,
        )
  }
  return m
}
