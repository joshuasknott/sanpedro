import * as THREE from 'three'
import { additiveLight } from '../view/additive.ts'
import { clamp } from '../math.ts'
import type { Grid } from '../math.ts'
import { parkingClearance } from '../parque/parkingSite.ts'
import type { Streets } from '../world/town.ts'
import { coachwork, taxiSign, wheel } from './coachwork.ts'
import { capacity, type Driver } from './flow.ts'
import { parkedRange } from './parking.ts'
import { models, type Car } from './vehicles.ts'

const maxVisible = capacity + 72,
  maxDetailed = 11
interface View {
  car: Car
  driver?: Driver
  d2: number
}

// A feathered underbody shadow with darker contact patches at the tyres,
// and a pair of short tapered pools for the lamps after sunset.
function footprint(lit: boolean) {
  const w = 64,
    h = 128,
    data = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const x = Math.abs((((i % w) + 0.5) / w) * 2 - 1),
      z = (Math.floor(i / w) + 0.5) / h
    const t = Math.abs(z * 2 - 1)
    const feather = clamp((1 - x) * 3) * clamp((1 - t) * 5)
    // Keep the deep core under the sills. Stretch each contact patch
    // just past the outer sidewall so it reads from a shallow viewing angle.
    const body = 0.76 * clamp(1.45 - 1.12 * x * x - 0.8 * t ** 4)
    const tyre = 0.54 * Math.exp(-68 * (x - 0.604) ** 2 - 162 * (t - 0.505) ** 2)
    const beam = Math.exp(-(((x - 0.24) / (0.12 + z * 0.4)) ** 2)) * (1 - z) ** 1.35
    data[i * 4] = lit ? 255 : 0
    data[i * 4 + 1] = lit ? 222 : 0
    data[i * 4 + 2] = lit ? 163 : 0
    data[i * 4 + 3] = Math.round(255 * feather * (lit ? 0.37 * beam : clamp(body + tyre)))
  }
  const map = new THREE.DataTexture(data, w, h)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    ...(lit ? additiveLight : {}),
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
}

