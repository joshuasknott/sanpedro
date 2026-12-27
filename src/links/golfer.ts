import * as THREE from 'three'
import { Tailor, hands, polo, portrait, shoe, sleeve, trousers } from './athlete/tailor.ts'
import { equipment, lie, puttLie, shaft, toe, face, drop } from './athlete/club.ts'

const { sin, cos, max, min, sqrt } = Math
const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1)
const { smoothstep, clamp } = THREE.MathUtils

// Nonuniform Hermite tracks. Settle, coil, return through the ball and
// decelerate over the lead foot. Angles are unwrapped through the release.
// time | grip xyz | shaft sweep, plane, roll | hips, chest, lean, tilt | shift z, rise, heel
const stroke = [
  [-1, -0.825, 1.6, 0.506, 4.39, 0.69, 1.75, -0.71, -1.52, 0.48, -0.08, 0.062, 0.022, 0],
  [-0.8, -0.688, 1.4, 0.56, 3.67, 0.6, 1.5, -0.59, -1.24, 0.49, -0.05, 0.055, 0.009, 0],
  [-0.58, -0.561, 1.14, 0.504, 2.6, 0.54, 1.15, -0.4, -0.88, 0.51, 0.0, 0.041, 0.001, 0],
  [-0.3, -0.47, 0.91, 0.324, 1.13, 0.47, 0.72, -0.18, -0.43, 0.51, 0.07, 0.021, -0.004, 0],
  [0, -toe - shaft * sin(lie), 0.022 + drop + shaft * cos(lie), face, 0, lie, 0, 0, 0, 0.5, 0.192, 0, 0, 0],
  [0.3, -0.413, 0.891, -0.406, -1.13, 0.5, -0.7, 0.63, 0.68, 0.46, 0.13, -0.092, 0.003, 0.23],
  [0.58, -0.52, 1.158, -0.594, -2.57, 0.59, -1.24, 0.92, 1.14, 0.36, 0.14, -0.118, 0.021, 0.57],
  [0.8, -0.785, 1.482, -0.599, -3.91, 0.79, -1.74, 1.22, 1.62, 0.23, 0.12, -0.144, 0.027, 0.92],
  [1, -1.08, 1.63, -0.38, -5.12, -0.78, -2.1, 1.47, 2.02, 0.09, 0.11, -0.156, 0.029, 1.16],
]

function sample(out: number[], t: number) {
  let k = 0
  while (k < stroke.length - 2 && stroke[k + 1][0] < t) ++k
  const a = stroke[max(0, k - 1)],
    b = stroke[k],
    c = stroke[k + 1],
    d = stroke[min(stroke.length - 1, k + 2)]
  const dt = c[0] - b[0],
    u = (t - b[0]) / dt
  for (let i = 1; i < b.length; ++i) {
    const v0 = ((c[i] - a[i]) * dt) / (c[0] - a[0]),
      v1 = ((d[i] - b[i]) * dt) / (d[0] - b[0])
    out[i] = b[i] + u * (v0 + u * (3 * (c[i] - b[i]) - 2 * v0 - v1 + u * (2 * (b[i] - c[i]) + v0 + v1)))
  }
}

