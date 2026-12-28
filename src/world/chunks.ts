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
const active: THREE.Plane[] = []
const previous = new THREE.Matrix4()
let previousSystem: THREE.CoordinateSystem | undefined
let previousDepth = false

// World-space geometry shares the same frustum across an entire pass.
function project(camera: THREE.Camera) {
  matrix.multiplyMatrices(batchProjection(camera), camera.matrixWorldInverse)
  if (
    previousSystem === camera.coordinateSystem &&
    previousDepth === camera.reversedDepth &&
    matrix.equals(previous)
  )
    return
  previous.copy(matrix)
  previousSystem = camera.coordinateSystem
  previousDepth = camera.reversedDepth
  view.setFromProjectionMatrix(matrix, previousSystem, previousDepth)
}

interface TrimOptions {
  fixed?: boolean
  compact?: boolean
  fade?: (scene: THREE.Scene, material: THREE.Material) => number
}

// One flat record per contiguous run: index start, then the minimum
// and maximum XYZ. Use doubles to retain the padding at distant tiles.
const stride = 7
const box = new THREE.Box3()
let scratch = new Float64Array(256 * stride + 1)

// Build into common scratch space, then retain exactly one packed array
// per mesh. The last offset doubles as the end of the final run.
function record(tile: THREE.Box3, at: number, end: number) {
  if (at + stride >= scratch.length) {
    const larger = new Float64Array(scratch.length * 2)
    larger.set(scratch)
    scratch = larger
  }
  box.expandByScalar(0.1)
  tile.union(box)
  box.min.toArray(scratch, at + 1)
  box.max.toArray(scratch, at + 4)
  box.makeEmpty()
  scratch[at + stride] = end
}

// A plane containing the whole tile cannot reject any of its runs.
// Keep only the planes cutting the tile for the interior scan.
function cuts(tile: THREE.Box3) {
  let n = 0
  for (let i = 0; i < 6; i++) {
    const plane = view.planes[i]
    const { x, y, z } = plane.normal
    const a = tile.min,
      b = tile.max
    if (x * (x > 0 ? a.x : b.x) + y * (y > 0 ? a.y : b.y) + z * (z > 0 ? a.z : b.z) < -plane.constant)
      active[n++] = plane
  }
  return n
}

function outsideRun(
  runs: Float64Array,
  run: number,
  planes: THREE.Plane[],
  n: number,
  guard: number,
  fog: boolean,
) {
  const a = run * stride + 1,
    b = a + 3
  for (let i = 0; i < n; i++) {
    const plane = planes[i]
    const { x, y, z } = plane.normal
    if (
      x * runs[x > 0 ? b : a] + y * runs[(y > 0 ? b : a) + 1] + z * runs[(z > 0 ? b : a) + 2] <
      -plane.constant - guard
    )
      return true
  }
  if (!fog) return false
  const { x, y, z } = reach.center
  const dx = Math.max(0, runs[a] - x, x - runs[b])
  const dy = Math.max(0, runs[a + 1] - y, y - runs[b + 1])
  const dz = Math.max(0, runs[a + 2] - z, z - runs[b + 2])
  return dx * dx + dy * dy + dz * dz > reach.radius * reach.radius
}

// Each pass gets its own cache, created on first use. Keep a single
// original index until a large enough interior gap makes packing worthwhile.
function compactRuns(geometry: THREE.BufferGeometry, runs: Float64Array, size: number, tile: THREE.Box3) {
  const index = geometry.index!
  const bounds = geometry.boundingSphere!
  const guard = 2
  const cached = new THREE.Frustum()
  const center = new THREE.Vector3()
  const state = new Uint8Array(size)
  const upload = { start: 0, count: 0 }
  let cutoff = 0,
    start = 0,
    count = -1
  let packed: THREE.BufferAttribute | undefined
  let begin = -1,
    end = -1
  function draw() {
    if (begin >= 0) geometry.setIndex(packed!)
    geometry.setDrawRange(start, count)
  }
  return (limit: number) => {
    // Displacement of a plane at the sphere centre plus its maximum
    // angular excursion bounds its movement at every vertex.
    let reuse =
      count >= 0 &&
      cutoff === limit &&
      (limit === Infinity || center.distanceToSquared(reach.center) <= guard * guard)
    for (let i = 0; reuse && i < 6; i++) {
      const now = view.planes[i],
        prev = cached.planes[i]
      const margin = guard - Math.abs(now.distanceToPoint(bounds.center) - prev.distanceToPoint(bounds.center))
      if (margin < 0 || bounds.radius * bounds.radius * now.normal.distanceToSquared(prev.normal) > margin * margin)
        reuse = false
    }
    if (reuse) return draw()
    cached.copy(view)
    center.copy(reach.center)
    cutoff = limit
    const n = cuts(tile)
    const fog = limit !== Infinity && center.distanceTo(bounds.center) + bounds.radius > limit
    if (fog) reach.radius = limit + guard
    let first = 0,
      last = size - 1
    if (n || fog) {
      while (first <= last && outsideRun(runs, first, active, n, guard, fog)) first++
      while (last > first && outsideRun(runs, last, active, n, guard, fog)) last--
    }
    start = first > last ? 0 : runs[first * stride]
    count = first > last ? 0 : runs[(last + 1) * stride] - start
    let skipped = 0,
      changed = first !== begin || last !== end
    if ((n || fog) && count >= 3 * 900) {
      for (let i = first + 1; i < last; i++) {
        const skip = +outsideRun(runs, i, active, n, guard, fog)
        if (skip) skipped += runs[(i + 1) * stride] - runs[i * stride]
        if (state[i] !== skip) {
          state[i] = skip
          changed = true
        }
      }
    }
    if (skipped < Math.max(3 * 400, count / 8)) {
      begin = -1
      return draw()
    }
    begin = first
    end = last
    if (!packed) {
      // The minimum savings threshold bounds the largest possible packed draw.
      const capacity = Math.min(index.count - 3 * 400, Math.floor((index.count * 7) / 8))
      const array = index.array instanceof Uint32Array ? new Uint32Array(capacity) : new Uint16Array(capacity)
      packed = new THREE.BufferAttribute(array, 1).setUsage(THREE.DynamicDrawUsage)
      packed.onUpload(() => packed!.clearUpdateRanges())
    }
    if (changed) {
      let offset = 0
      const dst = packed.array,
        src = index.array
      for (let i = first; i <= last; i++) {
        if (i !== first && i !== last && state[i]) continue
        const stop = runs[(i + 1) * stride]
        for (let j = runs[i * stride]; j < stop; j++) dst[offset++] = src[j]
      }
      upload.count = offset
      packed.updateRanges[0] = upload
      packed.needsUpdate = true
    }
    start = 0
    count = upload.count
    draw()
  }
}

