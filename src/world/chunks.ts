import * as THREE from 'three'
import { batchProjection } from './shadowScissor.ts'
import type { Point } from '../math.ts'
import { TILE } from './surface.ts'

interface Chunk<T> extends Point {
  contents: T[]
  group?: THREE.Group
  last: number
}

export function disposeGeometry(group: THREE.Object3D) {
  group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose()
    else if (o instanceof THREE.Mesh && !o.userData.shared) o.geometry.dispose()
  })
  group.removeFromParent()
}

function outside(cell: Point, x: number, z: number, limit: number) {
  return (cell.x - x) ** 2 + (cell.z - z) ** 2 > limit
}

const identity = new THREE.Matrix4()
const matrix = new THREE.Matrix4()
const view = new THREE.Frustum()
const point = new THREE.Vector3()
const reach = new THREE.Sphere()

interface TrimOptions {
  fixed?: boolean
  fade?: (scene: THREE.Scene, material: THREE.Material) => number
}

function visible(box: THREE.Box3, limit: number) {
  return view.intersectsBox(box) && (limit === Infinity || box.intersectsSphere(reach))
}

// Bin static world-space batches by the first corner and enclose all three.
// Keep visits to the same bin separate so we can skip whole runs at both
// ends of the draw without reordering faces or rebuilding index buffers.
export function trimBatch(mesh: THREE.Mesh | undefined, minTriangles = 0, options?: TrimOptions) {
  if (!mesh) return
  const fixed = options?.fixed,
    fade = options?.fade
  const geometry = mesh.geometry
  const index = geometry.index!
  const positions = geometry.attributes.position
  const runs: { start: number; box: THREE.Box3 }[] = []
  let previous = NaN,
    next = 0,
    x = 0,
    z = 0
  for (let i = 0; i < index.count; i += 3) {
    point.fromBufferAttribute(positions, index.array[i])
    const key = fixed ? 0 : Math.floor(point.x / 24) * 65536 + Math.floor(point.z / 24)
    if (
      fixed
        ? i >= next
        : key !== previous && (i >= next || Math.abs(point.x - x) > 24 || Math.abs(point.z - z) > 24)
    ) {
      next = i + 3 * minTriangles
      x = point.x
      z = point.z
      runs.push({ start: i, box: new THREE.Box3() })
      previous = key
    }
    const box = runs[runs.length - 1].box
    box.expandByPoint(point)
    box.expandByPoint(point.fromBufferAttribute(positions, index.array[i + 1]))
    box.expandByPoint(point.fromBufferAttribute(positions, index.array[i + 2]))
  }
  for (const { box } of runs) box.expandByScalar(0.1)
  mesh.intersectsFrustum = function (frustum) {
    if (!frustum.intersectsObject(this)) return false
    if (!this.matrixWorld.equals(identity)) return true
    for (const { box } of runs) if (frustum.intersectsBox(box)) return true
    return false
  }
  if (!runs.length || (runs.length === 1 && !fade)) return
  // Three collects the main render list before drawing shadows. Select
  // the range at draw time using the camera for this specific pass.
  const select = (camera: THREE.Camera, limit = Infinity) => {
    if (!mesh.frustumCulled || !mesh.matrixWorld.equals(identity) || camera instanceof THREE.ArrayCamera) {
      geometry.setDrawRange(0, Infinity)
      return
    }
    if (limit !== Infinity) {
      reach.center.setFromMatrixPosition(camera.matrixWorld)
      reach.radius = limit
    }
    matrix.multiplyMatrices(batchProjection(camera), camera.matrixWorldInverse)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    let first = 0,
      last = runs.length - 1
    while (first <= last && !visible(runs[first].box, limit)) first++
    if (first > last) return geometry.setDrawRange(0, 0)
    while (last > first && !visible(runs[last].box, limit)) last--
    const start = runs[first].start
    geometry.setDrawRange(start, (runs[last + 1]?.start ?? index.count) - start)
  }
  // Fog can reject an entire visible block, but only in the colour pass.
  mesh.onBeforeRender = (_renderer, scene, camera, _geometry, material) => select(camera, fade?.(scene, material))
  mesh.onBeforeShadow = (_renderer, _scene, _camera, shadowCamera) => select(shadowCamera)
  mesh.onAfterRender = mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity)
}

// The static building and estate batches are in world space. Their shader
// hooks adjust lighting and UVs, never vertex positions. A block's sphere
// can cover an entire street even when all its houses are outside the view.
function boundBlock(node: THREE.Object3D) {
  if (
    !(node instanceof THREE.Mesh) ||
    node.constructor !== THREE.Mesh ||
    !node.frustumCulled ||
    !(node.material instanceof THREE.MeshLambertMaterial) ||
    node.material.displacementMap ||
    node.intersectsFrustum !== THREE.Mesh.prototype.intersectsFrustum
  )
    return
  const { index, attributes, morphAttributes, drawRange } = node.geometry
  const p = attributes.position
  if (
    !index ||
    drawRange.start !== 0 ||
    drawRange.count !== Infinity ||
    node.onBeforeRender !== THREE.Mesh.prototype.onBeforeRender ||
    node.onAfterRender !== THREE.Mesh.prototype.onAfterRender ||
    node.onBeforeShadow !== THREE.Mesh.prototype.onBeforeShadow ||
    node.onAfterShadow !== THREE.Mesh.prototype.onAfterShadow ||
    !attributes.normal?.normalized ||
    morphAttributes.position ||
    !(p instanceof THREE.BufferAttribute) ||
    p.usage !== THREE.StaticDrawUsage
  )
    return

  // Repeated window details can straddle a bin edge hundreds of times.
  // Merge short runs locally but still split immediately across a street.
  trimBatch(node, 48)
}

