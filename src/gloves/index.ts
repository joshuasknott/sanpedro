import * as THREE from 'three'
import { forearm, glove, wrist } from './model.ts'

const rest = 0.15,
  low = -0.245,
  high = 0.265
const travel = high - low,
  reach = rest - low,
  push = high - rest
const { clamp, euclideanModulo, smoothstep } = THREE.MathUtils

// Follow the rim together near centre. The pushing hand reaches its stop
// first and slides down to meet the pulling hand at the bottom of its stroke.
// From there the hands alternate carrying the wheel up and pulling it down.
function feed(phase: number) {
  const distance = Math.abs(phase)
  if (distance < reach) {
    if (phase <= push) return rest + phase
    return high - (travel * (phase - push)) / (reach - push)
  }
  const p = euclideanModulo(distance - reach, travel * 2)
  const height = Math.min(p, travel * 2 - p)
  // Start the loose hand a little ahead of its partner, easing off
  // before it takes the next stroke. The driving hand tracks 1:1.
  const sliding = phase > 0 !== p < travel
  return low + height + (sliding ? 0.125 * Math.sin((Math.PI * height) / travel) : 0)
}

export function createGloves(leather: THREE.MeshStandardMaterial) {
  const root = new THREE.Group()
  root.name = 'Riviera · driving gloves'
  root.position.set(0, -0.272, -0.508)
  root.rotation.x = -0.35

  const pattern = glove(),
    arms = forearm()
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.83 })
  const nappa = leather.clone()
  nappa.roughness = 0.56
  const up = new THREE.Vector3(0, 0, 1)
  const aim = new THREE.Vector3()
  const pair = [-1, 1].map((side) => {
    const hand = new THREE.Mesh(pattern, nappa),
      arm = new THREE.Mesh(arms, skin)
    hand.scale.x = side
    hand.name = side < 0 ? 'Left glove' : 'Right glove'
    arm.name = side < 0 ? 'Left forearm' : 'Right forearm'
    root.add(hand, arm)
    const anchor = new THREE.Vector3(...wrist).multiplyScalar(0.001)
    anchor.x *= side
    const elbow = new THREE.Vector3(0.254 * side, -0.175, 0.256)
    return { side, hand, arm, anchor, elbow }
  })
  function pose(phase: number, release: number) {
    for (const { side, hand, arm, anchor, elbow } of pair) {
      const p = phase * side
      // Blend across the reversals. A negative slope is the sliding hand.
      const a = feed(p - 0.046),
        b = feed(p + 0.046)
      const angle = (side * (a + feed(p - 0.023) + feed(p) + feed(p + 0.023) + b)) / 5
      const other = feed(-p + 0.046) - feed(-p - 0.046)
      const free = release * smoothstep(a - b, 0, 0.035) * smoothstep(other, 0, 0.035)
      hand.rotation.z = angle
      hand.position.set(side * 0.003 * free, 0, 0.001 * free).applyQuaternion(hand.quaternion)
      hand.morphTargetInfluences![0] = free
      arm.position.copy(anchor).applyQuaternion(hand.quaternion).add(hand.position)
      arm.quaternion.setFromUnitVectors(up, aim.subVectors(elbow, arm.position).normalize())
    }
  }
  pose(0, 0)
  let last = 0,
    phase = 0,
    release = 0
  function update(dt: number, steerRadians: number) {
    if (!root.visible || root.parent?.visible === false) return
    const rack = steerRadians * 12
    // Keyboard inputs can exceed 50 rad/s at parking speeds. Let the rim
    // slip instead of trying to play many shuffles in a single frame.
    const step = clamp(dt, 0, 0.1)
    if (!step) return
    const limit = step * 1.85
    const delta = rack - last
    last = rack
    let target = phase + delta
    if (Math.abs(rack) < 0.11 && Math.abs(delta) < limit) target = rack
    else if (rack * target < 0) target = 0
    const advance = clamp(target - phase, -limit, limit)
    const slide = smoothstep(Math.abs(advance) / step, 0.015, 0.34)
    const next = THREE.MathUtils.damp(release, slide, 24, step)
    if (Math.abs(advance) < 1e-7 && Math.abs(next - release) < 1e-5) return
    phase += advance
    release = next
    pose(phase, release)
  }
  return { root, update }
}
