import * as THREE from 'three'
import { contactHeight } from '../azahar/floor.ts'
import { axles } from '../car/body.ts'
import type { contact } from '../car/suspension.ts'
import { clamp, type Pose } from '../math.ts'
import type { Streets } from '../world/town.ts'

const width = 3.32,
  length = 5.84
const [front, rear] = axles
const xs = [-width / 2, -1.06, -0.77, -0.51, 0, 0.51, 0.77, 1.06, width / 2]
const zs = [
  -length / 2,
  -2.08,
  front.z - 0.265,
  front.z,
  front.z + 0.265,
  0,
  rear.z - 0.265,
  rear.z,
  rear.z + 0.265,
  2.08,
  length / 2,
]

// The chassis blocks diffuse light over a broad area. Only the four
// loaded contact patches block nearly all of it. Work in metres with the
// actual axle centres rather than painting a second dark rectangle over
// the first. One alpha texture and one draw, including on Eco.
function shade(x: number, z: number) {
  const qx = Math.max(0, Math.abs(x) - 0.58)
  const qz = Math.max(0, Math.abs(z) - 1.64)
  const body = 0.72 * (1 - THREE.MathUtils.smoothstep(Math.hypot(qx, qz), 0.06, 0.82))
  const axle = z < 0 ? front : rear
  const dx = (Math.abs(x) - axle.halfTrack) / axle.width,
    dz = z - axle.z
  const patch = 0.915 * Math.exp(-3.1 * dx * dx - 86 * dz * dz)
  const shoulder = 0.785 * Math.exp(-0.71 * dx * dx - 14 * dz * dz)
  return 1 - (1 - body) * (1 - patch) * (1 - shoulder)
}

function contactMap() {
  const w = 128,
    h = 256
  const pixels = new Uint8Array(w * h * 4).fill(255)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      pixels[(j * w + i) * 4 + 3] = Math.round(
        255 * shade(((i + 0.5) / w - 0.5) * width, (0.5 - (j + 0.5) / h) * length),
      )
    }
  const map = new THREE.DataTexture(pixels, w, h)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function groundShadow() {
  const geometry = new THREE.PlaneGeometry(width, length, xs.length - 1, zs.length - 1)
  const position = geometry.getAttribute('position') as THREE.BufferAttribute
  position.setUsage(THREE.DynamicDrawUsage)
  const uv = geometry.getAttribute('uv')
  let i = 0
  for (const z of zs)
    for (const x of xs) {
      position.setXYZ(i, x, 0, z)
      uv.setXY(i++, 0.5 + x / width, 0.5 - z / length)
    }
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3.5)
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0x090c13,
      map: contactMap(),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  )
  mesh.name = 'Tyre contact'
  mesh.renderOrder = -1
  let x0 = Infinity,
    z0 = Infinity,
    yaw0 = Infinity
  function follow(streets: Streets, pose: Pose, road: ReturnType<typeof contact>) {
    if (x0 === pose.x && z0 === pose.z && yaw0 === pose.yaw) return
    x0 = pose.x
    z0 = pose.z
    yaw0 = pose.yaw
    // Cancel the rig's Rx(pitch) Rz(roll). The grid now projects
    // vertically, including when both axles sit on a crowned speed table.
    // The rig is already 12 mm above the surface for camera clearance.
    mesh.rotation.set(-road.pitch, 0, -road.roll, 'ZXY')
    const s = Math.sin(yaw0),
      c = Math.cos(yaw0)
    let i = 0
    for (const z of zs)
      for (const x of xs) {
        const floor = contactHeight(streets, x0 + c * x + s * z, z0 - s * x + c * z)
        position.setY(i++, clamp(floor - road.height + 0.003, -0.52, 0.52))
      }
    position.needsUpdate = true
  }
  return { mesh, follow }
}