export function createGolfer() {
  const root = new THREE.Group()
  root.name = 'Golfer'
  const model = new Tailor(),
    bones: THREE.Bone[] = []
  function bone(name: string) {
    const b = new THREE.Bone()
    b.name = name
    bones.push(b)
    return b
  }
  const pelvis = bone('Pelvis'),
    chest = bone('Chest'),
    head = bone('Head'),
    grip = bone('Grip')
  polo(model, bones.indexOf(pelvis), bones.indexOf(chest))
  model.bind(bones.indexOf(head))
  portrait(model)
  model.bind(bones.indexOf(grip))
  hands(model)
  const club = equipment(grip)
  function side(s: number) {
    const label = s < 0 ? 'Lead' : 'Trail'
    const arm = bone(label + 'Arm'),
      forearm = bone(label + 'Forearm')
    const thigh = bone(label + 'Thigh'),
      shin = bone(label + 'Shin'),
      foot = bone(label + 'Foot')
    sleeve(model, bones.indexOf(arm), bones.indexOf(forearm))
    trousers(model, bones.indexOf(thigh), bones.indexOf(shin))
    model.bind(bones.indexOf(foot))
    shoe(model, s)
    return { s, arm, forearm, thigh, shin, foot, shoulder: new THREE.Vector3(), wrist: new THREE.Vector3() }
  }
  const lead = side(-1),
    trail = side(1)
  const body = new THREE.SkinnedMesh(
    model.geometry(true),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
    }),
  )
  body.name = 'Player'
  body.add(...bones)
  body.bind(new THREE.Skeleton(bones))
  // Conservative local bounds avoid per-frame CPU skinning for culling.
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(-0.85, 0.98, 0), 1.44)
  body.castShadow = body.receiveShadow = true
  root.add(body)

  const q = new THREE.Quaternion(),
    dir = new THREE.Vector3(),
    pole = new THREE.Vector3()
  const hip = new THREE.Vector3(),
    ankle = new THREE.Vector3(),
    pivot = new THREE.Vector3()
  const track = new Array<number>(stroke[0].length).fill(0)
  // Upper and lower bone origins coincide at the joint. The local Y axes
  // point up the limb, so the shared edge loops close even in deep flexion.
  function bend(
    upper: THREE.Bone,
    lower: THREE.Bone,
    start: THREE.Vector3,
    end: THREE.Vector3,
    a: number,
    b: number,
    px: number,
    py: number,
    pz: number,
  ) {
    dir.subVectors(end, start)
    const length = dir.length()
    dir.divideScalar(length)
    const reach = max(1, length / (a + b))
    const along = (length + ((a * a - b * b) * reach * reach) / length) * 0.5
    // Ease into full extension instead of snapping through a locked elbow.
    const r2 = a * a * reach * reach - along * along
    const radius = sqrt(0.5 * (r2 + sqrt(r2 * r2 + 0.000003)))
    pole.set(px, py, pz)
    pole.addScaledVector(dir, -dir.dot(pole)).normalize()
    upper.position.copy(start).addScaledVector(dir, along).addScaledVector(pole, radius)
    lower.position.copy(upper.position)
    upper.quaternion.setFromUnitVectors(Y, dir.subVectors(start, upper.position).normalize())
    lower.quaternion.setFromUnitVectors(Y, dir.subVectors(lower.position, end).normalize())
    upper.scale.y = upper.position.distanceTo(start) / a
    lower.scale.y = lower.position.distanceTo(end) / b
  }

  function stance(limb: typeof lead, heel: number, width: number, base: number) {
    const { s, thigh, shin, foot } = limb
    const lift = s > 0 ? heel : 0
    const flare = s > 0 ? -0.1 + lift * 0.57 : 0.27
    foot.quaternion.setFromAxisAngle(Y, flare).multiply(q.setFromAxisAngle(Z, -lift))
    pivot.set(0.186, 0.002, 0)
    foot.position.copy(pivot).applyQuaternion(foot.quaternion).negate()
    foot.position.x += base + 0.186 * cos(s > 0 ? -0.1 : 0.27)
    foot.position.y += 0.002 + 0.01 * lift
    foot.position.z += s * width - 0.186 * sin(s > 0 ? -0.1 : 0.27)
    ankle.set(0, 0.092, 0).applyQuaternion(foot.quaternion).add(foot.position)
    hip
      .set(0, 0, s * 0.088)
      .applyQuaternion(pelvis.quaternion)
      .add(pelvis.position)
    bend(thigh, shin, hip, ankle, 0.426, 0.426, 1, 0, 0.18 * s - lift * 0.69)
  }

  function anchor(limb: typeof lead) {
    limb.shoulder
      .set(0, 0.457, limb.s * 0.192)
      .applyQuaternion(chest.quaternion)
      .add(chest.position)
    limb.wrist.set(-0.027, 0.023 - limb.s * 0.031, 0.018 * limb.s).applyQuaternion(grip.quaternion)
  }

  function limit(limb: typeof lead, reach: number) {
    dir.copy(limb.wrist).add(grip.position).sub(limb.shoulder)
    const length = dir.length()
    if (length > reach) grip.position.addScaledVector(dir, reach / length - 1)
  }

  function swingArm(limb: typeof lead, t: number) {
    const { s, arm, forearm, shoulder, wrist } = limb
    wrist.add(grip.position)
    bend(arm, forearm, shoulder, wrist, 0.312, 0.291, -0.74, -1, 0.34 * s + t * 0.22)
  }

  function update(swing: number, power: number, putter: boolean, idleTime: number) {
    const s = clamp(swing, -1, 1),
      p = clamp(power, 0, 1)
    const back = s < -0.32
    // Preserve speed at impact even though the follow-through gets more time.
    const phase = back
      ? -smoothstep(s, -1, -0.32)
      : s < 0
        ? -cos(((s + 0.32) * Math.PI) / 0.64)
        : 1 - (1 - s) ** (Math.PI / 0.64)
    const t = phase * (0.24 + 0.76 * p)
    const idle = 1 - smoothstep(s, -1, -0.87)
    const breath = 0.0025 * idle * sin(idleTime * 2.4)
    const address = back ? 1 - smoothstep(s, -1, -0.75) : 0
    const waggle = idle * sin(idleTime * 3.2)
    const through = putter ? 0 : smoothstep(s, -0.32, 0.14) * (1 - smoothstep(s, 0, 0.35)) * (0.35 + 0.65 * p)
    sample(track, putter ? 0 : t)
    const yaw = track[7] + through * 0.47,
      twist = track[8] + through * 0.26 + (putter ? 0.15 * t : 0)
    const lean = track[9] + (putter ? 0.112 : 0)
    const tilt = track[10] + (putter ? 0.14 * t : 0)
    pelvis.position.set(
      putter ? -0.875 : -0.955,
      0.915 + track[12] + breath,
      putter ? -0.053 : track[11] - 0.069 * through,
    )
    pelvis.quaternion.setFromAxisAngle(Y, yaw)
    chest.position.copy(pelvis.position)
    chest.quaternion
      .setFromAxisAngle(Z, -lean)
      .multiply(q.setFromAxisAngle(Y, twist))
      .multiply(q.setFromAxisAngle(X, tilt))
    head.position.set(0.032, 0.628, 0).applyQuaternion(chest.quaternion).add(chest.position)
    const watch = putter ? 0 : smoothstep(t, 0.18, 0.89)
    head.quaternion
      .setFromAxisAngle(Y, watch * 1.63 + (putter ? 0 : min(t, 0) * 0.14))
      .multiply(q.setFromAxisAngle(Z, -0.96 + watch * 0.99 + breath))
    const width = putter ? 0.159 : 0.219,
      base = putter ? -0.796 : -0.882
    stance(lead, 0, width, base)
    stance(trail, max(0, track[13]) + 0.078 * through, width, base)

    club.putter.visible = putter
    club.iron.visible = !putter
    if (putter) {
      const arc = -0.285 * t + 0.036 * address + 0.002 * waggle
      const radius = 0.38
      grip.position.set(
        -toe - shaft * sin(puttLie),
        0.022 + drop + shaft * cos(puttLie) + radius * (1 - cos(arc)),
        face + radius * sin(arc),
      )
      grip.quaternion.setFromAxisAngle(X, -arc).multiply(q.setFromAxisAngle(Z, puttLie))
    } else {
      grip.position.set(track[1], track[2] + breath + 0.009 * address, track[3] + 0.042 * address)
      grip.quaternion
        .setFromAxisAngle(Z, track[5] + 0.007 * waggle)
        .multiply(q.setFromAxisAngle(X, -track[4] - 0.012 * waggle))
        .multiply(q.setFromAxisAngle(Y, -track[6]))
    }
    anchor(lead)
    anchor(trail)
    // Pin the strike and allow the wrists to guide the grip around the body at the top.
    if (!putter) {
      const allowance = 0.602 + 0.038 * (1 - smoothstep(Math.abs(t), 0.045, 0.2))
      limit(lead, allowance)
      limit(trail, allowance)
    }
    swingArm(lead, putter ? 0 : t)
    swingArm(trail, putter ? 0 : t)
  }
  update(-1, 1, false, 0)
  return { root, update }
}
