import * as THREE from 'three'
import { formerPool } from '../estates/aerial-pools.ts'
import { centroid, edges, random, inside } from '../math.ts'
import type { Assets } from './assets.ts'
import { Batch, colorMaterial } from './batch.ts'
import type { V } from './batch.ts'
import { trimBatch, type Chunks } from './chunks.ts'
import { fadeLimit } from './region.ts'
import { assembleTrim, buildingStream } from './buildingStream.ts'
import { isSanLuis } from '../sanluis/index.ts'
import { isAzotea } from '../azotea/index.ts'
import { isRecent } from '../recent/sites.ts'
import { isArcada } from '../arcada/index.ts'
import { isAzahar } from '../azahar/site.ts'
import { isCentro } from '../centro/index.ts'
import { isFabrica } from '../fabrica/index.ts'
import { replacesIngenio } from '../ingenio/index.ts'
import { facadeMaterial } from './facade.ts'
import { streetUniforms, streetShader } from '../urban/night.ts'
import { addressRooms, lampUV } from './windows.ts'
import { masonryMaterial, tileFaces } from '../villas/material.ts'
import type { Tiles } from '../villas/material.ts'
import { estate, plan } from '../villas/plan.ts'
import type { Villa } from '../villas/plan.ts'
import { elevations, revealRuns, reveals } from '../villas/facades.ts'
import { roof as villaRoof } from '../villas/roof.ts'
import { terraces, joinery } from '../villas/porches.ts'

const whitewash = [0xfdf7e9, 0xf8f1dd, 0xfffbf3, 0xfff8ed, 0xe6dfd4, 0xf4e5d2, 0xfffaf0, 0xebe2d8]
const oldTown = [...whitewash, 0xf1bb8b, 0xffdfa5, 0xeaac91, 0xffedcd, 0xf4ceab, 0xe4ddd2, 0xf4dcc9]
const clay = [0xf99767, 0xfb9e70, 0xd68859, 0xe37946, 0xf6aa78]
const canvas = [0xfff0cb, 0xeeead3, 0x305645, 0x852723, 0xc5a673, 0xede4db, 0x597980]

interface House {
  x: number
  z: number
  base: number
  floor: number
  floors: number
  tint: number
  roof: number
  style: number
  seed: number
  p: number[]
  store: boolean
  top: number
  pitched: boolean
  area: number
  villa?: Villa
}

function sides(b: House, fn: (x: number, z: number, ux: number, uz: number, length: number, i: number) => void) {
  edges(b.p, (x, z, xx, zz, i) => {
    const length = Math.hypot(xx - x, zz - z)
    if (length > 0.03) fn(x, z, (xx - x) / length, (zz - z) / length, length, i)
  })
}

function walls(h: House, shell: Batch, masonry: Batch, roof: Tiles) {
  const p = h.p
  const shape: THREE.Vector2[] = []
  for (let i = 0; i < p.length; i += 2) shape.push(new THREE.Vector2(p[i], p[i + 1]))
  const top = h.top
  const peak = h.pitched ? Math.min(2.3, Math.sqrt(h.area) * 0.107) : 0
  const center: V = [h.x, top + peak, h.z]
  sides(h, (x, z, ux, uz, w, i) => {
    const xx = x + ux * w,
      zz = z + uz * w
    const a: V = [x, top, z],
      b: V = [xx, top, zz]
    const plain = w < 2.35 || (w < 5.2 && (i + h.seed) % 3 === 1)
    const base = h.base
    const count = Math.max(1, Math.round(w / (h.style === 3 ? 5.6 : 3.75)))
    const style = ((h.seed + i * 11) % 16) + (h.store && w > 4 ? 16 : 0)
    if (plain) masonry.quad([x, base, z], [xx, base, zz], b, a, h.tint, 1, 1, 0, 0, 0.73, 0.97)
    else shell.quad([x, base, z], [xx, base, zz], b, a, h.tint, count, h.floors, 0, style * 16, 0.83, 1)
    masonry.quad(
      [x, base - 5, z],
      [xx, base - 5, zz],
      [xx, base, zz],
      [x, base, z],
      0xac9f91,
      1,
      5,
      -2,
      -5,
      0.44,
      0.87,
    )
    if (peak) {
      const left = roof.vertex(a, h.roof, x * 0.4, z * 0.4)
      const right = roof.vertex(b, h.roof, xx * 0.4, zz * 0.4)
      const apex = roof.vertex(center, h.roof, h.x * 0.4, h.z * 0.4)
      roof.triangle(right, left, apex)
    } else {
      masonry.quad(a, b, [xx, top + 0.51, zz], [x, top + 0.51, z], h.tint)
    }
  })
  if (!peak) {
    const tiles = THREE.ShapeUtils.triangulateShape(shape, [])
    const face = h.style === 0 ? roof : masonry
    const color = h.style === 0 ? h.roof : 0xc1b5a3
    const vertices = shape.map((v) =>
      face.vertex([v.x, top - 0.02, v.y], color, h.style === 0 ? v.x * 0.4 : 0, v.y * 0.4),
    )
    for (const [a, b, c] of tiles) face.triangle(vertices[c], vertices[b], vertices[a])
  }
}

