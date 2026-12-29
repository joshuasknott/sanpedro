import * as THREE from 'three'
import type { Vehicle } from '../game/physics.ts'
import type { Streets } from '../world/town.ts'
import { axles } from '../car/body.ts'
import { clamp, damp, ease, mix, random, turn } from '../math.ts'
import { billboards } from './billboard.ts'
import { createSpray } from './spray.ts'
import { createTracks, tyreSurface } from './tracks.ts'

const axle = axles[1]
const amber = new THREE.Color(0xff7627),
  hot = new THREE.Color(0xffd592),
  blue = new THREE.Color(0x918aff)

export function createEffects(streets: Streets) {
  const root = new THREE.Group()
  const tracks = createTracks(streets),
    spray = createSpray(streets),
    fire = billboards(16, true)
  root.name = 'Riviera · effects'
  root.add(tracks.mesh, spray.clouds, spray.chips, fire.mesh)

  let rand = random(1992)
  const contacts = [0, 1].map(() => ({ kind: 0, x: 0, z: 0, y: 0 }))
  const mist = [0, 0],
    grit = [0, 0]
  let previous = NaN,
    raining = false,
    x = 0,
    z = 0,
    yaw = 0,
    time = 0
  let pitch = 0,
    roll = 0,
    boost = false,
    throttle = 0,
    gear = 0,
    flash = 0,
    heat = 0
  const body = new THREE.Object3D(),
    suspension = new THREE.Object3D(),
    tip = new THREE.Vector3()
  body.add(suspension)

  function exhaust(car: Vehicle, dt: number, evening: boolean) {
    pitch = damp(pitch, car.accel * 0.0012, 8, dt)
    roll = damp(roll, -car.speed * car.rate * 0.0015, 9, dt)
    const hotShift = car.gear > gear && gear > 0 && car.throttle > 0.72 && car.rpm > 4200
    const lift = throttle > 0.55 && car.throttle <= 0.55 && car.rpm > 4900
    flash = Math.max(0, flash - dt)
    if (car.speed > 2 && (hotShift || lift || boost !== car.boosting)) flash = car.boosting ? 0.135 : 0.095
    gear = car.gear
    throttle = car.throttle
    boost = car.boosting
    const fuel = boost ? 1 : flash ? 0.82 : ease((car.rpm - 3200) / 2600) * throttle * 0.54
    heat += fuel * 19 * dt
    if (!boost && !flash && heat < 1) return

    // Match Rig's four support points and its nested body animation. The
    // outlets are only 12 cm across, so a road crest matters at this scale.
    const sn = Math.sin(car.yaw),
      cs = Math.cos(car.yaw)
    const at = (ahead: number, right: number) =>
      tyreSurface(streets, car.x - sn * ahead + cs * right, car.z - cs * ahead - sn * right)
    const fl = at(1.3, -0.76),
      fr = at(1.3, 0.76),
      bl = at(-1.31, -0.76),
      br = at(-1.31, 0.76)
    body.position.set(car.x, (fl + fr + bl + br) * 0.25 + 0.012, car.z)
    body.rotation.set(Math.atan((fl + fr - bl - br) / 5.22), car.yaw, Math.atan((fr + br - fl - bl) / 3.04), 'YXZ')
    suspension.rotation.set(pitch, 0, roll)
    body.updateMatrixWorld()
    for (const sign of [-1, 1]) {
      tip.set(sign * 0.552, 0.205, 2.206).applyMatrix4(suspension.matrixWorld)
      if (heat >= 1)
        spray.emit(
          rand,
          tip.x,
          tip.y,
          tip.z,
          car.vx * 0.35 + sn * 3,
          car.vz * 0.35 + cs * 3,
          fuel,
          false,
          false,
          true,
        )
      if (!boost && !flash) continue
      const pulse = ease(flash / 0.1)
      const flicker = 0.5 + 0.27 * Math.sin(time * 77 + sign) + 0.23 * Math.sin(time * 129)
      const power = (evening ? 0.91 : 0.81) * (pulse * 0.82 + (boost ? 0.13 + flicker * 0.24 : 0))
      const length = (0.105 + 0.22 * pulse) * (0.56 + 0.44 * flicker)
      fire.add(tip.x, tip.y, tip.z, 0.31, amber, power * 0.21)
      fire.add(tip.x, tip.y, tip.z, 0.112, blue, power * 0.94)
      for (let j = 1; j <= 5; j++) {
        const f = j / 5
        tip
          .set(
            sign * 0.552 + 0.012 * f * Math.sin(time * 88 + sign * j),
            0.205 + f * f * 0.022 * flicker,
            2.206 + f * length,
          )
          .applyMatrix4(suspension.matrixWorld)
        fire.add(tip.x, tip.y, tip.z, 0.136 - f * 0.074, j < 3 ? hot : amber, power * (0.66 - f * 0.35))
      }
    }
    heat %= 1
  }

  function looseSurface(kind: number) {
    return kind === 0 || kind === 9 || kind === 8
  }

  function contact(px: number, pz: number, cs: number, sn: number, rolling: boolean) {
    for (let side = 0; side < 2; side++) {
      const wheel = contacts[side],
        offset = (side * 2 - 1) * axle.halfTrack
      wheel.x = px + offset * cs + axle.z * sn
      wheel.z = pz - offset * sn + axle.z * cs
      wheel.y = tyreSurface(streets, wheel.x, wheel.z, wheel)
    }
    // A dry rolling tyre on hard ground emits nothing. Skip both front
    // samples when there is no active track to finish.
    if (rolling && !looseSurface(contacts[0].kind) && !looseSurface(contacts[1].kind)) return
    // Residual of the four-wheel support plane at the left rear. Allow
    // modest suspension travel but don't lay rubber from an unloaded wheel.
    const front = axles[0]
    const fx = px + front.z * sn,
      fz = pz + front.z * cs
    const dx = front.halfTrack * cs,
      dz = -front.halfTrack * sn
    const fl = tyreSurface(streets, fx - dx, fz - dz),
      fr = tyreSurface(streets, fx + dx, fz + dz)
    return (fl - fr + contacts[1].y - contacts[0].y) * 0.25
  }

  function tyre(
    car: Vehicle,
    side: number,
    gap: number,
    cs: number,
    sn: number,
    speed: number,
    scrub: number,
    dt: number,
  ) {
    const sign = side * 2 - 1
    const { x: wx, y, z: wz, kind } = contacts[side]
    const beach = kind === 9
    const loose = looseSurface(kind)
    if (gap > 0.052 || kind === 2 || kind === 7 || (beach && wz >= streets.shore(wx) - 1.5)) {
      tracks.wheels[side].linked = false
      return
    }
    const load = clamp(1 + sign * car.rate * car.speed * 0.011, 0.7, 1.23)
    const force = clamp(scrub * load)
    if (loose) tracks.wheels[side].linked = false
    else tracks.point(side, time, wx, y, wz, cs, sn, force * (kind === 1 || kind === 6 ? 0.86 : 0.59))
    const intensity = loose
      ? clamp(ease((speed - 1.5) / 11) * 0.66 + force * 0.46) * (kind === 8 ? 0.48 : 1)
      : force
    if (intensity < 0.04) return
    const rate = Math.min(44, 12 + speed * 1.15) * Math.sqrt(intensity)
    mist[side] += rate * dt
    if (loose && !beach) grit[side] += dt * 43 * intensity
    const dir = Math.sign(car.speed)
    while (mist[side] >= 1) {
      mist[side]--
      const out = sign * (0.48 + rand() * 1.2) + car.rate * axle.z * 0.32
      const back = dir * (loose ? 2.2 : 0.78)
      spray.emit(
        rand,
        wx + sn * dir * 0.12,
        y + 0.106,
        wz + cs * dir * 0.12,
        car.vx * 0.21 + cs * out + sn * back,
        car.vz * 0.21 - sn * out + cs * back,
        intensity,
        loose,
        beach,
      )
    }
    while (grit[side] >= 1) {
      grit[side]--
      const out = sign * (0.45 + rand() * 2.5),
        back = dir * (0.8 + rand() * 3.8)
      spray.grit(rand, wx, y, wz, cs * out + sn * back, -sn * out + cs * back, intensity)
    }
  }

  function wetTyre(
    side: number,
    gap: number,
    cs: number,
    sn: number,
    dir: number,
    intensity: number,
    speed: number,
    braking: boolean,
    dt: number,
    elapsed: number,
  ) {
    const { x, y, z, kind } = contacts[side]
    if (gap > 0.052 || (kind !== 1 && kind !== 6)) return
    // Keep the spacing tight enough for a connected wake at motorway speeds.
    // Within a long frame distribute the spray along the contact path.
    const rate = Math.min(180, Math.max(72, speed * 5)) * Math.sqrt(intensity)
    mist[side] += dt * rate
    while (mist[side] >= 1) {
      mist[side]--
      const lag = mist[side] / rate
      const backstep = dir * (0.14 + speed * lag)
      const out = (side * 2 - 1) * (0.45 + rand() * (0.8 + intensity))
      const back = dir * (0.8 + rand() * 1.6)
      spray.water(
        rand,
        x + sn * backstep,
        y + 0.075,
        z + cs * backstep,
        cs * out + sn * back,
        -sn * out + cs * back,
        intensity,
        elapsed - lag,
        braking,
      )
    }
  }

  function update(
    car: Vehicle,
    dt: number,
    evening: boolean,
    relocation: number,
    walking: boolean,
    wet = false,
    night = false,
  ) {
    const relocated = previous !== relocation || root.visible !== !walking
    if (relocated || (dt > 0 && wet !== raining)) {
      raining = wet
      tracks.reset()
      spray.reset()
      mist.fill(0)
      grit.fill(0)
    }
    if (relocated) {
      previous = relocation
      root.visible = !walking
      fire.mesh.visible = false
      rand = random(1992)
      time = flash = heat = 0
      x = car.x
      z = car.z
      yaw = car.yaw
      pitch = car.accel * 0.0012
      roll = -car.speed * car.rate * 0.0015
      boost = car.boosting
      throttle = car.throttle
      gear = car.gear
    }
    if (walking || !(dt > 0)) return
    dt = Math.min(dt, 0.25)
    time += dt
    const speed = Math.hypot(car.speed, car.side)
    const slide = ease((car.slip - 0.12) / 0.77)
    const braking = car.braking ? ease((-car.accel - 5.7) / 7.8) * 0.82 : 0
    const launch = car.gear === 1 ? ease((car.accel - 4.4) / 4.2) * car.throttle * ease((12 - speed) / 8) * 0.57 : 0
    const scrub = Math.max(slide, braking, launch) * ease((speed - 0.75) / 3.3)
    const water = wet ? ease((speed - 3) / 6) * clamp(0.24 + 0.54 * ease((speed - 5) / 26) + scrub * 0.4) : 0
    const distance = Math.hypot(x - car.x, z - car.z),
      rotation = turn(car.yaw - yaw)
    const rolling = !wet && !scrub && !tracks.wheels[0].linked && !tracks.wheels[1].linked
    if (car.impact || distance > speed * dt * 1.6 + 0.75 || Math.abs(rotation) > 0.75) {
      for (const w of tracks.wheels) w.linked = false
    } else if (wet ? water > 0 : !rolling || (car.edge > -2 && speed > 1.5)) {
      // Bound both the length of a chord and the time between emissions.
      const n = Math.min(48, Math.ceil(Math.max((distance + 1.55 * Math.abs(rotation)) / 0.36, dt * 45)))
      for (let i = 1; i <= n; i++) {
        const t = i / n,
          a = yaw + rotation * t,
          cs = Math.cos(a),
          sn = Math.sin(a)
        const px = mix(x, car.x, t),
          pz = mix(z, car.z, t)
        const gap = contact(px, pz, cs, sn, rolling)
        if (gap === undefined) continue
        if (wet) {
          const dir = Math.sign(car.speed)
          wetTyre(0, gap, cs, sn, dir, water, speed, car.braking, dt / n, dt * t)
          wetTyre(1, -gap, cs, sn, dir, water, speed, car.braking, dt / n, dt * t)
        } else {
          tyre(car, 0, gap, cs, sn, speed, scrub, dt / n)
          tyre(car, 1, -gap, cs, sn, speed, scrub, dt / n)
        }
      }
    }
    x = car.x
    z = car.z
    yaw = car.yaw
    tracks.flush(time)
    exhaust(car, dt, evening)
    fire.flush()
    spray.update(dt, evening, night)
  }
  return { root, update }
}
