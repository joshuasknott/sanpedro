import { Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Sphere, Vector3 } from 'three'
import { sides } from '../car/geometry.ts'
import { armShapes, foreLength, grips, portrait, seated, upperLength, wrist } from './model.ts'

export function createPilot() {
  const root = new Group()
  root.name = 'Pilot'
  root.position.x = -0.346
  const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
  seated().mount(root, cloth, 'Shirt and belt')
  const head = portrait().mount(root, cloth, 'Driver')
  head.position.set(-0.005, 1.069, 0.151)

  // Match the inclined 171 mm rim in car/cabin.ts. Both grips move in
  // the column's frame. The hub and spokes are part of the fixed interior.
  const column = new Group()
  column.position.set(0, 0.749, -0.298)
  column.rotation.x = -Math.atan2(0.074, 0.154)
  root.add(column)
  const hands = grips().mount(column, cloth, 'Grip')
  const rest = 0.308
  // Bake the neutral clock positions into each half of the grip mesh.
  const pos = hands.geometry.getAttribute('position')
  const point = new Vector3()
  const zAxis = new Vector3(0, 0, 1),
    yAxis = new Vector3(0, 1, 0)
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).applyAxisAngle(zAxis, Math.sign(pos.getX(i)) * rest)
    pos.setXYZ(i, point.x, point.y, point.z)
  }
  hands.geometry.computeVertexNormals()

  const [sleeves, forearms] = armShapes().map((geometry, i) => {
    const mesh = new InstancedMesh(geometry, cloth, 2)
    mesh.name = i === 0 ? 'Sleeves' : 'Forearms'
    mesh.receiveShadow = true
    mesh.boundingSphere = new Sphere(new Vector3(0, 0.8, -0.07), 0.53)
    root.add(mesh)
    return mesh
  })
  const arms = sides.map((s) => ({
    shoulder: new Vector3(s * 0.162, 0.9, 0.129),
    grip: new Vector3(...wrist(s)).applyAxisAngle(zAxis, s * rest),
    pole: new Vector3(0.16 * s, -1, 0.1),
  }))
  const hand = new Vector3(),
    elbow = new Vector3(),
    line = new Vector3()
  const rotation = new Quaternion(),
    matrix = new Matrix4()
  function bone(mesh: InstancedMesh, i: number, a: Vector3, b: Vector3) {
    rotation.setFromUnitVectors(yAxis, line.subVectors(b, a).normalize())
    mesh.setMatrixAt(i, matrix.makeRotationFromQuaternion(rotation).setPosition(a))
  }

  function reach(angle: number) {
    hands.rotation.z = angle
    // Solve each elbow on the circle defined by two fixed bone lengths.
    // Project the preferred down/out direction onto its plane.
    for (let i = 0; i < arms.length; i++) {
      const { shoulder, grip, pole } = arms[i]
      hand.copy(grip).applyQuaternion(hands.quaternion).applyQuaternion(column.quaternion).add(column.position)
      line.subVectors(hand, shoulder)
      const d = line.length()
      line.divideScalar(d)
      const along = (d * d + upperLength ** 2 - foreLength ** 2) / (2 * d)
      const radius = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2))
      elbow
        .copy(pole)
        .addScaledVector(line, -pole.dot(line))
        .setLength(radius)
        .add(shoulder)
        .addScaledVector(line, along)
      bone(sleeves, i, shoulder, elbow)
      bone(forearms, i, elbow, hand)
    }
    sleeves.instanceMatrix.needsUpdate = forearms.instanceMatrix.needsUpdate = true
  }
  reach(0)

  let time = 0,
    glance = 0
  function update(dt: number, speedMps: number, steerRadians: number) {
    const step = Math.max(0, Math.min(0.1, dt))
    time += step
    // Match the cockpit's 12:1 ratio near centre, easing into a limited
    // reach at low-speed full lock instead of crossing the driver's arms.
    const angle = 0.54 * Math.tanh((12 * steerRadians) / 0.54)
    if (Math.abs(hands.rotation.z - angle) > 0.0001) reach(angle)
    const target = 0.24 * Math.tanh(steerRadians * (2 + 0.21 * Math.abs(speedMps)))
    glance += (target - glance) * (1 - Math.exp(-7 * step))
    head.rotation.set(-0.026 + 0.008 * Math.sin(2.1 * time), glance, 0.1 * glance, 'YXZ')
    head.position.y = 1.069 + 0.0016 * Math.sin(1.57 * time)
  }
  return { root, update }
}