// Bin static world-space batches by the first corner and enclose all three.
// Keep separate visits to the same bin in their original order. Trim
// the two ends before considering gaps in dense static blocks.
export function trimBatch(mesh: THREE.Mesh | undefined, minTriangles = 0, options?: TrimOptions) {
  if (!mesh) return
  const fixed = options?.fixed,
    fade = options?.fade
  const geometry = mesh.geometry
  const index = geometry.index!
  const positions = geometry.attributes.position
  const tile = new THREE.Box3()
  let size = 0
  box.makeEmpty()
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
      if (i) record(tile, size++ * stride, i)
      previous = key
    }
    box.expandByPoint(point)
    box.expandByPoint(point.fromBufferAttribute(positions, index.array[i + 1]))
    box.expandByPoint(point.fromBufferAttribute(positions, index.array[i + 2]))
  }
  if (index.count) record(tile, size++ * stride, index.count)
  const runs = scratch.slice(0, size * stride + 1)
  let hint = 0
  mesh.intersectsFrustum = function (frustum) {
    if (!frustum.intersectsObject(this)) return false
    if (!this.matrixWorld.equals(identity)) return true
    if (!size || !frustum.intersectsBox(tile)) return false
    // Array cameras accept a run visible in any eye.
    if (!('planes' in frustum)) {
      for (let i = 0; i < size; i++) {
        box.min.fromArray(runs, i * stride + 1)
        box.max.fromArray(runs, i * stride + 4)
        if (frustum.intersectsBox(box)) return true
      }
      return false
    }
    if (!outsideRun(runs, hint, frustum.planes, 6, 0, false)) return true
    for (let i = 0; i < size; i++) {
      if (i !== hint && !outsideRun(runs, i, frustum.planes, 6, 0, false)) {
        hint = i
        return true
      }
    }
    return false
  }
  if (!size || (size === 1 && !fade)) return
  // Three collects the main render list before drawing shadows. Select
  // the range at draw time using the camera for this specific pass.
  const large = (options?.compact || fade !== undefined) && index.count >= 3 * 900 && size > 2
  let depth: ReturnType<typeof compactRuns> | undefined
  let colour: ReturnType<typeof compactRuns> | undefined
  const select = (camera: THREE.Camera, limit = Infinity, shadow = false) => {
    if (!mesh.frustumCulled || !mesh.matrixWorld.equals(identity) || camera instanceof THREE.ArrayCamera) {
      geometry.setDrawRange(0, Infinity)
      return
    }
    if (limit !== Infinity) {
      reach.center.setFromMatrixPosition(camera.matrixWorld)
      reach.radius = limit
    }
    project(camera)
    if (large) {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      const compact = shadow
        ? (depth ??= compactRuns(geometry, runs, size, tile))
        : (colour ??= compactRuns(geometry, runs, size, tile))
      return compact(limit)
    }
    let first = 0,
      last = size - 1
    while (first <= last && outsideRun(runs, first, view.planes, 6, 0, limit !== Infinity)) first++
    if (first > last) return geometry.setDrawRange(0, 0)
    while (last > first && outsideRun(runs, last, view.planes, 6, 0, limit !== Infinity)) last--
    const start = runs[first * stride]
    geometry.setDrawRange(start, runs[(last + 1) * stride] - start)
  }
  // Fog can reject an entire visible block, but only in the colour pass.
  mesh.onBeforeRender = (_renderer, scene, camera, _geometry, material) => select(camera, fade?.(scene, material))
  mesh.onBeforeShadow = (_renderer, _scene, _camera, shadowCamera) => select(shadowCamera, Infinity, true)
  mesh.onAfterRender = mesh.onAfterShadow = () => {
    if (geometry.index !== index) geometry.setIndex(index)
    geometry.setDrawRange(0, Infinity)
  }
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
  trimBatch(node, 48, { compact: true })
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