/** Deterministic, lazy batches. Retain the last few blocks on reversals. */
export class Chunks<T> {
  readonly root = new THREE.Group()
  readonly size: number
  private items = new Map<number, Chunk<T>>()
  private fill: (g: THREE.Group, rows: T[]) => void
  private tick = 0
  private prepare?: (g: THREE.Group, rows: T[]) => Generator<void>
  // At most one partial cell per layer. A finished prediction stays detached
  // until the normal visibility test, so even insertion order is unchanged.
  private pending?: { chunk: Chunk<T>; group: THREE.Group; steps: Generator<void> }
  private previousX = NaN
  private previousZ = NaN
  private nearby: Chunk<T>[] = []
  private centerX = 0
  private centerZ = 0
  private range = NaN

  constructor(
    size: number,
    fill: (g: THREE.Group, rows: T[]) => void,
    prepare?: (g: THREE.Group, rows: T[]) => Generator<void>,
  ) {
    this.prepare = prepare
    this.size = size
    this.fill = fill
  }
  add(x: number, z: number, item: T) {
    const i = Math.floor(x / this.size),
      j = Math.floor(z / this.size)
    const key = i * 65536 + j
    let cell = this.items.get(key)
    if (!cell) {
      cell = { x: (i + 0.5) * this.size, z: (j + 0.5) * this.size, contents: [], last: 0 }
      this.items.set(key, cell)
      this.range = NaN
    }
    cell.contents.push(item)
  }

  update(x: number, z: number, distance: number) {
    this.tick++
    const radius = distance + this.size * 0.7071,
      limit = radius ** 2
    const dx = x - this.previousX,
      dz = z - this.previousZ
    const step = this.prepare ? Math.sqrt(dx * dx + dz * dz) : 0
    this.previousX = x
    this.previousZ = z
    // No speculation on first draw, stationary shots or jumps.
    const moving = step > 0 && step < 8
    const ahead = 36,
      outer = (radius + ahead) ** 2
    // Drop abandoned work before any destination cell can allocate. Keep
    // predictions in the lookahead band even when the view range changes.
    if (this.pending && outside(this.pending.chunk, x, z, outer)) {
      disposeGeometry(this.pending.group)
      this.pending = undefined
    }
    // Keep the exact per-frame tests in insertion order, including all
    // retained groups for expiry. The extra margin covers motion between
    // scans as well as the full prediction band at the edge of the scan.
    const margin = 48
    const jump = dx * dx + dz * dz >= TILE ** 2
    if (jump || distance !== this.range || (x - this.centerX) ** 2 + (z - this.centerZ) ** 2 >= margin ** 2) {
      this.centerX = x
      this.centerZ = z
      this.range = distance
      this.nearby.length = 0
      const scan = (radius + margin + (this.prepare ? ahead : 0)) ** 2
      const keep = this.prepare ? outer : limit
      for (const chunk of this.items.values()) {
        // On relocation release old geometry before allocating any new cells.
        if (jump && chunk.group && outside(chunk, x, z, keep)) {
          disposeGeometry(chunk.group)
          chunk.group = undefined
        }
        if (chunk.group || !outside(chunk, x, z, scan)) this.nearby.push(chunk)
      }
    }
    let next: Chunk<T> | undefined,
      soonest = ahead,
      built = false
    for (const chunk of this.nearby) {
      const rx = chunk.x - x,
        rz = chunk.z - z
      const d2 = rx * rx + rz * rz
      if (d2 <= limit) {
        chunk.last = this.tick
        if (!chunk.group) {
          built = true
          if (this.pending?.chunk === chunk) {
            while (!this.pending.steps.next().done) {
              /* finish now */
            }
            chunk.group = this.pending.group
            this.pending = undefined
          } else {
            const group = new THREE.Group()
            this.fill(group, chunk.contents)
            chunk.group = group
          }
          chunk.group.children.forEach(boundBlock)
        }
        if (!chunk.group.parent) this.root.add(chunk.group)
        chunk.group.visible = true
        continue
      }
      if (chunk.group) {
        chunk.group.visible = false
        if (this.tick - chunk.last > 90) {
          disposeGeometry(chunk.group)
          chunk.group = undefined
        }
      }
      if (!moving || d2 > outer) continue
      // Entry distance along the current heading (ray vs visibility circle).
      const along = (rx * dx + rz * dz) / step
      const chord = limit - d2 + along * along
      if (along <= 0 || chord < 0) continue
      const entry = along - Math.sqrt(chord)
      if (entry > ahead) continue
      chunk.last = this.tick
      if (!chunk.group && entry < soonest) {
        next = chunk
        soonest = entry
      }
    }
    if (!moving || built || !this.prepare) return
    if (!this.pending && next) {
      const group = new THREE.Group()
      this.pending = { chunk: next, group, steps: this.prepare(group, next.contents) }
    }
    const task = this.pending
    if (task && task.steps.next().done) {
      task.group.children.forEach(boundBlock)
      task.chunk.group = task.group
      task.chunk.last = this.tick
      this.pending = undefined
    }
  }
}
