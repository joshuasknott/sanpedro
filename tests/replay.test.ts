import test from 'node:test'
import { Group, type InstancedMesh } from 'three'
import { wheelGeometry, wheels } from '../src/car/wheels.ts'
import { FinishReplay } from '../src/game/replay.ts'
import assert from 'node:assert/strict'
import { createDriver } from '../scripts/qa/driver.ts'
import { fixedDt, neutral, type Vehicle } from '../src/game/physics.ts'
import { decodePace } from '../src/game/pace.ts'
import { Session } from '../src/game/session.ts'
import { setLanguage } from '../src/i18n.ts'
import { screen } from '../src/ui/screens.ts'
import { distance } from '../src/math.ts'
import { data, loadStreets } from './fixture.ts'

const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const g = new Session(loadStreets(), runs)
const input = { ...neutral(), gas: 1, slide: true, steer: -1, boost: true }
function pose(v: Vehicle) {
  const { x, z, yaw, gear, rpm, braking, boosting, offroad } = v
  return { x, z, yaw, gear, rpm, braking, boosting, offroad }
}
function compare(v: Vehicle, expected: ReturnType<typeof pose>) {
  assert.ok(distance(v, expected) < 0.0003)
  assert.ok(Math.abs(v.yaw - expected.yaw) < 0.0001)
  assert.ok(Math.abs(v.rpm - expected.rpm) < 0.001)
  assert.equal(v.gear, expected.gear)
  assert.equal(v.braking, expected.braking)
  assert.equal(v.boosting, expected.boosting)
  assert.equal(v.offroad, expected.offroad)
}

test('the last 14 seconds of a duel reproduce both cars without re-scoring or changing the finish', () => {
  g.race(0, true)
  const t = g.trial!,
    other = t.duel!.rival
  const drive = createDriver(t),
    samples = []
  for (let n = 0; n < 240 / fixedDt && !t.finished; n++) {
    g.step(fixedDt, drive(g.car))
    samples.push([pose(g.car), pose(other)])
  }
  assert.equal(g.screen, 'result')
  assert.match(screen(g), /data-act="replay"/)
  const clock = g.time,
    before = JSON.stringify(g.save),
    player = pose(g.car),
    rival = pose(other)
  g.cues.length = 0
  g.watchFinish()
  const r = g.replay!
  assert.equal(g.active, false)
  assert.equal(g.playing, true)
  assert.equal(g.focus, r.car)
  assert.equal(r.duration, 14)
  assert.equal(g.sceneTime, clock - 14)
  const sequence = samples.slice(-1681)
  const initial = g.relocation
  assert.equal(r.lastFrame, sequence.length - 1)
  for (const [target, frame] of [
    [1400, 1400],
    [638.9, 639],
    [-1, 0],
    [2000, 1680],
  ]) {
    g.seekReplay(target)
    assert.equal(r.frame, frame)
    assert.equal(r.paused, true)
    assert.equal(g.playing, false)
    const time = g.sceneTime
    g.step(fixedDt, input)
    compare(r.car, sequence[frame][0])
    compare(r.rival!, sequence[frame][1])
    assert.equal(g.sceneTime, time)
  }
  g.seekReplay(NaN)
  assert.equal(g.relocation, initial + 4)
  assert.equal(r.frame, r.lastFrame)
  g.toggleReplay()
  assert.equal(g.playing, true)
  assert.equal(r.frame, 0)
  assert.equal(g.relocation, initial + 5)
  for (let i = 0; i < sequence.length; i++) {
    compare(r.car, sequence[i][0])
    compare(r.rival!, sequence[i][1])
    assert.equal(r.view, i < 639 ? 'quarter' : i < 1143 ? 'cockpit' : 'front')
    g.step(fixedDt, input)
  }
  assert.equal(g.screen, 'result')
  assert.equal(g.sceneTime, clock)
  assert.equal(g.replay, undefined)
  assert.deepEqual(player, pose(g.car))
  assert.deepEqual(rival, pose(other))
  assert.equal(JSON.stringify(g.save), before)
  assert.deepEqual(g.cues, [])
})

