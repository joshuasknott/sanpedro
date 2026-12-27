import * as THREE from 'three'
import { Grid } from '../math.ts'
import { ink, uv } from '../roads/atlas.ts'
import { Projection } from '../roads/paint.ts'
import { shift } from '../roads/path.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, type V } from '../world/batch.ts'
import { pavingStyle } from '../world/pavers.ts'
import { TILE } from '../world/surface.ts'
import { patina, wearMap, wearUV } from './patina.ts'
import { details, type Detail } from './placement.ts'

// Projection already clips to type 1 asphalt and interpolates height and
// UVs on the rendered triangles. Convert its single-cell UVs to our atlas
// at the vertex boundary, leaving the shared road paint code untouched.
const symbol = ink.triangle
const [u0, v0] = uv(symbol, 0, 0),
  [u1, v1] = uv(symbol, 1, 1)
class Decals extends Batch {
  slot = 0
  override vertex(p: V, colour: number, u = 0, v = 0, light = 1) {
    const s = (u - u0) / (u1 - u0),
      t = (v - v0) / (v1 - v0)
    const [x, y] = wearUV(this.slot, s, t)
    return super.vertex(p, colour, x, y, light)
  }
}

function build(assets: Assets, projection: Projection, items: readonly Detail[]) {
  const index = assets.streets.index,
    hit = { kind: 0 }
  function surface(p: Detail, offset: number, along: number, kind: number) {
    const q = shift(p, offset, along)
    index?.sample(q.x, q.z, hit)
    return hit.kind === kind
  }
  const out = new Decals()
  function stamp(item: Detail) {
    const { length, width, slot } = item
    out.slot = slot
    projection.stamp(out, {
      a: shift(item, 0, -length / 2),
      b: shift(item, 0, length / 2),
      width,
      slot: symbol,
      colour: 0xffffff,
      cycle: false,
    })
  }
  for (const item of items) {
    const { length, width, slot } = item
    const snap = assets.streets.nearest(item.x, item.z)
    if (slot === 2 && index && snap) {
      const side = Math.sign(snap.offset)
      if (
        !surface(item, side * 0.47, 0, 2) ||
        !surface(item, (side * width) / 2, -length / 2, 1) ||
        !surface(item, (side * width) / 2, length / 2, 1)
      )
        continue
    }
    if (snap && pavingStyle(snap.segment)) {
      const { main, gutter } = patina(item, snap)
      if (gutter && surface(gutter, 0.38, -0.6, 2) && surface(gutter, 0.38, 0.6, 2)) stamp(gutter)
      stamp(main)
    } else stamp(item)
  }
  return out.build()
}

export function createRoadwear(assets: Assets) {
  const root = new THREE.Group(),
    projection = new Projection(assets)
  root.name = 'Registros, imbornales y reparaciones'
  const grid = new Grid<Detail>(TILE),
    active = new Map<readonly Detail[], THREE.Mesh>()
  for (const d of details(assets.streets)) grid.add(d.x, d.z, d, 0)
  // The original procedural relief is baked by atlas.ts, avoiding a
  // half-million pixel CPU pass during town construction.
  const map = wearMap(assets.textures.castings.image as HTMLImageElement)
  map.name = 'Fundición y asfalto'
  map.flipY = false
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const material = new THREE.MeshLambertMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -0.45,
    polygonOffsetUnits: -1,
  })
  const far = { value: 60 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wearFar = far
    shader.fragmentShader =
      'uniform float wearFar;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.a *= 1.0 - smoothstep(wearFar * 0.59, wearFar, length(vViewPosition));
        if (diffuseColor.a < 0.003) discard;`,
      )
  }
  // The padded diameter is smaller than a tile. A maximum of four
  // merged meshes are visible, with a little hysteresis on reversals.
  let lastX = Infinity,
    lastZ = Infinity,
    lastRadius = -1
  return {
    root,
    solids: [] as [],
    update(x: number, z: number, _time: number, range: number, _evening = false, detail = 115) {
      far.value = Math.min(range, 40 + detail * 0.2, 67)
      const radius = Math.ceil(far.value) + 12
      if (lastRadius === radius && Math.abs(lastX - x) < 4 && Math.abs(lastZ - z) < 4) return
      lastX = x
      lastZ = z
      lastRadius = radius
      for (const [items, mesh] of active) {
        mesh.visible = false
        const dx = (Math.floor(items[0].x / TILE) + 0.5) * TILE - x
        const dz = (Math.floor(items[0].z / TILE) + 0.5) * TILE - z
        if (Math.max(Math.abs(dx), Math.abs(dz)) > TILE + 50) {
          mesh.geometry.dispose()
          root.remove(mesh)
          active.delete(items)
        }
      }
      for (let i = Math.floor((x - radius) / TILE); i <= Math.floor((x + radius) / TILE); i++) {
        for (let j = Math.floor((z - radius) / TILE); j <= Math.floor((z + radius) / TILE); j++) {
          const items = grid.at(i * TILE, j * TILE)
          if (!items.length) continue
          let mesh = active.get(items)
          if (!mesh) {
            mesh = new THREE.Mesh(build(assets, projection, items), material)
            mesh.renderOrder = -1
            mesh.receiveShadow = true
            active.set(items, mesh)
            root.add(mesh)
          }
          mesh.visible = true
        }
      }
    },
  }
}
