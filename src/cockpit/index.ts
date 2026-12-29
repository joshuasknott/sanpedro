import * as THREE from 'three'
import { fitRain } from '../car/beads.ts'
import { fitLivery } from '../car/livery.ts'
import { dashboard } from './dash.ts'
import { instruments } from './instruments.ts'
import { Labels } from './printing.ts'
import { createWindscreen } from './rain.ts'
import { coachwork } from './surround.ts'
import { Trim, leather } from './trim.ts'
import { steering } from './wheel.ts'
import { createGloves } from '../gloves/index.ts'

/** Camera-local cockpit for the left-hand-drive Riviera. Caller controls visibility. */
export function createCockpit() {
  const root = new THREE.Group()
  root.name = 'Riviera · cockpit'
  const trim = new Trim(),
    labels = new Labels(),
    skin = leather()
  const { enamel, mirrors, parked } = coachwork(root, trim)
  const livery = fitLivery(enamel, true)
  const beads = fitRain(enamel)
  dashboard(trim, labels)
  const readouts = instruments(root, trim, labels)
  const wheel = steering(root, trim, labels, skin)
  const gloves = createGloves(skin)
  root.add(gloves.root)
  trim.mount(root, skin, 'Cabin')
  const markings = labels.mount(root)
  let previous = 0,
    pitch = 0,
    roll = 0,
    phase = 0
  let lastPaint = -1,
    night: boolean | undefined
  const { clamp, damp } = THREE.MathUtils
  let rain: ReturnType<typeof createWindscreen> | undefined

  function weather(enabled: boolean, clock: number, speed: number, night: boolean, quality: number) {
    beads(enabled && quality >= 3)
    if (enabled) rain ??= createWindscreen(root, parked)
    rain?.(enabled, clock, speed, night, quality)
  }

  function update(
    dt: number,
    speed: number,
    rpm: number,
    steer: number,
    gear: number,
    evening: boolean,
    paint: number,
    aspect: number,
    stripes = false,
    signal = 0,
  ) {
    livery(stripes)
    if (paint !== lastPaint) enamel.color.setHex((lastPaint = paint))
    if (evening !== night) {
      night = evening
      markings.color.setHex(evening ? 0xffbe76 : 0xffffff)
    }
    const step = clamp(dt, 0, 0.1)
    readouts(step, speed, rpm, gear, evening, signal)
    // 12:1 rack. A positive road-wheel angle is left (CCW as seen from the seat).
    wheel.rotation.z = 12 * steer
    gloves.update(step, steer)
    const accel = step > 0 ? clamp((speed - previous) / step, -16, 12) : 0
    previous = speed
    pitch = damp(pitch, accel / 16, 7, step)
    roll = damp(roll, clamp((Math.tan(steer) * speed * speed) / 32, -1, 1), 8, step)
    phase = (phase + step * (6 + Math.abs(speed) * 0.49)) % (20 * Math.PI)
    const bob = Math.sin(phase) * 0.00034 + Math.cos(phase * 1.7) * Math.min(Math.abs(speed) * 0.000026, 0.001)
    // Slide the eye back slightly on narrow screens without squashing the dials.
    const back = 0.034 * clamp((0.71 - aspect) / 0.31, 0, 1)
    root.position.set(-0.004 * roll, -back * 0.29 + bob, -back - pitch * 0.007)
    root.rotation.set(pitch * 0.004, 0, roll * 0.006)
  }

  update(0, 0, 900, 0, 1, false, 0xc01021, 16 / 9)
  return { root, enamel, update, mirrors, weather }
}
