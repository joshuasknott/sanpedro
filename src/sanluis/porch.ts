import { Batch, type Vertex } from '../landmarks/geometry.ts'
import { Batch as Sheet, canvasTexture } from '../world/batch.ts'
import * as THREE from 'three'
import { honey, iron, lime, marble, ochre } from './elevations.ts'

// Curved inscription on the ochre lintel, typeset locally. No photo textures.
export function inscription() {
  const { ctx, texture } = canvasTexture(512, 128)
  ctx.fillStyle = '#482e20'
  ctx.textAlign = 'center'
  function line(label: string, size: number, width: number, baseline: number, rise: number) {
    ctx.font = 'bold ' + size + 'px Georgia, serif'
    const step = width / (label.length - 1)
    for (let i = 0; i < label.length; i++) {
      const t = (2 * i) / (label.length - 1) - 1
      ctx.save()
      ctx.translate(256 + (width * t) / 2, baseline + rise * t * t)
      ctx.rotate(Math.atan((4 * rise * t) / width))
      ctx.fillText(label[i], 0, 0, step * 1.04)
      ctx.restore()
    }
  }
  line('TENENCIA DE ALCALDÍA', 44, 449, 46, 38)
  line('San Pedro Alcántara', 38, 335, 87, 21)
  const sign = new Sheet()
  sign.quad([-1.12, 3.73, 0.239], [1.12, 3.73, 0.239], [1.12, 4.29, 0.239], [-1.12, 4.29, 0.239], 0xffffff)
  const mesh = new THREE.Mesh(sign.build(), new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.35 }))
  mesh.name = 'Tenencia de Alcaldía · San Pedro Alcántara'
  mesh.receiveShadow = true
  return mesh
}

function standards(m: Batch) {
  for (const s of [-1, 0, 1]) {
    const x = 1.45 * s,
      y = s ? 9.19 : 10.02,
      z = 1.825
    m.tube(0xb5b2a7, [x, 5.04, z], [x, y, z], 0.044, 7, 0.025)
    m.tube(0xb99855, [x, y - 0.07, z], [x, y + 0.06, z], 0.062, 7, 0.012, true)
    const cloth = (u: number, v: number): Vertex => [
      x + u * (0.82 - 0.11 * v) + 0.027,
      y - 0.13 - v * 0.81 - 0.68 * u * u,
      z + u * (0.155 + 0.15 * Math.sin(8 * u + v * 0.9)) + 0.05 * u * v,
    ]
    const bands = s < 0 ? [0x138459, lime, 0x138459] : s ? [0x233f85] : [0xbf2428, 0xf1bc35, 0xf1bc35, 0xbf2428]
    bands.forEach((color, i) => {
      for (let j = 0; j < 12; j++) {
        const u = j / 12,
          v = i / bands.length,
          w = (i + 1) / bands.length
        m.quad(color, cloth(u, w), cloth(u + 1 / 12, w), cloth(u + 1 / 12, v), cloth(u, v))
      }
    })
    if (s === 1)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          u = 0.48 + 0.23 * Math.cos(a),
          v = 0.5 + 0.21 * Math.sin(a)
        const [px, py, pz] = cloth(u, v)
        m.box(0xffd454, px, py, pz, 0.031, 0.034, 0.044)
      }
  }
}