// One small linear mask for the near glass. The lower strip looks through
// the seats from either end, the upper strip across a door. Only attenuate
// diffuse light so the sky reflections can travel across the entire pane.
function cabin() {
  const width = 128,
    height = 64
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const u = ((i % width) + 0.5) / width
    const row = Math.floor(i / width)
    const side = row >= height / 2
    const v = ((row % (height / 2)) + 0.5) / (height / 2)
    const x = side ? u - 0.72 : Math.abs(u - 0.5) - 0.254
    // Soft-edged upholstery falls away from the light above the belt line.
    const seat = clamp((0.39 - v - 2.9 * x * x) * 10) * clamp((0.17 - Math.abs(x)) * 24)
    const headrest = clamp((1 - (x / 0.093) ** 4 - ((v - 0.5) / 0.19) ** 4) * 2)
    const seal = clamp((v - 0.77) * 5)
    const level = 1 - 0.44 * Math.max(seat, headrest) - 0.36 * seal
    const c = Math.round(255 * level)
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = c
    data[i * 4 + 3] = 255
  }
  const map = new THREE.DataTexture(data, width, height)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function renderer(streets: Streets, parked: Grid<Car>) {
  const root = new THREE.Group()
  root.name = 'Tráfico • San Pedro y Guadalmina'
  const pools: THREE.InstancedMesh[] = []
  const color = new THREE.Color()
  const identity = new THREE.Matrix4(),
    instance = new THREE.Matrix4(),
    sphere = new THREE.Sphere()
  const slot = (
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    cast = false,
  ) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    if (!material.transparent) mesh.renderOrder = -5
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.name = name
    mesh.castShadow = cast
    mesh.receiveShadow = material instanceof THREE.MeshStandardMaterial
    // Three supplies a separate frustum for each camera and shadow pass.
    // Test the live slots without changing their order, count or visibility.
    mesh.intersectsFrustum = (frustum) => {
      if (!mesh.count) return false
      // Initialise Three's sort centre on the same first traversal as before,
      // even if this view rejects the batch. Never use it for moving bounds.
      if (!mesh.boundingSphere) mesh.computeBoundingSphere()
      if (!mesh.matrixWorld.equals(identity)) return true
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, instance)
        // Poses are world-space rotations with optional local scaling.
        sphere.copy(geometry.boundingSphere!).applyMatrix4(instance)
        sphere.radius += 0.1
        if (frustum.intersectsSphere(sphere)) return true
      }
      return false
    }
    mesh.visible = false
    mesh.count = 0
    pools.push(mesh)
    root.add(mesh)
    return mesh
  }
  const paint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.255,
    metalness: 0.35,
  })
  const trim = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.44,
    metalness: 0.22,
  })
  const glass = new THREE.MeshStandardMaterial({
    map: cabin(),
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.106,
    metalness: 0.17,
    envMapIntensity: 1.27,
  })
  const far = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const lamps = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false })
  const wheels = slot('Llantas', wheel(), trim, maxDetailed * 4)
  const taxis = slot('Taxi', taxiSign(), trim, capacity)
  const ground = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const shadows = slot('Contacto', ground, footprint(false), maxVisible)
  const beams = slot('Faros', ground, footprint(true), capacity)
  beams.renderOrder = 1
  const fleet = models.map(({ name }, kind) => {
    const high = coachwork(kind, true),
      low = coachwork(kind, false)
    return {
      paint: slot(name, high.paint, paint, maxDetailed, true),
      trim: slot(name + ' • detalles', high.trim, trim, maxDetailed),
      glass: slot(name + ' • lunas', high.glass!, glass, maxDetailed, true),
      far: slot(name + ' • lejos', low.paint, far, maxVisible),
      farTrim: slot(name + ' • perfil', low.trim, far, maxVisible),
      head: slot(name + ' • diurnas', high.head, lamps, capacity),
      brake: slot(name + ' • frenos', high.brake, lamps, capacity),
      left: slot(name + ' • izquierda', high.signal.clone().scale(-1, 1, 1), lamps, capacity),
      right: slot(name + ' • derecha', high.signal, lamps, capacity),
    }
  })

  function emit(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, tint?: number) {
    if (tint !== undefined) mesh.setColorAt(mesh.count, color.setHex(tint))
    mesh.setMatrixAt(mesh.count++, matrix)
  }
  const moving = new THREE.Matrix4(),
    part = new THREE.Matrix4(),
    angle = new THREE.Euler()
  const up = new THREE.Vector3(),
    right = new THREE.Vector3(),
    back = new THREE.Vector3()
  const scale = new THREE.Vector3()

  // Parking sites and the survey are fixed for this renderer. A parked car
  // can cross the surface sampling threshold independently of its mesh LOD.
  const surfacePoses = new WeakMap<Car, THREE.Matrix4>(),
    terrainPoses = new WeakMap<Car, THREE.Matrix4>()

  function pose(car: Car, parked: boolean, close: boolean) {
    const accurate = close && streets.index
    const cache = parked ? (accurate ? surfacePoses : terrainPoses) : undefined
    const cached = cache?.get(car)
    if (cached) return cached
    const { x, z, dx, dz } = car.pose
    const { axle, w } = models[car.kind]
    const height = accurate ? streets.surface : streets.height
    const tx = -dz * (w - 0.12),
      tz = dx * (w - 0.12)
    const fx = dx * axle,
      fz = dz * axle
    const fr = height(x + fx + tx, z + fz + tz),
      fl = height(x + fx - tx, z + fz - tz)
    const rr = height(x - fx + tx, z - fz + tz),
      rl = height(x - fx - tx, z - fz - tz)
    // The chapel's permeable bays sit at road level. Applying the usual
    // parking kerb here would lift all six cars when they pass 72 m.
    const raisedBay = parked && !accurate && !parkingClearance(x, z)
    const y = (fr + fl + rr + rl) * 0.25 + (raisedBay ? 0.135 : 0)
    right.set(-dz, (fr + rr - fl - rl) / (4 * (w - 0.12)), dx).normalize()
    back.set(-dx, (rr + rl - fr - fl) / (4 * axle), -dz)
    up.crossVectors(back, right).normalize()
    back.crossVectors(right, up).normalize()
    const world = cache ? new THREE.Matrix4() : moving
    world.makeBasis(right, up, back).setPosition(x, y, z)
    cache?.set(car, world)
    return world
  }

  function draw(view: View, detailed: boolean, evening: boolean, time: number) {
    const { car, driver, d2 } = view
    const m = fleet[car.kind],
      { w, l, axle, tyre } = models[car.kind]
    const world = pose(car, !driver, d2 < 72 * 72)
    emit(detailed ? m.paint : m.far, world, car.paint)
    emit(detailed ? m.trim : m.farTrim, world)
    part
      .makeScale(w + 0.448, 1, l + 0.49)
      .setPosition(0, 0.034, 0)
      .premultiply(world)
    emit(shadows, part)
    if (detailed) {
      emit(m.glass, world)
      const a = driver?.path.points
      const steer = a ? clamp(-(a[1].bend * 0.4 + a[2].bend * 0.4 + a[3].bend * 0.2) * 2 * axle, -0.54, 0.54) : 0
      const roll = driver ? -driver.distance / tyre : 0
      for (let i = 0; i < 4; i++) {
        const sign = i % 2 ? 1 : -1,
          front = i < 2
        angle.set(sign * roll, (front ? steer : 0) + (sign < 0 ? Math.PI : 0), 0, 'YXZ')
        part
          .makeRotationFromEuler(angle)
          .scale(scale.setScalar(tyre))
          .setPosition(sign * (w - tyre * 0.357), tyre - 0.006, front ? -axle : axle)
          .premultiply(world)
        emit(wheels, part)
      }
    }
    if (!driver) return
    if (car.taxi) emit(taxis, world)
    emit(m.head, world, evening ? 0xfff4d7 : 0xe5f5ff)
    if (driver.braking || evening) emit(m.brake, world, driver.braking ? 0xff2712 : 0xc81a10)
    if (driver.signal && (time + driver.id * 0.31) % 0.74 < 0.37) {
      emit(driver.signal > 0 ? m.right : m.left, world, 0xffa400)
    }
    if (evening && d2 < 94 ** 2) {
      part
        .makeScale(2.54, 1, 3.37)
        .setPosition(0, 0.052, -l - 3.06)
        .premultiply(world)
      emit(beams, part)
    }
  }

  const pool: View[] = [],
    rows: View[] = []
  function queue(car: Car, d2: number, driver?: Driver) {
    const i = rows.length
    const v = pool[i] ?? (pool[i] = { car, d2 })
    v.car = car
    v.d2 = d2
    v.driver = driver
    rows.push(v)
  }

  // Only opaque parts that never cast shadows have a single consumer
  // on a normal forward frame. Finish distance ordering and the detail
  // budget first, then compact the matrices and paint in that same order.
  const projection = new THREE.Matrix4(),
    front = new THREE.Frustum()
  function visibleParts(mesh: THREE.InstancedMesh) {
    if (!mesh.boundingSphere) mesh.computeBoundingSphere()
    const geometry = mesh.geometry.boundingSphere!
    const poses = mesh.instanceMatrix.array,
      colors = mesh.instanceColor?.array
    let count = 0
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, instance)
      sphere.copy(geometry).applyMatrix4(instance)
      sphere.radius += 0.1
      if (!front.intersectsSphere(sphere)) continue
      if (count !== i) {
        poses.copyWithin(16 * count, 16 * i, 16 * (i + 1))
        colors?.copyWithin(3 * count, 3 * i, 3 * (i + 1))
      }
      count++
    }
    mesh.count = count
  }

  function update(
    x: number,
    z: number,
    drivers: Driver[],
    range: number,
    detail: number,
    evening: boolean,
    time: number,
    camera?: THREE.PerspectiveCamera,
  ) {
    for (const mesh of pools) mesh.count = 0
    rows.length = 0
    const r2 = Math.min(parkedRange, range) ** 2
    for (const car of parked.at(x, z)) {
      const d2 = (car.pose.x - x) ** 2 + (car.pose.z - z) ** 2
      if (d2 < r2) queue(car, d2)
    }
    for (const a of drivers) {
      const d2 = (a.path.x - x) ** 2 + (a.path.z - z) ** 2
      if (d2 < range * range) queue(a.car, d2, a)
    }
    rows.sort((a, b) => a.d2 - b.d2)
    const n = Math.min(rows.length, maxVisible)
    const budget = clamp(Math.floor((59500 - 590 * n) / 4070), 4, maxDetailed)
    const near2 = clamp(detail * 0.46, 29, 73) ** 2
    for (let i = 0; i < n; i++) draw(rows[i], i < budget && rows[i].d2 <= near2, evening, time)
    const cull = camera && !(camera instanceof THREE.ArrayCamera) && root.matrixWorld.equals(identity)
    if (cull) {
      camera.updateWorldMatrix(true, false)
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      front.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth)
    }
    for (const mesh of pools) {
      if (
        cull &&
        mesh.count > 1 &&
        !mesh.castShadow &&
        !(mesh.material as THREE.Material).transparent &&
        mesh.matrixWorld.equals(identity)
      )
        visibleParts(mesh)
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      const attr = mesh.instanceMatrix
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, 16 * mesh.count)
      attr.needsUpdate = true
      const tint = mesh.instanceColor
      if (tint) {
        tint.clearUpdateRanges()
        tint.addUpdateRange(0, 3 * mesh.count)
        tint.needsUpdate = true
      }
    }
  }
  return { root, update }
}
