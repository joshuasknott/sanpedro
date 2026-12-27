import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch, finish } from '../landmarks/geometry.ts'
import { churchSurface, roof } from '../landmarks/roof.ts'
import { elevations, honey, lime, timber } from './elevations.ts'
import { inscription, porch } from './porch.ts'

// Plaza de la Iglesia 1. © OpenStreetMap contributors, ODbL, way 322946471.
// https://www.openstreetmap.org/way/322946471
// Obra derivada de PNOA Máxima Actualidad, CC BY 4.0 scne.es. Hip and roof lights:
// https://www.ign.es/wms-inspire/pnoa-ma EPSG:4326 36.48650,-4.99045,36.48750,-4.98909
// Municipal use and the balcony in the 2026–27 Christmas programme:
// https://www.marbella.es/web/cultura/historia/spa/la-villa-de-san-luis.html
// https://www.marbella.es/images/Agenda/fiestas/navidad-26-27/sanpedroalcantara.pdf
// Front elevation, rejas, ramp, dormers, flags. No reference images distributed.
// https://www.marbella24horas.es/images/noticias/mini1-1737402461.jpg
// https://www.sanpedroalcantara.es/wp-content/uploads/2023/10/IMG_0998.jpg
// https://olveradiary.blogspot.com/2014/01/san-pedro-alcantara.html
// Heights, hidden elevations and joinery are interpretations.

// Skip only the generic mesh. Streets keeps the surveyed walls and tree exclusion.
export function isSanLuis(b: number[]): boolean {
  return b.length === 20 && b[2] === -157.83 && b[3] === -802.49
}

const yaw = Math.atan2(3.89, 18.39),
  c = Math.cos(yaw),
  s = Math.sin(yaw)
const X = -164.55,
  Z = -788.855,
  door = -0.215
function world(u: number, v: number) {
  return { x: X + u * c + v * s, z: Z - u * s + v * c }
}

function dormer(m: Batch, fine: Batch) {
  m.box(lime, 0, 9.261, -1.786, 1.186, 1.516, 3.572)
  m.tri(lime, [-0.593, 10.019, 0], [0.593, 10.019, 0], [0, 10.357, 0])
  m.box(timber, 0, 9.31, 0.024, 0.876, 0.988, 0.062)
  for (const side of [-1, 1]) {
    for (const h of [9.098, 9.533]) m.box(0x424449, 0.205 * side, h, 0.058, 0.347, 0.399, 0.022)
    const x = 0.764 * side
    m.quad(0xac724c, [x, 9.922, 0.171], [0, 10.357, 0.171], [0, 10.357, -4.69], [x, 9.922, -3.53])
    fine.quad(0x704229, [x, 9.922, 0.17], [0, 10.357, 0.17], [0, 10.247, 0.17], [x, 9.812, 0.17])
    fine.tube(timber, [x, 9.852, 0.157], [x, 9.852, -3.57], 0.073, 5, 0.073, true)
    for (let i = 0; i < 12; i++) {
      const z = 0.096 - i * 0.301
      fine.tube(i % 3 ? 0xc0885f : 0xd49a71, [x, 9.932, z], [0, 10.366, z], 0.097, 6, 0.093, true)
    }
  }
  m.tube(0xcf9160, [0, 10.36, 0.191], [0, 10.36, -4.71], 0.091, 6, 0.09, true)
}

