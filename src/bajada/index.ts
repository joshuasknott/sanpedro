import * as THREE from 'three'
import { finish, finishes, Work } from '../estates/finishes.ts'
import { random } from '../math.ts'
import { treeAtlas } from '../trees/atlas.ts'
import { geometry } from '../trees/geometry.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { gardens, raisedBed } from './gardens.ts'
import { access, palms, parapet, returns, wall } from './sites.ts'
import { retaining } from './stone.ts'
import { surface } from './surface.ts'

const lime = 0xefece2

export function createBajada({ streets, textures }: Assets): District {
  const root = new THREE.Group()
  root.name = 'Calle 6A · bajada a la playa'
  const main = new Work(),
    detail = new Batch()
  const solids: District['solids'] = []
  const ground = streets.surface
  const rand = random(66496)

  function barrier(line: typeof wall, r: number) {
    const n = Math.ceil(line.length / (1.85 * r))
    for (let i = 0; i <= n; i++) solids.push({ ...line.at((line.length * i) / n), r })
  }

  // Calle 6A looking west, Wikiloc 77266916. The lowered middle of
  // each bay is a real curved sill, with the lattice set back behind it.
  const bays = 14,
    pitch = wall.length / bays
  barrier(wall, 0.21)
  for (let i = 0; i <= bays; i++) {
    const s = i * pitch
    const p = wall.at(s),
      y = ground(p.x, p.z)
    const pier = (h: number, w: number, height: number, color: number) =>
      main.box(p.x, y + h, p.z, w, height, w, color, wall.ux, wall.uz)
    pier(1.3, 0.4, 3.02, lime)
    pier(2.81, 0.46, 0.09, 0xc0b59e)
    pier(2.88, 0.51, 0.07, 0xf3ecdd)
    if (i === bays) break

    const end = wall.at(s + pitch)
    const rise = ground(end.x, end.z) - y
    const v = (t: number, h: number, d: number): V => {
      const q = wall.at(s + pitch * t, d)
      return [q.x, y + h + rise * t, q.z]
    }
    // Two layers of openwork give parallax through the holes at walking height.
    for (const d of [-0.066, 0.066]) {
      detail.quad(
        v(0, 1.43, d),
        v(1, 1.43, d),
        v(1, 2.65, d),
        v(0, 2.65, d),
        d > 0 ? 0xdec699 : 0xaf986e,
        3.5,
        0.488,
        0,
        0.506,
        0.71,
        0.98,
      )
    }
    const mid = v(0.5, 2.68, 0)
    main.box(...mid, pitch, 0.115, 0.23, 0xd9caac, wall.ux, wall.uz, true)

    // Sample in angle so more of the segments fall near the steep haunches.
    const cut = (j: number) => {
      const a = (j * Math.PI) / 16,
        t = 0.5 - 0.46 * Math.cos(a)
      const h = 2.67 - 1.16 * Math.sin(a)
      return {
        u: ((i + t) * pitch) / 3.1,
        face: v(t, h, 0.15),
        back: v(t, h, -0.15),
        foot: v(t, -0.16, 0.15),
        rear: v(t, -0.16, -0.15),
      }
    }
    let a = cut(0)
    for (let j = 1; j <= 16; j++) {
      const b = cut(j)
      main.face(a.foot, b.foot, b.face, a.face, lime, finish.lime, b.u - a.u, a.u, 0.61, 1.04)
      main.face(a.rear, b.rear, b.back, a.back, lime, finish.lime, b.u - a.u, a.u, 0.54)
      main.quad(a.face, b.face, b.back, a.back, 0xd6cab1)
      a = b
    }
  }

  barrier(parapet, 0.36)
  solids.push({ ...parapet.at(0, -0.4), r: 0.26 })
  retaining(main, detail, ground)

  // Clipped roadside hedges return around the eastern plot. Their low,
  // lime-rendered bases follow the fall of the road towards the beach.
  for (const line of returns) {
    barrier(line, 0.45)
    const n = Math.ceil(line.length / 0.93)
    const section = (i: number) => {
      const s = (line.length * i) / n
      const p = line.at(s),
        y = ground(p.x, p.z)
      const v = (h: number, d: number): V => {
        const q = line.at(s, d)
        return [q.x, y + h, q.z]
      }
      const h = 1.83 + rand() * 0.078 + Math.sin(s * 0.42) * 0.086
      const width = 0.37 + rand() * 0.065
      return [
        v(-0.2, width),
        v(0.46, width),
        v(h - 0.09, width),
        v(h, 0.23),
        v(h, -0.24),
        v(h - 0.13, -width),
        v(0.46, -width),
        v(-0.2, -width),
      ]
    }
    let a = section(0)
    for (let i = 1; i <= n; i++) {
      const b = section(i)
      for (let j = 0; j < 7; j++) {
        const base = j === 0 || j === 6
        main.face(
          a[j],
          b[j],
          b[j + 1],
          a[j + 1],
          base ? lime : 0x64864b,
          base ? finish.lime : finish.privet,
          0.38,
          i * 0.38,
          j < 2 ? 0.51 : 1,
          j >= 5 ? 0.51 : 1,
        )
      }
      const tip = (p: V): V => [p[0], p[1] + 0.08 + rand() * 0.16, p[2]]
      main.spray(a[3], b[3], tip(b[3]), tip(a[3]), 0x70964c, i % 2)
      for (const end of [a, b]) {
        if (end === a ? i !== 1 : i !== n) continue
        main.quad(end[0], end[7], end[6], end[1], lime)
        main.face(end[1], end[6], end[5], end[2], 0x617e42, finish.privet, 0.42, 0, 0.54)
        main.quad(end[2], end[5], end[4], end[3], 0x526c3c)
      }
      a = b
    }
  }

  const turf = colorMaterial(textures.lawn)
  turf.polygonOffset = true
  turf.polygonOffsetFactor = turf.polygonOffsetUnits = -1
  gardens(main, ground).addTo(root, turf)
  main.addTo(root, finishes(), true)
  detail.addTo(root, surface(), true)
  // Use the same cached tree atlas as the rest of town. Collision probes
  // run in Node without an image loader or a canvas.
  const trees =
    typeof document === 'undefined'
      ? undefined
      : new THREE.InstancedMesh(geometry('date', 1), colorMaterial(treeAtlas(textures)), palms.length)
  for (const [i, [s, d, scale]] of palms.entries()) {
    const p = access.at(s, d)
    solids.push({ ...p, r: 0.42 * scale })
    if (!trees) continue
    const transform = new THREE.Matrix4().makeRotationY(i * 2.39)
    transform.scale(new THREE.Vector3(scale, scale * (0.9 + rand() * 0.24), scale))
    transform.setPosition(p.x, ground(p.x, p.z) + raisedBed(-s, d), p.z)
    trees.setMatrixAt(i, transform)
  }
  if (trees) {
    trees.material.alphaTest = 0.29
    trees.castShadow = trees.receiveShadow = true
    root.add(trees)
  }
  root.visible = false
  return {
    root,
    solids,
    update(x, z, _time, range) {
      root.visible = (x + 562) ** 2 + (z - 1401) ** 2 < (range + 61) ** 2
    },
  }
}
