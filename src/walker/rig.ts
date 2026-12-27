import {
  Bone,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Uint16BufferAttribute,
  Vector3,
} from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sides, smooth } from '../car/geometry.ts'
import { portrait } from '../pilot/model.ts'
import { hand, shirt, shoe, sleeve, trousers, waist } from './tailor.ts'

export const hip = 0.981,
  knee = 0.531,
  ankle = 0.086,
  offset = 0.094

export function dress() {
  const bones: Bone[] = [],
    pieces: BufferGeometry[] = []
  function joint(name: string, x: number, y: number, z: number, parent?: Bone) {
    const bone = new Bone()
    bone.name = name
    bone.position.set(x, y, z)
    parent?.add(bone)
    bones.push(bone)
    return bone
  }
  // Blend across joint bands. Keep small features (buttons, stitching,
  // collar) on exactly the same weights as their underlying surface.
  function bind(
    geo: BufferGeometry,
    a: Bone,
    b = a,
    blend = (y: number, x: number) => 0,
    c = b,
    end = (y: number) => 0,
  ) {
    const p = geo.getAttribute('position')
    const indices: number[] = [],
      weights: number[] = []
    const i = bones.indexOf(a),
      j = bones.indexOf(b),
      k = bones.indexOf(c)
    for (let n = 0; n < p.count; n++) {
      const y = p.getY(n),
        v = blend(y, p.getX(n)),
        w = end(y)
      indices.push(i, j, k, 0)
      weights.push(1 - v, v - w, w, 0)
    }
    geo.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    pieces.push(geo)
  }

  const pelvis = joint('Pelvis', 0, hip, 0)
  const spine = joint('Spine', 0, 1.095 - hip, 0, pelvis)
  const head = joint('Head', 0, 1.616 - 1.095, -0.023, spine)
  bind(waist().build(), pelvis)
  bind(
    shirt().build(),
    pelvis,
    spine,
    (y) => smooth(1.064, 1.36, y),
    head,
    (y) => smooth(1.57, 1.656, y),
  )
  bind(portrait().build().translate(0, 1.688, -0.036), head)
  const pair = sides.map((s) => {
    const name = s > 0 ? 'Right ' : 'Left '
    const upper = joint(name + 'arm', s * 0.192, 1.476 - 1.095, 0, spine)
    const elbow = joint(name + 'elbow', 0, -0.288, 0, upper)
    const wrist = joint(name + 'wrist', 0, -0.274, 0, elbow)
    bind(
      sleeve(s).build(),
      spine,
      upper,
      (y) => smooth(1.545, 1.43, y),
      elbow,
      (y) => smooth(1.245, 1.132, y),
    )
    bind(hand(s).build(), wrist)
    const thigh = joint(name + 'thigh', s * offset, 0, 0, pelvis)
    const shin = joint(name + 'shin', 0, knee - hip, 0, thigh)
    const foot = joint(name + 'foot', 0, ankle - knee, 0, shin)
    bind(
      trousers(s).build(),
      pelvis,
      thigh,
      (y, x) => smooth(0.94 + 0.064 * smooth(0.012, 0.088, Math.abs(x)), 0.836, y),
      shin,
      (y) => smooth(0.63, 0.446, y),
    )
    bind(shoe(s).build(), foot)
    return { s, upper, elbow, wrist, thigh, shin, foot }
  })
  const geo = mergeGeometries(pieces)
  const body = new SkinnedMesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }))
  body.name = 'Riviera · driver'
  body.add(pelvis)
  body.bind(new Skeleton(bones))
  body.receiveShadow = body.castShadow = true
  body.boundingSphere = new Sphere(new Vector3(0, 0.92, 0), 1.44)
  return { body, pelvis, spine, head, pair }
}