// At the far edge of town retain the ochre rhythm, balcony and roof silhouette
// in one draw. Both front and rear window rows share a single flat profile.
function silhouette() {
  const m = new Batch()
  m.box(lime, 0, 3.91, 0, 18.76, 8.82, 11.94)
  m.box(honey, 0, 0.2, 0, 18.84, 1.36, 12.02)
  m.box(honey, door, 4.92, 6.94, 3.53, 0.23, 2)
  function row(count: number) {
    for (let i = -count; i <= count; i++)
      for (const y of [1.73, 5.36]) {
        const x = 3.34 * i
        m.quad(honey, [x - 1, y, 0.04], [x + 1, y, 0.04], [x + 1, y + 2.35, 0.04], [x - 1, y + 2.35, 0.04])
        m.quad(
          0x52453e,
          [x - 0.65, y, 0.08],
          [x + 0.65, y, 0.08],
          [x + 0.65, y + 1.94, 0.08],
          [x - 0.65, y + 1.94, 0.08],
        )
      }
  }
  for (const t of [-1, 1]) {
    m.elevation(0, 5.97 * t, t === 1 ? 0 : Math.PI, () => row(2))
    m.elevation(9.38 * t, 0, (t * Math.PI) / 2, () => row(1))
    m.quad(0xb58360, [-9.55, 8.32, 6.115 * t], [9.55, 8.32, 6.115 * t], [3.435, 10.69, 0], [-3.435, 10.69, 0])
    m.tri(0xa37659, [9.55 * t, 8.32, -6.115], [9.55 * t, 8.32, 6.115], [3.435 * t, 10.69, 0])
    for (const x of t === 1 ? [-3.3, 0, 3.3] : [-3.3, 3.3]) {
      m.box(lime, x, 9.27, 3.62 * t, 1.19, 1.5, 3.2)
      m.box(timber, x, 9.31, 5.24 * t, 0.876, 0.988, 0.062)
      for (const u of [x - 0.764, x + 0.764])
        m.quad(0xac724c, [u, 9.92, 5.39 * t], [x, 10.36, 5.39 * t], [x, 10.36, 0.51 * t], [u, 9.92, 1.69 * t])
    }
  }
  return m
}

export function createSanLuis({ streets }: Assets) {
  const root = new THREE.Group()
  root.name = 'Villa de San Luis · Plaza de la Iglesia'
  const toe = world(door - 8.012, 1.65),
    base = streets.surface(X, Z)
  root.position.set(X, base, Z)
  root.rotation.y = yaw
  const shell = new Batch((x, y, z) => [(x + z) / 5, 0.392 + y * 0.038]),
    fine = new Batch()
  elevations(shell, fine, door)
  shell.elevation(door, 0, 0, () =>
    fine.elevation(door, 0, 0, () => porch(shell, fine, streets.surface(toe.x, toe.z) - base + 0.004)),
  )
  for (const side of [-1, 1]) {
    const angle = side === 1 ? 0 : Math.PI,
      z = -5.97 + side * 5.22
    for (const x of side === 1 ? [-3.3, 0, 3.3] : [-3.3, 3.3])
      shell.elevation(x, z, angle, () => fine.elevation(x, z, angle, () => dormer(shell, fine)))
  }
  const material = finish(churchSurface(), 0.84)
  material.emissiveIntensity = 0
  const walls = shell.mesh('Villa · cal y albero', material)
  const details = fine.mesh('Villa · carpintería y forja', material)
  const letters = inscription()
  letters.position.x = door
  const tiles = new Batch()
  roof(tiles, 12.23, 19.1, 0, 8.4, 0.37)
  const tiled = tiles.mesh('Villa · teja curva', material)
  tiled.geometry.rotateY(Math.PI / 2).translate(0, 0, -5.97)
  const distant = silhouette().mesh('Villa · vista lejana', material)
  distant.geometry.translate(0, 0, -5.97)
  distant.visible = false
  root.add(walls, tiled, distant, details, letters)

  // Only the exposed stair cheeks, treads and ramp project beyond the OSM wall.
  const solids = []
  for (let i = 0; i < 6; i++)
    for (const v of [2.09, 2.62, 3.02]) solids.push({ ...world(door - 1.5 + 0.6 * i, v), r: 0.325 })
  for (let i = 0; i < 10; i++) solids.push({ ...world(door - 7.53 + 0.602 * i, 0.958), r: 0.709 })

  function update(x: number, z: number, _time: number, range: number, evening = false, detail = 110) {
    const d2 = (x - X) ** 2 + (z - Z) ** 2
    root.visible = d2 < (range + 16) ** 2
    if (!root.visible) return
    details.visible = d2 < (detail + 16) ** 2
    letters.visible = d2 < 70 ** 2
    walls.visible = tiled.visible = d2 < (detail + 75) ** 2
    distant.visible = !tiled.visible
    material.emissiveIntensity = evening ? 0.91 : 0
  }
  return { root, update, solids }
}