// Tall blocks can contain tens of thousands of vertices in a single house.
// A balcony is self-contained, so a run can also end partway along a floor.
const trimTriangles = 1500

function* details(h: House, parts: Batch, panes: Batch, runs?: THREE.BufferGeometry[]) {
  const rand = random(h.seed * 719)
  const top = h.top
  const metal = h.style === 2 || rand() < 0.45 ? 0x353e3e : 0xeee7db
  const balcony = h.floors > 1 && h.style !== 3
  const cloth = canvas[Math.floor(rand() * canvas.length)]
  const trim = rand() < 0.68 ? 0xf5f0df : 0xd4c3a1
  if (!h.pitched && h.area > 80 && inside(h.x, h.z, h.p)) {
    const w = Math.min(7, Math.sqrt(h.area) * 0.21)
    parts.box(h.x, top + 1.04, h.z, w, 2.08, w * 0.86, h.tint)
    parts.box(h.x, top + 2.12, h.z, w + 0.25, 0.19, w * 0.86 + 0.25, trim)
    parts.cylinder(h.x, top + 2.2, h.z, 0.04, 0.026, 2.01, 4, metal, false)
    parts.box(h.x, top + 3.85, h.z, 1.65, 0.038, 0.052, metal)
  }
  for (let i = 0; i < h.p.length; i += 2) {
    const jNext = (i + 2) % h.p.length
    const x = h.p[i],
      z = h.p[i + 1],
      dx = h.p[jNext] - x,
      dz = h.p[jNext + 1] - z
    const w = Math.hypot(dx, dz)
    if (w < 1.4) continue
    const ux = dx / w,
      uz = dz / w
    const nx = -uz,
      nz = ux
    const point = (u: number, y: number, out: number): V => [x + ux * u + nx * out, y, z + uz * u + nz * out]
    const beam = (
      u: number,
      y: number,
      out: number,
      width: number,
      high: number,
      depth: number,
      color: number,
      enclosed = false,
    ) => {
      const p = point(u, y, out)
      parts.box(p[0], y, p[2], width, high, depth, color, ux, uz, enclosed)
    }
    beam(w / 2, top + (h.pitched ? 0.015 : 0.51), 0, w + 0.19, 0.19, 0.35, h.pitched ? h.roof : trim, true)
    if (w < 2.4 || (w < 5.2 && (i + h.seed) % 3 === 1)) continue
    const count = Math.max(1, Math.round(w / (h.style === 3 ? 5.6 : 3.75)))
    const span = w / count
    if (h.store && w > 4) {
      for (let j = 0; j < count; j++) {
        const u = (j + 0.5) * span
        beam(j * span, h.base + 1.51, 0.06, 0.26, 3.1, 0.24, trim)
        if ((h.seed + i + j * 3) % 4 === 1) continue
        const lip = h.base + 2.52
        const a = u - span * 0.47,
          b = u + span * 0.47
        const stripes = (j + h.seed) % 3 === 2 ? 13 : 1
        for (let s = 0; s < stripes; s++) {
          const l = a + ((b - a) * s) / stripes,
            r = a + ((b - a) * (s + 1)) / stripes
          const color = s % 2 ? 0xf9edcd : cloth
          parts.quad(
            point(l, lip, 1.3),
            point(r, lip, 1.3),
            point(r, lip + 0.53, 0),
            point(l, lip + 0.53, 0),
            color,
          )
          parts.quad(
            point(l, lip - 0.21, 1.3),
            point(r, lip - 0.21, 1.3),
            point(r, lip, 1.3),
            point(l, lip, 1.3),
            color,
          )
        }
      }
    }
    if (!balcony || w < 3.1 || rand() < (h.style === 1 ? 0.12 : 0.29)) continue
    const modern = h.style === 1
    const groups = modern ? Math.ceil(count / 4) : count
    const width = w / groups
    const d = modern ? 1.28 : 0.78
    for (let f = 1; f < h.floors; f++) {
      const y = h.base + h.floor * f + 0.2
      for (let j = 0; j < groups; j++) {
        if (!modern && (i + j + h.seed) % 4 === 1) continue
        const mid = width * (j + 0.5),
          size = width * (modern ? 0.978 : 0.78)
        const a = mid - size * 0.5,
          b = mid + size * 0.5
        beam(mid, y, d / 2 - 0.06, size, 0.19, d + 0.18, trim, true)
        beam(mid, y + 1.03, d, size, 0.061, 0.081, metal)
        const posts = Math.ceil(size / (modern ? 1.9 : 1.45))
        for (let k = 0; k <= posts; k++) {
          const u = a + (size * k) / posts
          parts.quad(
            point(u - 0.026, y + 0.09, d + 0.02),
            point(u + 0.026, y + 0.09, d + 0.02),
            point(u + 0.026, y + 1.04, d + 0.02),
            point(u - 0.026, y + 1.04, d + 0.02),
            metal,
          )
        }
        panes.quad(
          point(a, y + 0.12, d),
          point(b, y + 0.12, d),
          point(b, y + 0.99, d),
          point(a, y + 0.99, d),
          modern ? 0x84a3ad : 0x536868,
          1,
          1,
          0,
          0,
          0.7,
        )
        for (const u of [a, b]) beam(u, y + 1.02, d / 2, 0.06, 0.055, d, metal)
        if (rand() > 0.65) {
          beam(a + 0.57, y + 0.87, d + 0.1, 0.9, 0.22, 0.29, 0xa05737)
          parts.cylinder(
            x + ux * (a + 0.56) + nx * (d + 0.1),
            y + 0.92,
            z + uz * (a + 0.56) + nz * (d + 0.1),
            0.34,
            0.25,
            0.18,
            6,
            rand() > 0.6 ? 0x983159 : 0x4e672f,
          )
        }
        if (runs && parts.count >= trimTriangles) {
          runs.push(parts.build())
          yield
        }
      }
    }
  }
}

