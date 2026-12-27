import * as THREE from 'three'
import type { Frame } from './trim.ts'
import { tau } from '../car/geometry.ts'

type Box = [number, number, number, number]
const width = 1536,
  height = 768
const ivory = '#fff7df'
const rad = Math.PI / 180

// The printed scale and the mechanical pointers share the same calibration.
export const scales = [
  { start: -132, sweep: 264, max: 8000, major: 8, divisions: 5, label: '×1000', unit: 'r/min' },
  { start: -132, sweep: 264, max: 240, major: 12, divisions: 4, label: 'km/h', unit: '' },
  { start: -112, sweep: 224, max: 6, major: 3, divisions: 4, label: 'bar', unit: '' },
  { start: -108, sweep: 216, max: 8, major: 2, divisions: 4, label: 'V', unit: '' },
]
export const pointerAngle = (i: number, value: number) => {
  const s = scales[i]
  return -(s.start + s.sweep * THREE.MathUtils.clamp(value / s.max, 0, 1)) * rad
}

export const print = {
  faces: [
    [0, 0, 512, 512],
    [512, 0, 512, 512],
    [1024, 0, 256, 256],
    [1280, 0, 256, 256],
  ] as Box[],
  name: [1024, 268, 512, 132] as Box,
  hazard: [1024, 403, 104, 104] as Box,
  demist: [1134, 403, 104, 104] as Box,
  lamp: [1244, 403, 104, 104] as Box,
  shift: [1354, 403, 94, 96] as Box,
  beam: [1452, 403, 84, 96] as Box,
  off: [1508, 671, 22, 48] as Box,
  gear: (n: number): Box => [(n + 1) * 64, 512, 64, 112],
  digit: (d: number): Box => [536 + d * 48, 512, 48, 96],
  // Clear strip below the trip digits and above the switch legends.
  left: [548, 612, 44, 24] as Box,
  right: [604, 612, 44, 24] as Box,
  stereo: [1024, 516, 512, 108] as Box,
  arrows: [0, 640, 256, 120] as Box,
  wipers: [264, 640, 256, 120] as Box,
  presets: [536, 640, 696, 120] as Box,
  lights: [1244, 640, 256, 120] as Box,
}

