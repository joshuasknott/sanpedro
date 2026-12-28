import * as THREE from 'three'
import { additiveLight } from '../view/additive.ts'
import { ease, Grid } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { canvasTexture, colorMaterial } from '../world/batch.ts'
import { Chunks } from '../world/chunks.ts'
import { urbanLayout } from './layout.ts'
import type { Site, Kind } from './layout.ts'
import { bench, bollard, cabinet, hydrant, island, litter, postal } from './furniture.ts'
import { street, villa } from './model.ts'
import type { Model } from './model.ts'
import { printSheet } from './print.ts'
import { bakeStreetLights, streetUniforms } from './night.ts'
import { furnitureSelection } from './selection.ts'
import { transit } from './transit.ts'

const models = {
  villa,
  bench,
  bollard,
  hydrant,
  island,
  utility: cabinet,
  mail: postal,
  bin: litter,
  taxiBench: (low: boolean) => bench(low, true),
  avenue: (low: boolean) => street('avenue', low),
  boulevard: (low: boolean) => street('boulevard', low),
  trunk: (low: boolean) => street('trunk', low),
  duero: (low: boolean) => street('duero', low),
}
type Item = keyof typeof models
type Instance = { x: number; z: number; matrix: THREE.Matrix4; pair: Pair }
type Pair = {
  near: THREE.InstancedMesh
  far: THREE.InstancedMesh
  bulbs: Model['bulbs']
  tint: THREE.Color
  radius: number
}

function transform(s: Site) {
  return new THREE.Matrix4().set(s.ux, 0, -s.uz, s.x, 0, 1, 0, s.y, s.uz, 0, s.ux, s.z, 0, 0, 0, 1)
}

function halo(count: number) {
  const { ctx, texture } = canvasTexture(64)
  const radial = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  radial.addColorStop(0, 'rgba(255,255,252,0.66)')
  radial.addColorStop(0.18, 'rgba(255,244,221,0.31)')
  radial.addColorStop(0.5, 'rgba(255,225,186,0.09)')
  radial.addColorStop(1, 'rgba(255,150,69,0)')
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, 64, 64)
  const material = new THREE.PointsMaterial({
    map: texture,
    vertexColors: true,
    size: 2.45,
    transparent: true,
    opacity: 0.71,
    ...additiveLight,
    depthWrite: false,
    fog: false,
  })
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const color = new THREE.BufferAttribute(new Uint8Array(count * 3), 3, true).setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.BufferGeometry().setAttribute('position', position).setAttribute('color', color)
  geometry.setDrawRange(0, 0)
  const points = new THREE.Points(geometry, material)
  points.name = 'Resplandor de las farolas'
  points.frustumCulled = false
  return { points, position, color }
}

