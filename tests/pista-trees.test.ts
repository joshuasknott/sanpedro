import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { alamedaRings } from '../src/estates/alameda.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { poolTerraces } from '../src/estates/pools.ts'
import { distance, inside } from '../src/math.ts'
import { pistaRing } from '../src/recent/pista.ts'
import { geometry } from '../src/trees/geometry.ts'
import { inPistaBed, pistaGardens } from '../src/trees/pista.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const all = plantings(streets)
const local = ({ x, z }: { x: number; z: number }) => x > -1061 && x < -969 && z >= 1464 && z < 1671
const plants = all.plants.filter(local)
const solids = all.solids.filter(local)
const garden = plants.filter(({ x, z }) => pistaGardens.some((p) => x === p[1] && z === p[2]))

test('the west screen replaces only the lawn scatter, with no orphaned trunks', () => {
  assert.equal(garden.length, pistaGardens.length)
  for (const [x, z] of [
    [-1016.4, 1480.6],
    [-1021.25, 1481.25],
    [-1018.75, 1481.25],
  ])
    assert.ok(inPistaBed(x, z))
  assert.ok(!plants.some(({ x, z }) => inPistaBed(x, z)))
  assert.ok(!solids.some(({ x, z }) => inPistaBed(x, z)))
  for (const [kind, x, z] of pistaGardens) {
    const group = plants.filter((p) => distance(p, { x, z }) < 1.2)
    assert.equal(group.length, 1)
    assert.equal(group[0].kind, kind)
    const trunks = solids.filter((p) => distance(p, { x, z }) < 1.2)
    assert.equal(trunks.length, kind === 'hedge' || kind === 'oleander' ? 0 : 1)
    if (trunks.length) assert.equal(distance(trunks[0], { x, z }), 0)
  }
  // East wood, south return, original drive trees and the new recess citrus.
  for (const [kind, x, z] of [
    ['gum', -991.8, 1475.8],
    ['carob', -988.6, 1495.8],
    ['orange', -988.75, 1508.75],
    ['gum', -993.75, 1518.75],
    ['carob', -1001.25, 1523.75],
    ['carob', -1033.2, 1518.2],
    ['date', -1021.25, 1513.75],
    ['orange', -1022.84, 1535.64],
  ] as const) {
    assert.ok(plants.some((p) => p.x === x && p.z === z && p.kind === kind))
    assert.ok(solids.some((p) => p.x === x && p.z === z))
  }
})

function court(u: number, d: number) {
  const c = Math.cos(0.045),
    s = Math.sin(0.045)
  return [-1004.4 + u * c + d * s, 1495.32 - u * s + d * c]
}

test('high crowns reach over both ends of the east fence and the north return', (t) => {
  // Measure the projected crown meshes before alpha cutouts. Sample the
  // fence every half metre, starting above the top of the wire.
  const material = new MeshBasicMaterial({ side: DoubleSide })
  for (const level of [0, 1] as const) {
    const crowns = garden
      .filter((p) => nearPolygon(p.x, p.z, pistaRing, 9) && p.kind !== 'hedge' && p.kind !== 'oleander')
      .map(({ kind, x, z, width, height, yaw }) => {
        const mesh = new Mesh(geometry(kind, level), material)
        mesh.position.set(x, streets.surface(x, z), z)
        mesh.scale.set(width, height, width)
        mesh.rotation.y = yaw
        mesh.updateMatrixWorld()
        return mesh
      })
    const up = new Raycaster(new Vector3(), new Vector3(0, 1, 0), 3.5, 25)
    const covered = (u: number, d: number) => {
      const [x, z] = court(u, d)
      up.ray.origin.set(x, streets.surface(x, z), z)
      return up.intersectObjects(crowns, false).length > 0
    }
    let north = 0,
      east = 0
    for (let i = -18; i < 18; i++) if (covered(i * 0.5 + 0.25, -18.27)) north += 0.5
    for (let i = -36; i < 36; i++) if (covered(9.14, i * 0.5 + 0.25)) east += 0.5
    t.diagnostic(`Level ${level} canopy over ${east} m east and ${north} m north`)
    assert.ok(north >= 6 && east >= 23)
    for (const side of [-1, 1]) {
      assert.ok([10, 11, 12, 13, 14].some((d) => covered(6.5, side * d)))
    }
    for (const mesh of crowns) mesh.geometry.dispose()
  }
  material.dispose()
})

test('full sway leaves the pitch, gate, alameda paving and pool deck clear', (t) => {
  const walls: Solid[] = []
  layout(walls)
  const gate = [...court(8, -1.1), ...court(14, -1.1), ...court(14, 1.1), ...court(8, 1.1)]
  const deck = poolTerraces(streets).find((p) => inside(-1002, 1588, p))!
  const paths = [pistaRing, gate, ...alamedaRings, deck]
  const triangles = [0, 0]
  for (const kind of new Set(garden.map((p) => p.kind))) {
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      const { position: a, treeShape: b } = mesh.attributes
      for (const tree of garden.filter((p) => p.kind === kind)) {
        const { x, z, yaw, width, height } = tree
        const nearby = paths.filter((poly) => nearPolygon(x, z, poly, 10.5))
        const wall = walls.filter((p) => distance(tree, p) < 10.5 + p.r)
        const c = Math.cos(yaw) * width,
          s = Math.sin(yaw) * width,
          y = streets.surface(x, z)
        triangles[level] += mesh.index!.count / 3
        for (let i = 0; i < a.count; i++) {
          for (const sign of [-1, 1]) {
            const u = a.getX(i) + sign * b.getX(i),
              v = a.getZ(i) + sign * b.getZ(i)
            const px = x + c * u + s * v,
              pz = z - s * u + c * v
            assert.ok(!streets.inBuilding(px, pz))
            if (height * (a.getY(i) + sign * b.getY(i)) + y - streets.surface(px, pz) > 3.5) continue
            for (const poly of nearby) assert.ok(!nearPolygon(px, pz, poly, 0.3), kind + ' at ' + [x, z])
            for (const p of wall) assert.ok(Math.hypot(px - p.x, pz - p.z) > p.r + 0.3)
          }
        }
      }
      mesh.dispose()
    }
  }
  t.diagnostic(`${triangles[0]} near and ${triangles[1]} mid triangles across the whole lot`)
  assert.ok(triangles[0] < 8500 && triangles[1] < 1700)
})
