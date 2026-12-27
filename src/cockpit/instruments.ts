import * as THREE from 'three'
import { Batch, aft } from '../car/geometry.ts'
import { frame, lathe, offset, pad } from './trim.ts'
import type { Frame, Trim } from './trim.ts'
import { pointerAngle, print } from './printing.ts'
import type { Labels } from './printing.ts'

export const cluster = frame(0, -0.258, -0.698, -0.365)
export const consoleFace = frame(0.376, -0.309, -0.674, -0.32, -0.405)

function needle(root: THREE.Group, f: Frame, r: number, i: number) {
  const b = new Batch()
  // A translucent-looking vermilion blade with bright spine and counterweight.
  for (const sign of [-1, 1]) {
    b.grid(
      1,
      1,
      (u, v) => [sign * r * u * (0.029 - 0.019 * v), r * (v * 0.995 - 0.1), 0.0058 - u * 0.0016],
      aft,
      sign === -1 ? 0xff9d65 : 0xff3518,
    )
  }
  pad(b, frame(0, -r * 0.117, 0.0046), r * 0.084, r * 0.22, 0.002, r * 0.023, 0xc0250c)
  const pivot = new THREE.Group()
  pivot.position.set(...f(0, 0, 0))
  const axis = (v: [number, number, number]) => new THREE.Vector3(...v).sub(pivot.position)
  pivot.setRotationFromMatrix(new THREE.Matrix4().makeBasis(axis(f(1, 0, 0)), axis(f(0, 1, 0)), axis(f(0, 0, 1))))
  const pointer = b.mount(
    pivot,
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    ['Tachometer', 'Speedometer', 'Oil pressure', 'Voltmeter'][i],
  )
  root.add(pivot)
  return (value: number) => {
    pointer.rotation.z = pointerAngle(i, value)
  }
}

export function instruments(root: THREE.Group, trim: Trim, labels: Labels) {
  const centres = [
    offset(cluster, -0.078, 0, 0),
    offset(cluster, 0.078, 0, 0),
    offset(consoleFace, -0.055, 0.072, 0),
    offset(consoleFace, 0.055, 0.072, 0),
  ]
  const pointers = centres.map((f, i) => {
    const big = i < 2,
      r = big ? 0.0668 : 0.0405,
      n = big ? 64 : 44
    // Recessed dial, chamfered black bezel, polished fine edge and spindle.
    lathe(
      trim.resin,
      f,
      [
        [r + 0.0075, -0.013],
        [r + 0.0075, 0.008],
        [r + 0.005, 0.011],
        [r + 0.002, 0.011],
        [r - 0.001, 0.008],
        [r - 0.001, -0.002],
        [0, -0.002],
      ],
      (_, v) => (v < 0.4 ? 0x353438 : 0x101116),
      n,
    )
    lathe(
      trim.alloy,
      f,
      [
        [r + 0.005, 0.0108],
        [r + 0.004, 0.0123],
        [r + 0.0023, 0.012],
        [r + 0.0015, 0.0104],
      ],
      0xc9bba7,
      n,
    )
    labels.add(f, r * 2, r * 2, print.faces[i])
    lathe(
      trim.resin,
      f,
      [
        [r * 0.134, 0.006],
        [r * 0.134, 0.009],
        [r * 0.104, 0.011],
        [0, 0.011],
      ],
      0x1e1f22,
      24,
    )
    lathe(
      trim.alloy,
      f,
      [
        [r * 0.07, 0.011],
        [r * 0.055, 0.012],
        [0, 0.012],
      ],
      0xad9e85,
      16,
    )
    return needle(root, f, r, i)
  })
  const changeGear = labels.add(offset(centres[0], 0, -0.029, 0.0006), 0.0112, 0.0176, print.gear(1))
  const trip = Array.from({ length: 5 }, (_, i) =>
    labels.add(offset(centres[1], (i - 2) * 0.0079, -0.0285, 0.0006), 0.0076, 0.012, print.digit(0)),
  )
  pad(trim.thread, offset(centres[1], 0.0118, -0.034, 0.001), 0.001, 0.002, 0.0002, 0.0003, 0xffb781)
  // Below MARCHA and TRIP in the unswept bottom sector of each dial.
  const left = labels.add(offset(centres[0], 0, -0.055, 0.0006), 0.023, 0.013, print.off)
  const right = labels.add(offset(centres[1], 0, -0.055, 0.0006), 0.023, 0.013, print.off)
  let lastSignal = 0
  // The shift lamp and dipped-beam indicator occupy the space between the clocks.
  const lamp = (x: number, symbol: typeof print.beam) => {
    const f = offset(cluster, x, 0.054, 0)
    lathe(
      trim.resin,
      f,
      [
        [0.011, -0.012],
        [0.011, 0.001],
        [0.009, 0.003],
        [0, 0.003],
      ],
      0x0e0f12,
      20,
    )
    const set = labels.add(offset(f, 0, 0, 0.0035), 0.016, 0.016, print.off)
    let lit = false
    return (on: boolean) => {
      if (lit !== on) {
        lit = on
        set(on ? symbol : print.off)
      }
    }
  }
  const shift = lamp(-0.013, print.shift),
    dipped = lamp(0.013, print.beam)
  let lastGear = 1,
    metres = 0,
    shown = 0
  return (dt: number, speed: number, rpm: number, gear: number, evening: boolean, signal = 0) => {
    const mps = Math.abs(speed)
    pointers[0](rpm)
    pointers[1](mps * 3.6)
    // The auxiliary instruments model the oil pump and alternator under load.
    pointers[2](Math.min(5.45, rpm * 0.00142))
    pointers[3](rpm < 350 ? 4.4 : 5.85 + Math.min(0.4, rpm * 0.00015) - (evening ? 0.24 : 0))
    shift(rpm >= 6650 && gear > 0 && gear < 6)
    dipped(evening)
    if (signal !== lastSignal) {
      left(signal < 0 ? print.left : print.off)
      right(signal > 0 ? print.right : print.off)
      lastSignal = signal
    }
    const range = THREE.MathUtils.clamp(Math.round(gear), -1, 6)
    if (range !== lastGear) changeGear(print.gear((lastGear = range)))
    metres = (metres + dt * mps) % 10000000
    const ticks = Math.floor(metres / 100)
    if (ticks !== shown) {
      for (let i = 0; i < 5; i++) {
        const k = 10 ** (4 - i),
          digit = Math.floor(ticks / k) % 10
        if (digit !== Math.floor(shown / k) % 10) trip[i](print.digit(digit))
      }
      shown = ticks
    }
  }
}
