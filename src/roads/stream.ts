import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { disposeGeometry } from '../world/chunks.ts'
import { TILE } from '../world/surface.ts'
import type { RoadLights } from '../view/road-lights.ts'
import { paintMaterial } from './paint.ts'
import type { Mark, Projection } from './paint.ts'
import { buildPosts, signMaterial } from './signs.ts'
import type { Post } from './sites.ts'

interface Cell {
  x: number
  z: number
  lines: Mark[]
  posts: Post[]
  last: number
  building?: Generator<void, THREE.Group>
  group?: THREE.Group
}

/** Same partition and retention as world chunks, but project the next block
 * a few decals at a time before it becomes visible. An initial load or
 * teleport can finish a partial batch synchronously, with no holes. */
export function streaming(
  assets: Assets,
  projection: Projection,
  map: THREE.Texture,
  marks: Mark[],
  posts: Post[],
  lights: RoadLights,
  rain: THREE.IUniform<number>,
) {
  const root = new THREE.Group(),
    cells = new Map<number, Cell>()
  const paint = paintMaterial(map, assets, lights, rain),
    metal = signMaterial(map)
  function cell(x: number, z: number) {
    const i = Math.floor(x / TILE),
      j = Math.floor(z / TILE)
    const id = i * 65536 + j
    let c = cells.get(id)
    if (!c) {
      c = { x: (i + 0.5) * TILE, z: (j + 0.5) * TILE, lines: [], posts: [], last: 0 }
      cells.set(id, c)
    }
    return c
  }
  for (const m of marks) cell((m.a.x + m.b.x) / 2, (m.a.z + m.b.z) / 2).lines.push(m)
  for (const p of posts) cell(p.x, p.z).posts.push(p)

  function* build(c: Cell) {
    const group = new THREE.Group(),
      b = new Batch()
    for (let i = 0; i < c.lines.length; i++) {
      if (i && i % 12 === 0) yield
      projection.stamp(b, c.lines[i])
    }
    if (b.count) {
      yield
      const mesh = b.addTo(group, paint)!
      mesh.name = 'Marcas viales'
      mesh.renderOrder = -2
    }
    if (c.posts.length) {
      yield
      yield* buildPosts(group, c.posts, assets.streets, metal)
    }
    return group
  }

  function advance(c: Cell, visible: boolean) {
    const builder = (c.building ??= build(c))
    do {
      const result = builder.next()
      if (result.done) {
        c.group = result.value
        c.group.visible = visible
        root.add(c.group)
        c.building = undefined
        break
      }
    } while (visible)
  }

  let tick = 0
  return {
    root,
    update(x: number, z: number, far: number, evening: boolean) {
      tick++
      metal.emissive.setScalar(evening ? 0.016 : 0)
      const limit = far + TILE * Math.SQRT1_2,
        visible = limit * limit,
        outer = (limit + 118) ** 2
      let closest = outer,
        next: Cell | undefined
      for (const c of cells.values()) {
        const d = (x - c.x) ** 2 + (z - c.z) ** 2
        if (c.group) c.group.visible = d <= visible
        if (d < outer) {
          c.last = tick
          if (c.group) continue
          if (d <= visible) advance(c, true)
          else if (d < closest) {
            closest = d
            next = c
          }
        } else if (tick - c.last > 90 && (c.group || c.building)) {
          if (c.group) disposeGeometry(c.group)
          c.group = c.building = undefined
        }
      }
      if (next) advance(next, false)
    },
  }
}
