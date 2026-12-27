// node --experimental-strip-types scripts/qa/record-pace.ts
import { writeFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { fixedDt } from '../../src/game/physics.ts'
import { Session } from '../../src/game/session.ts'
import { decodePace } from '../../src/game/pace.ts'
import type { Pace } from '../../src/game/pace.ts'
import { mix, turn } from '../../src/math.ts'
import { loadStreets } from '../../tests/fixture.ts'
import { createDriver } from './driver.ts'

type State = ReturnType<Pace['sample']>
const session = new Session(loadStreets())
if (fixedDt !== 1 / 120 || session.races.length !== 6) throw Error('Unexpected clock or course count')

// Node's Session uses a private, in-memory Journal. Record actual car state
// after every step, including the stationary start and exact finish tick.
function record(index: number) {
  session.race(index)
  const { car, relocation } = session
  const trial = session.trial!
  const drive = createDriver(trial)
  const states: State[] = []
  while (!trial.finished) {
    if (!session.active || session.trial !== trial) throw Error('Interrupted run on ' + trial.event.id)
    session.step(fixedDt, drive(car))
    const tick = Math.round(trial.time * 120)
    if (tick < 0) continue
    if (
      tick !== states.length ||
      tick > 65535 ||
      session.relocation !== relocation ||
      car.offroad ||
      !trial.perfect ||
      !Number.isFinite(car.x + car.z + car.yaw + car.speed + car.steer + trial.progress)
    )
      throw Error('Invalid run on ' + trial.event.id)
    const { x, z, yaw, speed, steer, braking } = car
    states.push({ x, z, yaw, speed, steer, braking, progress: trial.progress })
  }
  if (trial.splits.length !== trial.event.gates.length) throw Error('Missing gates')
  return { id: trial.event.id, splits: trial.splits.map((s) => Math.round(s * 120)), states }
}

// Keep the 10 Hz baseline, shortening individual intervals at switches,
// gates, fast steering changes and discontinuities in route projection.
function fits(states: State[], start: number, end: number) {
  const a = states[start],
    b = states[end]
  for (let i = start + 1; i < end; i++) {
    const p = states[i],
      f = (i - start) / (end - start)
    if (
      Math.abs(mix(a.progress, b.progress, f) - p.progress) > 0.045 ||
      Math.abs(mix(a.speed, b.speed, f) - p.speed) > 0.12 ||
      Math.abs(mix(a.steer, b.steer, f) - p.steer) > 0.008 ||
      Math.abs(turn(a.yaw + turn(b.yaw - a.yaw) * f - p.yaw)) > 0.002
    )
      return false
  }
  return true
}

function keyframes(states: State[], splits: number[]) {
  const ticks = [0],
    gates = new Set(splits)
  for (let start = 0; start < states.length - 1;) {
    let end = start + 1
    while (
      end < states.length - 1 &&
      end - start < 12 &&
      !gates.has(end) &&
      states[end].braking === states[start].braking
    )
      end++
    while (!fits(states, start, end)) end--
    ticks.push(end)
    start = end
  }
  return ticks
}

// Buffer's checked writes also reject out-of-range deltas and oversized sets.
const out = Buffer.alloc(150000)
let offset = out.write('PAC1')
const byte = (n: number) => {
  offset = out.writeUInt8(n, offset)
}
const short = (n: number) => {
  offset = out.writeUInt16LE(n, offset)
}
const signed = (n: number) => {
  offset = out.writeInt16LE(n, offset)
}
const mm = (n: number) => Math.round(n * 1000)
byte(session.races.length)
for (const index of session.races.keys()) {
  const { id, states, splits } = record(index)
  const ticks = keyframes(states, splits)
  byte(id.length)
  offset += out.write(id, offset, 'ascii')
  byte(splits.length)
  splits.forEach(short)
  short(ticks.length)
  let prev = states[0],
    last = 0
  offset = out.writeInt32LE(mm(prev.x), offset)
  offset = out.writeInt32LE(mm(prev.z), offset)
  for (const tick of ticks) {
    const p = states[tick]
    byte((tick - last) | (p.braking ? 128 : 0))
    // Delta of rounded values avoids cumulative quantisation drift.
    signed(mm(p.x) - mm(prev.x))
    signed(mm(p.z) - mm(prev.z))
    signed(mm(p.progress) - (tick ? mm(prev.progress) : 0))
    signed(Math.round(p.yaw * 10000))
    short(mm(p.speed))
    signed(Math.round(p.steer * 10000))
    prev = p
    last = tick
  }
  console.log(
    id,
    (last / 120).toFixed(3) + 's',
    splits.length + ' gates',
    ticks.length + ' samples',
    ((120 * (ticks.length - 1)) / last).toFixed(2) + ' Hz',
  )
}
const bytes = Uint8Array.from(out.subarray(0, offset))
decodePace(bytes.buffer)
writeFileSync(new URL('../../public/data/pace.bin', import.meta.url), bytes)
console.log(offset + ' bytes')