export function porch(shell: Batch, fine: Batch, toe: number) {
  // Five steps and a west-side access ramp. The top is level with the doors.
  for (let i = 0; i < 5; i++) {
    const top = 0.1932 * (i + 1),
      z = 3.164 - i * 0.329
    shell.box(0xc6ab8a, 0, (top - 0.21) / 2, z, 2.24, top + 0.21, 0.329)
    fine.box(marble, 0, top - 0.011, z + 0.02, 2.24, 0.037, 0.353)
  }
  shell.box(marble, 0, 0.363, 0.84, 3.59, 1.2, 1.68)
  for (const s of [-1, 1]) {
    const x = s * 1.47
    shell.box(honey, x, 0.39, 2.504, 0.704, 1.22, 1.65)
    shell.box(marble, x, 1.066, 2.504, 0.738, 0.14, 1.7)
    shell.tube(iron, [x, 1.135, 1.801], [x, 4.715, 1.801], 0.054, 8)
    for (const y of [1.14, 1.74, 4.46]) fine.tube(iron, [x, y, 1.801], [x, y + 0.16, 1.801], 0.095, 8, 0.062)
    fine.box(iron, x, 4.681, 0.971, 0.149, 0.172, 1.879)
    fine.tube(iron, [s * 1.092, 1.67, 1.71], [s * 1.092, 1.13, 3.196], 0.029)
    fine.tube(iron, [s * 1.092, 0.953, 1.71], [s * 1.092, 1.67, 1.71], 0.029)
    fine.tube(iron, [s * 1.092, 1.13, 3.196], [s * 1.162, 1.13, 3.196], 0.032)
    fine.box(iron, s * 1.46, 2.67, 0.052, 0.414, 0.242, 0.089)
    fine.box(s < 0 ? 0x855e35 : lime, s * 1.46, 2.67, 0.101, 0.372, 0.201, 0.029)
  }
  const a = -8.012,
    b = -1.795,
    rise = 0.966
  shell.block(
    0xcab79b,
    [a, toe - 0.15, 1.65],
    [b, rise - 0.15, 1.65],
    [b, rise, 1.65],
    [a, toe, 1.65],
    [a, toe - 0.15, 0.273],
    [b, rise - 0.15, 0.273],
    [b, rise, 0.273],
    [a, toe, 0.273],
  )
  for (const z of [0.314, 1.625]) {
    shell.tube(iron, [a, toe + 0.929, z], [b, rise + 0.929, z], 0.028, 7)
    fine.tube(iron, [a, toe + 0.03, z], [b, rise + 0.03, z], 0.023, 6)
    for (let i = 0; i <= 40; i++) {
      const x = a + ((b - a) * i) / 40,
        y = toe + ((rise - toe) * i) / 40
      const w = i % 10 ? 0.018 : 0.048
      fine.box(iron, x, y + 0.462, z, w, 0.933, w)
    }
  }
  // Balcony, white soffit, scrolled iron skirt and returned rails.
  shell.box(honey, 0, 4.209, 0.107, 2.33, 1.086, 0.244)
  shell.box(lime, 0, 4.805, 0.972, 3.49, 0.106, 1.97)
  shell.box(honey, 0, 4.93, 0.97, 3.53, 0.164, 2)
  shell.box(marble, 0, 5.029, 0.966, 3.567, 0.04, 2.036)
  function rail(length: number, n: number) {
    shell.box(iron, 0, 6.035, 0, length + 0.04, 0.052, 0.05)
    shell.box(iron, 0, 5.154, 0, length, 0.047, 0.045)
    for (let i = 0; i <= n; i++) {
      const x = length * (i / n - 0.5)
      fine.box(iron, x, 5.548, 0, 0.023, 0.999, 0.026)
      fine.tube(iron, [x, 5.504, 0], [x, 5.572, 0], 0.018, 5, 0.048)
      fine.tube(iron, [x, 5.572, 0], [x, 5.64, 0], 0.048, 5, 0.018)
      if (i === n) continue
      for (let j = 0; j < 8; j++) {
        const p = (a: number): Vertex => [
          x + length / (2 * n) + 0.064 * Math.cos(a),
          5.228 + 0.067 * Math.sin(a),
          0,
        ]
        fine.tube(iron, p((j * Math.PI) / 4), p(((j + 1) * Math.PI) / 4), 0.008, 4)
      }
    }
  }
  shell.elevation(0, 1.899, 0, () => fine.elevation(0, 1.899, 0, () => rail(3.31, 22)))
  for (const s of [-1, 1]) {
    shell.elevation(s * 1.655, 0.959, Math.PI / 2, () =>
      fine.elevation(s * 1.655, 0.959, Math.PI / 2, () => rail(1.88, 12)),
    )
    fine.box(ochre, s * 0.961, 6.56, 0.252, 0.124, 0.379, 0.148)
    fine.tube(0xffe6b9, [s * 0.961, 6.45, 0.36], [s * 0.961, 6.715, 0.36], 0.064, 6, 0.104, true)
    fine.tube(iron, [s * 0.961, 6.715, 0.36], [s * 0.961, 6.808, 0.36], 0.13, 6, 0.018, true)
  }
  standards(shell)
}