// Each of these batches uses world-space vertices on ordinary meshes.
// Keep the underlying material's shader edits and cache identity (tile,
// facade or plain trim) when adding the shared, height-aware street field.
function lightWalls(
  material: THREE.MeshLambertMaterial,
  streets: Assets['streets'],
  night: THREE.IUniform<number>,
) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '|streetWall'
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, streetUniforms(streets), { wallNight: night })
    shader.vertexShader =
      'varying vec4 vWallWorld;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvWallWorld = vec4(position, uv.x == ${lampUV}. ? uv.y : 0.);`,
      )
    shader.fragmentShader =
      streetShader +
      'uniform float wallNight; varying vec4 vWallWorld;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if (wallNight > 0.) {
          vec3 wallNormal = inverseTransformDirection(normal, viewMatrix);
          vec3 fixture = vec3(1., .62, .35) * vWallWorld.w;
          outgoingLight += diffuseColor.rgb * (streetWall(vWallWorld.xyz, wallNormal) + fixture) * wallNight;
        }
        #include <opaque_fragment>
      `,
      )
  }
}

export class Buildings {
  readonly arcadaMaterials: { facades: THREE.Material; stone: THREE.Material; flat: THREE.Material }
  readonly wallLight: THREE.IUniform<number> = { value: 0 }
  root = new THREE.Group()
  private shells: Chunks<House>
  private extras: Chunks<House>
  constructor({ textures, streets }: Assets) {
    const facades = facadeMaterial(textures, streets, this.wallLight)
    const flat = colorMaterial()
    const stone = masonryMaterial(textures.tile, textures.plaster)
    this.arcadaMaterials = { facades, stone, flat }
    for (const material of [facades, stone, flat]) lightWalls(material, streets, this.wallLight)
    const glass = colorMaterial()
    glass.transparent = true
    glass.opacity = 0.56
    glass.depthWrite = false
    this.shells = buildingStream<House>(152, function* (group, houses, slice) {
      const wallsBatch = new Batch(),
        masonry = new Batch(),
        roof = tileFaces(masonry)
      let threshold = 900
      for (const b of houses) {
        if (slice && wallsBatch.count + masonry.count >= threshold) {
          threshold = wallsBatch.count + masonry.count + 900
          yield
        }
        if (!estate(b)) {
          walls(b, wallsBatch, masonry, roof)
          continue
        }
        const villa = (b.villa ??= plan(b, streets))
        elevations(villa, wallsBatch, masonry)
        villaRoof(villa, masonry, roof)
        terraces(villa, masonry, roof)
      }
      if (slice) yield
      const shell = wallsBatch.addTo(group, facades, true)
      if (shell) addressRooms(shell.geometry)
      trimBatch(shell, 48, { fade: fadeLimit })
      if (slice && shell) yield
      trimBatch(masonry.addTo(group, stone, true), 48, { fade: fadeLimit })
    })
    this.extras = buildingStream<House>(66, function* (group, houses, slice) {
      const geometry = new Batch(),
        panes = new Batch()
      const runs: THREE.BufferGeometry[] = []
      for (const b of houses) {
        if (!estate(b)) yield* details(b, geometry, panes, slice ? runs : undefined)
        else {
          const villa = (b.villa ??= plan(b, streets))
          // Window reveals alone can exceed a full run on a surveyed villa.
          // Leave room on either side for neighbouring detail and joinery.
          if (slice && geometry.count >= trimTriangles / 3) {
            runs.push(geometry.build())
            yield
          }
          if (slice) {
            for (const run of revealRuns(villa, geometry, trimTriangles)) {
              runs.push(run)
              yield
            }
          } else reveals(villa, geometry)
          if (slice && geometry.count >= trimTriangles / 3) {
            runs.push(geometry.build())
            yield
          }
          joinery(villa, geometry, panes)
        }
        if (slice && geometry.count >= trimTriangles) {
          runs.push(geometry.build())
          yield
        }
      }
      if (slice && runs.length && geometry.count) {
        runs.push(geometry.build())
        yield
      }
      assembleTrim(group, flat, geometry, runs)
      panes.addTo(group, glass)
    })
    let seed = 0
    for (const b of streets.buildingSlots) {
      const floors = b[0],
        style = b[1],
        p = b.slice(2)
      const { x, z } = centroid(p)
      const rand = random(++seed * 1967)
      // Keep the original collision outlines and seeds for bespoke models.
      if (
        formerPool(b) ||
        isAzahar(b) ||
        isArcada(b) ||
        isRecent(b) ||
        isAzotea(b) ||
        isSanLuis(b) ||
        isCentro(b) ||
        isFabrica(b) ||
        replacesIngenio(x, z)
      )
        continue
      let signed = 0,
        min = Infinity,
        max = -Infinity
      edges(p, (px, pz, xx, zz) => {
        signed += px * zz - xx * pz
        const y = streets.height(px, pz)
        min = Math.min(min, y)
        max = Math.max(max, y)
      })
      if (signed > 0) {
        // Orient the outward normal of every face consistently.
        for (let i = 0, j = p.length - 2; i < j; i += 2, j -= 2) {
          const a = p[i],
            c = p[i + 1]
          p[i] = p[j]
          p[i + 1] = p[j + 1]
          p[j] = a
          p[j + 1] = c
        }
      }
      const area = Math.abs(signed) * 0.5
      const palette = style === 2 ? oldTown : whitewash
      const tint = palette[Math.floor(rand() * palette.length)]
      const roof = clay[Math.floor(rand() * clay.length)]
      const floor = style === 3 ? 3.84 : 3.09 + rand() * 0.26
      const base = min + (max - min) * 0.43 + 0.12
      const pitched =
        (style === 0 || (style === 2 && floors < 4)) && p.length <= 14 && inside(x, z, p) && rand() < 0.84
      const store = style === 3 || (style === 2 && rand() < 0.68) || (style === 1 && z < 160 && rand() < 0.52)
      const house = {
        x,
        z,
        base,
        floor,
        floors,
        area,
        tint,
        roof,
        style,
        seed,
        p,
        store,
        top: base + floor * floors,
        pitched,
      }
      this.shells.add(x, z, house)
      this.extras.add(x, z, house)
    }
    this.root.add(this.shells.root, this.extras.root)
  }

  update(x: number, z: number, range: number, detail: number) {
    this.shells.update(x, z, range)
    this.extras.update(x, z, detail)
  }
}