function artwork() {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function text(s: string, x: number, y: number, size: number, color = ivory, style = 'bold', w = 512) {
    c.fillStyle = color
    c.font = style + ' ' + size + 'px Arial, sans-serif'
    c.fillText(s, x, y, w)
  }
  function line(points: number[], color = ivory, thick = 6) {
    c.strokeStyle = color
    c.lineWidth = thick
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let j = 2; j < points.length; j += 2) c.lineTo(points[j], points[j + 1])
    c.stroke()
  }
  function arc(x: number, y: number, r: number, a: number, b: number, color: string, thick: number) {
    c.beginPath()
    c.arc(x, y, r, (a - 90) * rad, (b - 90) * rad)
    c.strokeStyle = color
    c.lineWidth = thick
    c.stroke()
  }
  function at(box: Box, paint: () => void, scale = 1) {
    c.save()
    c.translate(box[0] + box[2] / 2, box[1] + box[3] / 2)
    c.scale(scale, scale)
    paint()
    c.restore()
  }
  for (const [i, s] of scales.entries())
    at(
      print.faces[i],
      () => {
        const small = i > 1
        const wash = c.createRadialGradient(0, 18, 24, 0, 0, 255)
        wash.addColorStop(0, '#23252a')
        wash.addColorStop(0.72, '#121419')
        wash.addColorStop(0.94, '#090c11')
        wash.addColorStop(1, '#020306')
        c.fillStyle = wash
        c.beginPath()
        c.arc(0, 0, 255, 0, tau)
        c.fill()
        const red = '#ff4629'
        arc(0, 0, 234, s.start, s.start + s.sweep, '#e9e0cf', 2)
        if (i === 0) arc(0, 0, 224, 92.4, 132, '#cc2816', 24)
        if (small) arc(0, 0, 220, s.start, s.start + 26, red, 26)
        for (let j = 0; j <= s.major * s.divisions; j++) {
          const a = s.start + (s.sweep * j) / (s.major * s.divisions)
          const major = j % s.divisions === 0,
            half = j % s.divisions === s.divisions / 2
          c.save()
          c.rotate(a * rad)
          const thick = small ? (major ? 11 : 6) : major ? 6 : half ? 4 : 2.8
          c.fillStyle = i === 0 && a >= 92 ? '#ffd9b5' : ivory
          c.fillRect(-thick / 2, -233, thick, major ? 33 : half ? 23 : 15)
          c.restore()
          if (major) {
            const value = ((j / s.divisions) * s.max) / s.major
            const label = String(i === 0 ? value / 1000 : i === 3 ? value + 8 : value)
            const r = small ? 143 : i === 0 ? 163 : 165
            text(
              label,
              r * Math.sin(a * rad),
              -r * Math.cos(a * rad),
              small ? 66 : i === 0 ? 45 : 36,
              i === 0 && a >= 96 ? '#ff664a' : ivory,
              'bold',
              small ? 98 : i === 1 ? 51 : 62,
            )
          }
        }
        text(s.label, 0, small ? 81 : -86, small ? 50 : 27)
        if (s.unit) text(s.unit, 0, -57, 21, '#e0d8c8', 'normal')
        if (i === 1) {
          c.fillStyle = '#060708'
          c.fillRect(-81, 84, 162, 51)
          text('TRIP', 0, 161, 17, '#cbbfaa')
        }
        if (i === 0) {
          c.fillStyle = '#534a36'
          c.fillRect(-29, 73, 58, 76)
          c.fillStyle = '#070706'
          c.fillRect(-27, 75, 54, 72)
          text('MARCHA', 0, 171, 15, '#cbbfaa')
        }
        if (i === 2) {
          line(
            [
              -43, 141, -43, 125, -14, 125, -14, 112, -31, 112, 1, 112, -14, 112, -14, 125, 10, 125, 33, 114, 47,
              119, 31, 123, 6, 148, -43, 148, -43, 141, -57, 122, -43, 122,
            ],
            ivory,
            7,
          )
          line([48, 129, 48, 144], ivory, 7)
        }
        if (i === 3) {
          line([-40, 121, 40, 121, 40, 162, -40, 162, -40, 121], ivory, 6)
          for (const x of [-21, 21]) {
            line([x - 9, 142, x + 9, 142], ivory, 5)
            line([x - 7, 113, x + 7, 113], ivory, 6)
          }
          line([21, 133, 21, 151], ivory, 5)
        }
        // A weak reflection of the dashboard hood on the mineral glass.
        const sheen = c.createLinearGradient(-38, -214, 8, 108)
        sheen.addColorStop(0, 'rgba(156,194,224,0.11)')
        sheen.addColorStop(0.76, 'rgba(82,101,126,0.025)')
        sheen.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = sheen
        c.beginPath()
        c.arc(0, 0, 244, 0, tau)
        c.fill()
      },
      i > 1 ? 0.5 : 1,
    )

  for (let n = -1; n <= 6; n++)
    at(print.gear(n), () => {
      c.fillStyle = '#140f08'
      c.fillRect(-32, -56, 64, 112)
      text(n < 0 ? 'R' : n === 0 ? 'N' : String(n), 0, 3, 88, '#ffc764', 'bold', 54)
    })
  for (let d = 0; d < 10; d++)
    at(print.digit(d), () => {
      const tape = c.createLinearGradient(0, -48, 0, 48)
      tape.addColorStop(0, '#08090c')
      tape.addColorStop(0.46, '#363634')
      tape.addColorStop(1, '#0b0b0b')
      c.fillStyle = tape
      c.fillRect(-23, -48, 46, 96)
      text(String(d), 0, 3, 72, ivory, 'bold', 40)
    })
  at(print.name, () => {
    c.fillStyle = '#c7b8a1'
    c.font = 'italic bold 119px Georgia, serif'
    c.fillText('Riviera', 0, 8, 472)
    line([-216, 48, -110, 48, 215, 39], '#eadbc0', 3)
  })
  at(print.hazard, () => {
    for (const r of [42, 24]) line([0, -r, r, r * 0.74, -r, r * 0.74, 0, -r], ivory, 6)
  })
  at(print.demist, () => {
    line([-42, -30, 42, -30, 42, 32, -42, 32, -42, -30], ivory, 5)
    for (const x of [-20, 0, 20]) {
      line([x - 4, 21, x + 4, 4, x - 4, -4, x, -21], ivory, 4)
      line([x - 7, -13, x, -21, x + 5, -10], ivory, 4)
    }
  })
  function lamp(color: string) {
    arc(7, 0, 32, 0, 180, color, 8)
    line([7, 32, 7, -32], color, 8)
    for (const y of [-23, -8, 7, 22]) line([-3, y, -39, y + 11], color, 7)
  }
  at(print.lamp, () => lamp(ivory))
  at(print.beam, () => lamp('#63ffb6'), 0.88)
  at(print.shift, () => {
    line([-31, 0, 0, -33, 31, 0], '#ff5825', 13)
    line([0, -33, 0, 36], '#ff5825', 16)
  })
  for (const box of [print.left, print.right]) {
    at(box, () => {
      if (box === print.left) c.scale(-1, 1)
      c.fillStyle = '#42ff85'
      c.beginPath()
      c.moveTo(-18, -4)
      c.lineTo(3, -4)
      c.lineTo(3, -10)
      c.lineTo(18, 0)
      c.lineTo(3, 10)
      c.lineTo(3, 4)
      c.lineTo(-18, 4)
      c.fill()
    })
  }
  at(print.stereo, () => {
    c.fillStyle = '#211507'
    c.fillRect(-256, -54, 512, 108)
    const amber = '#ffb454'
    text('FM 1', -190, -7, 36, amber)
    text('96.3', -5, 6, 93, amber, 'bold', 195)
    text('MHz', 150, 18, 31, amber)
    text('ST', 214, -20, 21, amber)
    for (let i = 0; i < 5; i++) c.fillRect(181 + i * 13, 33 - 7 * i, 8, 7 * (i + 1))
  })
  at(print.arrows, () => {
    for (let side = 0; side < 2; side++) {
      const x = 63
      line([x, -42, x - 42, 1, x - 21, 1, x - 21, 37, x + 21, 37, x + 21, 1, x + 42, 1, x, -42])
      c.rotate(Math.PI)
    }
  })
  at(print.wipers, () => {
    line([-108, -27, -78, 32, 73, 32, 106, -27])
    arc(0, 157, 199, -33, 33, ivory, 7)
    line([-25, 45, 12, -14, -42, -14, 63, -14], ivory, 8)
  })
  at(print.presets, () => {
    for (let i = 0; i < 6; i++) text(String(i + 1), (i - 2.5) * 116, 2, 59)
  })
  at(print.lights, () => {
    text('0   I   II', 0, 0, 76)
  })
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export class Labels {
  private points: number[] = []
  private indices: number[] = []
  private uv: number[] = []
  private attribute!: THREE.BufferAttribute

  add(f: Frame, w: number, h: number, box: Box) {
    const first = this.points.length / 3
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      this.points.push(...f((x * w) / 2, (y * h) / 2, 0))
    this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    const rect = ([x, y, a, b]: Box) => {
      const l = (x + 1) / width,
        r = (x + a - 1) / width
      const t = 1 - (y + 1) / height,
        d = 1 - (y + b - 1) / height
      return [l, d, r, d, r, t, l, t]
    }
    this.uv.push(...rect(box))
    return (next: Box) => {
      this.attribute.set(rect(next), first * 2)
      this.attribute.needsUpdate = true
    }
  }

  mount(root: THREE.Group) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3))
    g.setAttribute('uv', (this.attribute = new THREE.Float32BufferAttribute(this.uv, 2)))
    g.setIndex(this.indices)
    const material = new THREE.MeshBasicMaterial({
      map: artwork(),
      alphaTest: 0.45,
      toneMapped: false,
      fog: false,
    })
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'Dial scales, displays and switch legends'
    root.add(mesh)
    return material
  }
}
