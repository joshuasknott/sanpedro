import * as THREE from 'three'
import { ease, random } from '../math.ts'
import { settLift } from '../azahar/floor.ts'
import { approachHeight } from '../estates/approach-height.ts'
import { axles } from '../car/body.ts'
import type { Streets } from '../world/town.ts'

// Sample the base once. The raised court and verge cover both loose
// ground and clay pavement, and take rubber like hard paving (kind 5).
export function tyreSurface(streets: Streets, x: number, z: number, hit?: { kind: number }) {
  const drive = approachHeight(streets, x, z)
  if (drive !== undefined) {
    if (hit) hit.kind = 5
    return drive
  }
  const lift = settLift(x, z)
  const base = hit && streets.index ? streets.index.sample(x, z, hit) : streets.surface(x, z)
  if (hit) {
    if (lift) hit.kind = 5
    else if (!streets.index) hit.kind = (streets.nearest(x, z)?.edge ?? 10) <= 0 ? 1 : 0
  }
  return base + lift
}

// The tread is narrower than the sidewalls. Match the three channels of the
// rear tyre, with feathered shoulders and broken longitudinal rubber deposits.
const half = axles[1].width * 0.415
function tread() {
  const rand = random(1992),
    w = 64,
    h = 256
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < w; i++) {
    const x = ((2 * (i + 0.5)) / w - 1) * half
    const groove = Math.min(Math.abs(x), Math.abs(Math.abs(x) - 0.066))
    const density =
      ease((half - Math.abs(x)) / 0.023) * (0.28 + 0.72 * ease(groove / 0.009)) * (0.69 + rand() * 0.31)
    for (let j = 0; j < h; j++) {
      const k = (j * w + i) * 4
      data[k] = data[k + 1] = data[k + 2] = 255
      data[k + 3] = 255 * density * (0.57 + 0.43 * rand())
    }
  }
  const map = new THREE.DataTexture(data, w, h)
  map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

export function createTracks(streets: Streets) {
  const capacity = 1536
  const geo = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage)
  const uv = new THREE.BufferAttribute(new Float32Array(capacity * 8), 2).setUsage(THREE.DynamicDrawUsage)
  const color = new THREE.BufferAttribute(new Uint8Array(capacity * 16).fill(255), 4, true).setUsage(
    THREE.DynamicDrawUsage,
  )
  const index = new Uint16Array(capacity * 6)
  for (let i = 0; i < capacity; i++) {
    const v = i * 4
    index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6)
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1))
  geo.setAttribute('position', position)
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', color)
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: tread(),
      color: 0x101017,
      vertexColors: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -0.8,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
  )
  mesh.name = 'Riviera · rubber'
  mesh.frustumCulled = mesh.visible = false
  mesh.renderOrder = -2
  const slots = Array.from({ length: capacity }, () => ({ birth: 0, start: 0, end: 0 }))
  const wheels = [0, 1].map(() => ({
    linked: false,
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dz: 0,
    left: 0,
    right: 0,
    v: 0,
    alpha: 0,
  }))
  let next = 0,
    count = 0,
    dirty = 0,
    lastFade = 0

  function reset() {
    mesh.visible = false
    next = count = dirty = lastFade = 0
    for (const attr of [position, uv, color]) attr.clearUpdateRanges()
    for (const w of wheels) w.linked = false
  }

  function opacity(i: number, fade: number) {
    const slot = slots[i],
      v = i * 4
    color.setW(v, slot.start * fade).setW(v + 1, slot.start * fade)
    color.setW(v + 2, slot.end * fade).setW(v + 3, slot.end * fade)
  }

  function point(
    side: number,
    time: number,
    x: number,
    y: number,
    z: number,
    cs: number,
    sn: number,
    alpha: number,
  ) {
    const w = wheels[side]
    if (alpha < 0.01 && !w.linked) return
    const d = Math.hypot(w.x - x, w.z - z)
    if (w.linked && d < 0.12 && alpha > 0.01) return
    const dx = half * cs,
      dz = -half * sn
    const left = tyreSurface(streets, x - dx, z - dz),
      right = tyreSurface(streets, x + dx, z + dz)
    // Never span a kerb, including a wheel straddling the riser laterally.
    if (Math.max(Math.abs(left - y), Math.abs(right - y)) > 0.052) {
      w.linked = false
      return
    }
    if (w.linked && d > 0.005 && d < 0.7 && Math.abs(w.y - y) < 0.075) {
      const i = next,
        v = i * 4
      position.setXYZ(v, w.x - w.dx, w.left + 0.008, w.z - w.dz)
      position.setXYZ(v + 1, w.x + w.dx, w.right + 0.008, w.z + w.dz)
      position.setXYZ(v + 2, x - dx, left + 0.008, z - dz)
      position.setXYZ(v + 3, x + dx, right + 0.008, z + dz)
      uv.setXY(v, 0, w.v).setXY(v + 1, 1, w.v)
      w.v += d * 0.78
      uv.setXY(v + 2, 0, w.v).setXY(v + 3, 1, w.v)
      w.v %= 1
      slots[i].birth = time
      slots[i].start = w.alpha
      slots[i].end = alpha
      opacity(i, 1)
      next = (i + 1) % capacity
      count = Math.min(count + 1, capacity)
      dirty = Math.min(dirty + 1, capacity)
    } else w.v = side * 0.5
    w.linked = alpha > 0.01
    w.x = x
    w.y = y
    w.z = z
    w.dx = dx
    w.dz = dz
    w.left = left
    w.right = right
    w.alpha = alpha
  }

  // Three consumes ranges on upload. Coalesce adjacent writes here too, since
  // there may be many flushes before the mesh is rendered again.
  function update(attr: THREE.BufferAttribute, first: number, length: number) {
    const stride = 4 * attr.itemSize
    while (length > 0) {
      const n = Math.min(length, capacity - first)
      const start = first * stride,
        end = (first + n) * stride
      const pending = attr.updateRanges.find((r) => r.start <= end && r.start + r.count >= start)
      if (pending) {
        const last = Math.max(end, pending.start + pending.count)
        pending.start = Math.min(start, pending.start)
        pending.count = last - pending.start
      } else attr.addUpdateRange(start, end - start)
      first = 0
      length -= n
    }
    attr.needsUpdate = true
  }

  function flush(time: number) {
    if (dirty) {
      mesh.visible = true
      geo.setDrawRange(0, count * 6)
      const first = (next + capacity - dirty) % capacity
      update(position, first, dirty)
      update(uv, first, dirty)
      update(color, first, dirty)
      dirty = 0
    }
    if (!count || time - lastFade < 0.08) return
    lastFade = time
    if (time - slots[(next + capacity - 1) % capacity].birth > 22) return reset()
    const oldest = (next + capacity - count) % capacity
    let faded = 0
    for (; faded < count; faded++) {
      const i = (oldest + faded) % capacity
      const age = time - slots[i].birth
      if (age < 18) break
      opacity(i, ease((22 - age) / 4))
    }
    if (faded) update(color, oldest, faded)
  }

  return { mesh, wheels, point, reset, flush }
}