test('a time trial can be watched at half speed, exited and replayed with the original result', () => {
  g.race(1)
  const t = g.trial!,
    drive = createDriver(t)
  for (let i = 0; i < 240 / fixedDt && !t.finished; i++) g.step(fixedDt, drive(g.car))
  assert.equal(g.screen, 'result')
  const before = JSON.stringify(g.save),
    clock = g.time
  setLanguage('es')
  try {
    assert.match(screen(g), /Ver llegada/)
    g.watchFinish()
    const r = g.replay!
    assert.match(screen(g), /Cámara lenta/)
    assert.equal(r.rival, undefined)
    r.slow = true
    r.camera = 1
    assert.equal(r.view, 'chase')
    for (let i = 0; i < 240; i++) g.step(fixedDt, input)
    assert.equal(r.elapsed, 1)
    r.camera = 2
    assert.equal(r.view, 'cockpit')
    g.toggleReplay()
    g.step(fixedDt, input)
    assert.equal(r.elapsed, 1)
    g.seekReplay(33)
    g.toggleReplay()
    g.step(fixedDt, input)
    assert.equal(r.frame, 33)
    g.step(fixedDt, input)
    assert.equal(r.frame, 34)
    g.toggleReplay()
    g.endReplay()
    assert.equal(g.screen, 'result')
    assert.equal(g.sceneTime, clock)
    g.watchFinish()
    assert.equal(r.elapsed, 0)
    assert.equal(r.slow, false)
    assert.equal(r.paused, false)
    assert.equal(r.camera, 0)
    assert.equal(JSON.stringify(g.save), before)
    g.endReplay()
  } finally {
    setLanguage('en')
  }
})

test('orbit holds the chosen angle through a seek and replay wheel phases follow signed travel', () => {
  g.race(0, true)
  const r = new FinishReplay(g.physics, true)
  const rival = g.trial!.duel!.rival
  for (let i = 0; i <= 720; i++) {
    g.car.speed = i > 480 ? -6 : 12
    rival.speed = 18
    r.record(g.car, rival)
  }
  r.start()
  r.seek(480)
  const mount = r.mount
  r.orbit(61, 10, -250)
  assert.equal(r.view, 'orbit')
  assert.ok(Math.abs(r.mount.angle - mount.angle - 0.366) < 1e-6)
  assert.ok(r.mount.elevation > mount.elevation && r.mount.radius < mount.radius)
  const custom = r.mount
  assert.ok(Math.abs(r.wheelDistance - 48.1) < 0.0001)
  assert.ok(Math.abs(r.rivalWheelDistance! - 72.15) < 0.0001)
  r.seek(720)
  assert.equal(r.paused, true)
  assert.deepEqual(r.mount, custom)
  assert.ok(Math.abs(r.wheelDistance - 36.1) < 0.0001)
  r.orbit(0, 1e4, -1e5)
  assert.equal(r.mount.radius, 3.25)
  assert.equal(r.mount.elevation, 1.41)
  r.nextCamera()
  assert.equal(r.view, 'front')
  r.start()
  assert.equal(r.view, 'quarter')
  assert.equal(r.paused, false)
})

test('seeking to the same frame restores both axles without disturbing the result car', () => {
  const body = new Group()
  const update = wheels(body, wheelGeometry())
  const rims = body.getObjectByName('Alloys and discs') as InstancedMesh
  const phase = () => Array.from(rims.instanceMatrix.array)
  update(3.8, 0.03)
  const parked = phase()
  update(0, 0.03, undefined, 110.03)
  const measured = phase()
  assert.notDeepEqual(parked, measured)
  update(4, 0, undefined, 120.3)
  assert.notDeepEqual(phase(), measured)
  update(0, 0.03, undefined, 110.03)
  assert.deepEqual(phase(), measured)
  update(0, 0.03)
  assert.deepEqual(phase(), parked)
})

test('resetting to a gate discards pre-teleport samples and cannot enter replay mid-race', () => {
  g.race(0)
  const r = g.trial!.replay!
  for (let i = 0; i < 6 / fixedDt; i++) g.step(fixedDt, neutral())
  assert.equal(r.available, true)
  g.rescue()
  assert.equal(r.duration, 0)
  assert.equal(r.available, false)
  for (let i = 0; i < 2 / fixedDt; i++) g.step(fixedDt, neutral())
  assert.equal(r.available, true)
  g.watchFinish()
  assert.equal(g.screen, 'drive')
  g.race(0)
  assert.equal(g.trial!.replay!.duration, 0)
})