export function createUrban({ streets, placements }: Assets) {
  const { sites, solids } = import.meta.env?.PROD ? placements!.urban : urbanLayout(streets)
  const root = new THREE.Group()
  root.name = 'Alumbrado y mobiliario urbano'
  const plain = colorMaterial(),
    printed = colorMaterial(printSheet())
  const glass = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.29,
    depthWrite: false,
  })
  const lights = colorMaterial()
  const mask = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1)
  mask.needsUpdate = true
  lights.emissiveMap = mask
  lights.emissive.setHex(0xffe4c4)
  lights.emissiveIntensity = 0
  const lanterns = lights.clone()
  lanterns.emissive.setHex(0xffb263)

  // Stops have individual names and references. Reuse a single print sheet and
  // build only the stops in the current neighbourhood.
  const buses = new Chunks<Site>(110, (group, rows) => {
    for (const s of rows) {
      const { m, glass: glazing } = transit(s.stop!, s.kind === 'shelter')
      const frame = transform(s)
      const body = new THREE.Mesh(m.finish(), printed)
      body.name = 'Parada'
      body.castShadow = body.receiveShadow = true
      body.applyMatrix4(frame)
      group.add(body)
      if (glazing.count) {
        const pane = new THREE.Mesh(glazing.finish(), glass)
        pane.applyMatrix4(frame)
        group.add(pane)
      }
    }
  })
  root.add(buses.root)

  const amounts = new Map<Kind, number>()
  for (const s of sites) amounts.set(s.kind, (amounts.get(s.kind) ?? 0) + 1)
  const pairs = new Map<Kind, Pair>()
  const pools: THREE.InstancedMesh[] = []
  let capacity = 0
  for (const kind of Object.keys(models) as Item[]) {
    const n = amounts.get(kind)
    if (!n) continue
    const model = models[kind](false)
    const lamp = model.bulbs.length > 0
    const fixture = kind === 'villa' ? lanterns : lights
    function pool(m: Model, low: boolean) {
      const mat = lamp ? fixture : low ? plain : printed
      const mesh = new THREE.InstancedMesh(m.finish(), mat, n!)
      mesh.name = kind + (low ? ' · lejos' : ' · cerca')
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.castShadow = mesh.receiveShadow = !low
      mesh.count = 0
      mesh.visible = false
      pools.push(mesh)
      root.add(mesh)
      return mesh
    }
    const radius =
      kind === 'trunk'
        ? 525
        : lamp
          ? 375
          : kind === 'island'
            ? 208
            : kind === 'bench' || kind === 'taxiBench'
              ? 148
              : 99
    pairs.set(kind, {
      near: pool(model, false),
      far: pool(models[kind](true), true),
      bulbs: model.bulbs,
      tint: fixture.emissive,
      radius,
    })
    capacity += n * model.bulbs.length
  }
  const selection = furnitureSelection(pools)
  bakeStreetLights(streets, sites, (s) => pairs.get(s.kind)?.bulbs)
  const { points, position, color } = halo(capacity)
  // All three shaders skip this field in daylight. Keep its baked bytes
  // for the next evening, including when the player changes time in place.
  const { tStreet } = streetUniforms(streets)
  const field = tStreet.value!
  let lit: boolean | undefined
  // WorldView releases the permanent halo geometry on context loss. Detach
  // the texture from the same context before a new one can upload it.
  points.geometry.addEventListener('dispose', () => {
    if (lit) field.dispose()
    lit = undefined
  })
  root.add(points)
  const step = 96,
    cells = new Grid<Instance>(step)
  for (const s of sites) {
    if (s.kind === 'stop' || s.kind === 'shelter') buses.add(s.x, s.z, s)
    else cells.add(s.x, s.z, { x: s.x, z: s.z, matrix: transform(s), pair: pairs.get(s.kind)! }, 0)
  }

  // Geometry and capacities never change on the road. Compact cells into one
  // draw per type and LOD after movement, not on every animation frame.
  let lastX = Infinity,
    lastZ = Infinity,
    lastRange = 0,
    lastDetail = 0
  const bulb = new THREE.Vector3()
  function update(x: number, z: number, _seconds: number, range: number, evening = false, detail = 105) {
    selection.reset()
    if (evening !== lit) {
      tStreet.value = evening ? field : null
      if (lit) field.dispose()
      lit = evening
      points.visible = evening
      lights.emissiveIntensity = evening ? 2.35 : 0
      lanterns.emissiveIntensity = evening ? 2.85 : 0
    }
    const reach = Math.min(525, Math.round(range / 10) * 10)
    const fine = Math.min(104, Math.round(detail / 5) * 3.5)
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < 16 && reach === lastRange && fine === lastDetail) return
    lastX = x
    lastZ = z
    lastRange = reach
    lastDetail = fine
    for (const m of pools) m.count = 0
    let count = 0
    const xmax = Math.floor((x + reach) / step),
      zmax = Math.floor((z + reach) / step)
    for (let a = Math.floor((x - reach) / step); a <= xmax; a++) {
      for (let b = Math.floor((z - reach) / step); b <= zmax; b++) {
        const list = cells.at(a * step, b * step)
        for (const row of list) {
          const { matrix, pair } = row
          const d2 = (row.x - x) ** 2 + (row.z - z) ** 2
          const limit = Math.min(pair.radius, reach)
          if (d2 > limit * limit) continue
          const mesh = d2 < fine * fine ? pair.near : pair.far
          mesh.setMatrixAt(mesh.count++, matrix)
          if (!pair.bulbs.length) continue
          // Fade the additive halo before its pole leaves the visible set.
          const fade = ease((1 - d2 / (limit * limit)) * 3)
          const { r, g, b } = pair.tint
          for (const p of pair.bulbs) {
            bulb.set(...p).applyMatrix4(matrix)
            color.setXYZ(count, r * fade, g * fade, b * fade)
            position.setXYZ(count++, bulb.x, bulb.y, bulb.z)
          }
        }
      }
    }
    for (const mesh of pools) {
      mesh.visible = mesh.count !== 0
      if (mesh.visible) {
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    points.geometry.setDrawRange(0, count)
    if (count)
      for (const buffer of [position, color]) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, count * 3)
        buffer.needsUpdate = true
      }
    buses.update(x, z, Math.min(220, reach))
  }
  function select(camera?: THREE.Camera, sun?: THREE.DirectionalLight) {
    if (lit === false) selection.select(camera, sun)
  }
  return { root, solids, update, select }
}
