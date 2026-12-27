import * as THREE from 'three'
import { Tailor } from './tailor.ts'

export const lie = 0.49,
  puttLie = 0.323,
  shaft = 0.864
// Hosel to the centre of the striking surface, measured at impact.
export const toe = 0.046,
  drop = 0.01,
  face = 0.021

function head(putter: boolean) {
  const m = new Tailor()
  const tilt = putter ? puttLie : lie
  const hosel = new THREE.Vector3(0, -shaft, 0)
  const rotate = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -tilt)
  const steel = 0xc3ccd0,
    carbon = 0x243440,
    gold = 0xe2a969
  // Model in the face frame, then bring it into shaft space.
  function align(p: THREE.Vector3) {
    p.x += toe
    p.y -= drop
    // Centre the iron loft between the turf and tee ball heights.
    p.z += putter ? 0.04 * (p.y + drop) - 0.001 : 0.22 * (p.y + drop - 0.008) - 0.00095
    p.applyQuaternion(rotate).add(hosel)
  }
  if (putter) {
    m.loft(
      carbon,
      [
        [-0.019, 0.057, 0.03, 0, 0.66, 0.032],
        [-0.015, 0.065, 0.034, 0, 1, 0.035],
        [0.011, 0.065, 0.034, 0, 1, 0.035],
        [0.015, 0.059, 0.03, 0, 1, 0.035],
      ],
      24,
      align,
    )
    m.loft(
      steel,
      [
        [-0.019, 0.057, 0.008, 0, 0.72, 0.009],
        [0.015, 0.059, 0.008, 0, 1, 0.009],
      ],
      24,
      align,
    )
    m.loft(
      0xffffff,
      [
        [0.015, 0.002, 0.023, 0, 1, 0.036],
        [0.016, 0.002, 0.023, 0, 1, 0.036],
      ],
      8,
      align,
    )
  } else {
    m.loft(
      steel,
      [
        [-0.021, 0.046, 0.009, 0, 0.7, 0.011],
        [-0.018, 0.054, 0.013, 0, 1, 0.013],
        [-0.009, 0.056, 0.014, 0.002, 1, 0.014],
        [0.015, 0.054, 0.006, 0.004, 1, 0.006],
        [0.03, 0.044, 0.004, 0.013, 1, 0.004],
        [0.035, 0.03, 0.003, 0.022, 1, 0.004],
      ],
      24,
      (p, a, i) => {
        if (i >= 3) p.y += 0.012 * Math.cos(a)
        align(p)
      },
    )
    m.oval(carbon, 0.008, 0.005, 0.017, 0.04, 0.014, 0.003, 14, align)
    m.oval(gold, 0.01, 0.006, 0.02, 0.023, 0.002, 0.002, 8, align)
    for (let i = -2; i <= 3; ++i) {
      m.oval(0x72808a, 0.006, 0.005 * i, -0.00025, 0.034, 0.0005, 0.0004, 8, align)
    }
  }
  m.loft(
    steel,
    [
      [-shaft, 0.008, 0.008],
      [-shaft + 0.046, 0.007, 0.007],
      [-shaft + 0.055, 0.005, 0.005],
    ],
    12,
  )
  m.loft(
    carbon,
    [
      [-shaft + 0.05, 0.006, 0.006],
      [-shaft + 0.073, 0.005, 0.005],
    ],
    10,
  )
  return new THREE.Mesh(
    m.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.29 }),
  )
}

export function equipment(grip: THREE.Bone) {
  const m = new Tailor()
  m.loft(
    0xc9d4dc,
    [
      [-shaft + 0.05, 0.004, 0.004],
      [-0.107, 0.007, 0.007],
    ],
    12,
  )
  m.loft(
    0x18222c,
    [
      [-0.135, 0.011, 0.011],
      [0.123, 0.014, 0.014],
      [0.128, 0.015, 0.015],
    ],
    14,
  )
  for (const y of [-0.128, 0.117])
    m.loft(
      0xf8f5ea,
      [
        [y, 0.015, 0.015],
        [y + 0.004, 0.015, 0.015],
      ],
      14,
    )
  const stem = new THREE.Mesh(
    m.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.35 }),
  )
  const iron = head(false),
    putter = head(true)
  iron.name = 'Iron'
  putter.name = 'Putter'
  for (const part of [stem, iron, putter]) {
    part.castShadow = part.receiveShadow = true
    grip.add(part)
  }
  return { iron, putter }
}
