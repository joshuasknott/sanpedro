// nice -n 12 node --experimental-strip-types scripts/qa/run-courses.ts [event-id ...]
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import process from 'node:process'
import { fixedDt } from '../../src/game/physics.ts'
import { Session } from '../../src/game/session.ts'
import { Streets } from '../../src/world/town.ts'
import { createDriver } from './driver.ts'

const read = (name: string) => readFileSync(new URL('../../public/data/' + name, import.meta.url))
const shorts = (b: Uint8Array) => new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2)
const streets = new Streets(
  JSON.parse(read('town.json').toString('utf8')),
  shorts(read('altitude.bin')),
  shorts(gunzipSync(read('surface.bin'))),
)
if (!streets.data.buildings.length) throw Error('No building collisions loaded')
const session = new Session(streets)
const selected = new Set(process.argv.slice(2))
for (const id of selected) if (!session.races.some((r) => r.id === id)) throw Error('Unknown event ' + id)
if (session.races.length !== 6) throw Error('Expected six courses')

// Count any contact resolved by the real collision system, including glancing
// contacts too soft to count towards the trial's impact score.
let touched = false
const touch = session.physics.touch.bind(session.physics)
session.physics.touch = (...args) => {
  const hit = touch(...args)
  if (hit) touched = true
  return hit
}

function run(index: number) {
  session.race(index)
  const { car, relocation } = session
  const trial = session.trial!
  const { route, event } = trial
  const drive = createDriver(trial)
  let progress = 0
  const problems = new Map<string, number>()
  const fail = (why: string) => {
    if (!problems.has(why)) problems.set(why, Math.round(progress))
  }
  let offset = 0,
    at = 0,
    edge = -Infinity,
    closestEdge = 0,
    contacts = 0,
    gates = 0
  let best = 0,
    advanced = 0,
    footprint = -Infinity,
    closestBody = 0
  const edgeAt = (x: number, z: number) => streets.nearest(x, z)?.edge ?? Infinity
  const limit = Math.ceil((30 + route.length / 2) / fixedDt)
  for (let tick = 0; tick < limit && !trial.finished; tick++) {
    const x0 = car.x,
      z0 = car.z
    touched = false
    session.step(fixedDt, drive(car))
    if ((!session.active && !trial.finished) || session.trial !== trial || session.relocation !== relocation) {
      fail('interrupted')
      break
    }
    if (!Number.isFinite(car.x + car.z + car.speed + trial.progress + trial.time)) {
      fail('non-finite state')
      break
    }
    if (touched) {
      contacts++
      fail('contact')
    } else if (Math.hypot(car.x - x0, car.z - z0) > Math.hypot(car.vx, car.vz) * fixedDt + 1e-6) fail('jump')
    // Audit the original polyline in a small, continuous window. A gate on
    // the far side of a roundabout must not make us jump to the exit.
    const near = route.closest(car, Math.max(0, progress - 4), progress + 16)
    progress = near.s
    if (Math.abs(trial.progress - progress) > 10) fail('progress jump')
    if (near.distance > offset) {
      offset = near.distance
      at = progress
    }
    const roadEdge = edgeAt(car.x, car.z)
    if (roadEdge > edge) {
      edge = roadEdge
      closestEdge = progress
    }
    if (roadEdge > 0 || car.offroad) fail('outside asphalt')
    // Same three-disc footprint as Collision.touch. Skip the extra street
    // queries when even the furthest possible corner would improve the margin.
    if (roadEdge + 1.31 + 0.91 > footprint) {
      const x = 1.31 * Math.sin(car.yaw),
        z = 1.31 * Math.cos(car.yaw)
      const body = Math.max(roadEdge, edgeAt(car.x + x, car.z + z), edgeAt(car.x - x, car.z - z)) + 0.91
      if (body > footprint) {
        footprint = body
        closestBody = progress
      }
    }
    if (footprint > 0) fail('body outside asphalt')
    if (near.distance > route.at(progress).road.width / 2) fail('outside route')
    if (trial.index !== gates) {
      const s = event.gates[gates]
      const gate = route.at(s)
      const dx = car.x - gate.x,
        dz = car.z - gate.z
      const along = -Math.sin(gate.yaw) * dx - Math.cos(gate.yaw) * dz
      const across = Math.abs(Math.cos(gate.yaw) * dx - Math.sin(gate.yaw) * dz)
      const forward = -Math.sin(gate.yaw) * car.vx - Math.cos(gate.yaw) * car.vz
      if (
        forward <= 0 ||
        trial.index !== gates + 1 ||
        across > gate.road.width / 2 ||
        Math.abs(along) > 0.6 ||
        Math.abs(s - progress) > gate.road.width / 2 ||
        Math.cos(car.yaw - gate.yaw) <= 0 ||
        trial.splits[gates] !== trial.time ||
        trial.time <= (trial.splits[gates - 1] ?? 0)
      )
        fail('gate')
      gates = trial.index
    }
    if (progress > best + 1) {
      best = progress
      advanced = tick
    }
    if (tick - advanced > 8 / fixedDt) {
      fail('stalled')
      break
    }
  }
  if (
    !trial.finished ||
    session.screen !== 'result' ||
    gates !== event.gates.length ||
    trial.splits.length !== gates ||
    event.gates.at(-1) !== route.length ||
    route.length - progress > 1
  )
    fail('incomplete')
  if (!trial.perfect || trial.hits) fail('imperfect')
  const errors = [...problems].map(([why, s]) => why + '@' + s + 'm').join(', ')
  console.log(
    `${event.id.padEnd(8)} ${trial.time.toFixed(2)}s  ${Math.round(route.length)}m  ${gates}/${event.gates.length} gates  ` +
      `offset ${offset.toFixed(2)}m @${Math.round(at)}m  edge ${edge.toFixed(2)}m @${Math.round(closestEdge)}m  ` +
      `body clearance ${(-footprint).toFixed(2)}m @${Math.round(closestBody)}m  ` +
      `${trial.hits} hits / ${contacts} contact frames  ${errors || 'PASS'}`,
  )
  if (errors) process.exitCode = 1
}

for (const [index, event] of session.races.entries()) {
  if (!selected.size || selected.has(event.id)) run(index)
}
