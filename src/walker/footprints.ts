import * as THREE from 'three'
import { ease, random } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { covered } from './decks.ts'

// Match the gum sole in tailor.ts (dimensions in mm). The toe curls up,
// the arch bears little weight and sand closes over most of the tread.
function impression() {
  const pixels = new Uint8Array(64 * 128 * 4)
  const rand = random(904)
  for (let j = 0; j < 128; j++) {
    const z = (j + 0.5) * 2.5 - 160
    const arch = Math.exp(-(((z - 28) / 32) ** 2))
    const toe = ease((-z - 54) / 77)
    for (let i = 0; i < 64; i++) {
      const x = (i + 0.5) * 2.5 - 80 + 5 * toe
      const grain = rand() - 0.5
      const width = 42 + 7 * ease((34 - z) / 58) - (x < 0 ? 12 : 4) * arch
      const edge =
        (1 - (Math.abs(x / width) ** 2.6 + Math.abs(z / 131) ** 2.6) ** (1 / 2.6)) * 45 +
        4 * grain +
        1.6 * Math.sin(z * 0.19 + x * 0.31)
      const rib = Math.cos(((z - Math.abs(x) * 0.15) * Math.PI * 2) / 23)
      const pressure = (1 - 0.61 * arch - 0.47 * toe) * (0.88 + 0.12 * rib + 0.36 * grain)
      const lip = edge < -1
      const alpha = lip ? 0.21 * ease((edge + 13) / 9) : 0.44 * ease((edge + 2) / 9)
      const k = 4 * (j * 64 + i)
      pixels[k] = lip ? 219 : 14
      pixels[k + 1] = lip ? 184 : 8
      pixels[k + 2] = lip ? 127 : 4
      pixels[k + 3] = 255 * alpha * pressure
    }
  }
  const map = new THREE.DataTexture(pixels, 64, 128)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

const limit = 64,
  vertices = 15,
  indices = 48

export function footprints(streets: Pick<Streets, 'index' | 'shore'>) {
  const geometry = new THREE.BufferGeometry()
  geometry.setDrawRange(0, 0)
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.name = 'Huellas · arena'
  mesh.frustumCulled = mesh.visible = false
  mesh.receiveShadow = true
  mesh.renderOrder = -2
  const hit = { kind: 0 }
  const born = new Float64Array(limit),
    life = new Float32Array(limit),
    weight = new Float32Array(limit)
  const position = new THREE.BufferAttribute(new Float32Array(limit * vertices * 3), 3)
  const uv = new THREE.BufferAttribute(new Float32Array(limit * vertices * 2), 2)
  const color = new THREE.BufferAttribute(new Uint8Array(limit * vertices * 4).fill(255), 4, true)
  let count = 0

  function prepare() {
    if (mesh.material.map) return
    const normal = new THREE.BufferAttribute(new Float32Array(limit * vertices * 3), 3)
    const faces: number[] = []
    for (let i = 0; i < limit * vertices; i++) {
      normal.setY(i, 1)
      if (i % 3 !== 2 && i % vertices < 12) faces.push(i, i + 3, i + 1, i + 1, i + 3, i + 4)
    }
    geometry.setIndex(faces)
    geometry.setAttribute('normal', normal)
    geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('uv', uv.setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('color', color.setUsage(THREE.DynamicDrawUsage))
    mesh.material.map = impression()
  }

  function plant(time: number, x: number, z: number, sn: number, cs: number, side: number, run: number) {
    const { index } = streets
    if (!index || count === limit) return
    const y = index.sample(x, z, hit)
    if (hit.kind !== 9 || y < 0.16 || covered(mesh.parent, x, z)) return
    const inland = streets.shore(x) - z
    if (inland < 0.5) return
    // Project a 3 × 5 patch onto the rendered triangles, rejecting even
    // partial overlaps with paving. Only performed at weight transfer.
    for (let j = 0; j < vertices; j++) {
      const u = (j % 3) / 2,
        v = Math.floor(j / 3) / 4
      const dx = (u - 0.5) * 0.16,
        dz = (v - 0.5) * 0.32
      const px = x + dx * cs + dz * sn,
        pz = z - dx * sn + dz * cs
      const py = index.sample(px, pz, hit)
      if (hit.kind !== 9 || Math.abs(py - y) > 0.05) return
      const i = count * vertices + j
      position.setXYZ(i, px, py + 0.0015, pz)
      uv.setXY(i, side > 0 ? u : 1 - u, v)
    }
    prepare()
    const dry = ease(Math.min((inland - 2) / 5, (y - 0.22) / 0.24))
    born[count] = time
    life[count] = 1.6 + 12 * dry
    weight[count] = (0.8 + 0.14 * run + 0.06 * Math.sin(13 * x + 5 * z)) * (0.6 + 0.4 * ease((y - 0.16) / 0.12))
    count++
    position.needsUpdate = uv.needsUpdate = true
  }

  function update(time: number, reset: boolean) {
    if (reset && count) {
      count = 0
      geometry.setDrawRange(0, 0)
    }
    if (!count) {
      mesh.visible = false
      return
    }
    // Swash can erase newer prints first. Compact in place, preserving
    // chronological order where two impressions overlap.
    let live = 0,
      changed = false
    for (let i = 0; i < count; i++) {
      const age = (time - born[i]) / life[i]
      if (age >= 1) continue
      if (i !== live) {
        born[live] = born[i]
        life[live] = life[i]
        weight[live] = weight[i]
        position.array.copyWithin(live * vertices * 3, i * vertices * 3, (i + 1) * vertices * 3)
        uv.array.copyWithin(live * vertices * 2, i * vertices * 2, (i + 1) * vertices * 2)
        position.needsUpdate = uv.needsUpdate = true
      }
      const alpha = Math.round(255 * weight[live] * (1 - ease((age - 0.23) / 0.77)))
      if (color.array[live * vertices * 4 + 3] !== alpha) {
        for (let j = 0; j < vertices; j++) color.array[(live * vertices + j) * 4 + 3] = alpha
        changed = true
      }
      live++
    }
    count = live
    if (changed) color.needsUpdate = true
    geometry.setDrawRange(0, count * indices)
    mesh.visible = count > 0
  }

  return { mesh, prepare, plant, update }
}
