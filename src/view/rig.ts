import * as THREE from 'three'
import { contactHeight } from '../azahar/floor.ts'
import { groundShadow } from './shadow.ts'
import { portalChase, portalFollow } from '../azahar/headroom.ts'
import { clamp, damp, distance, mix, turn } from '../math.ts'
import type { Session } from '../game/session.ts'
import { contact, Suspension } from '../car/suspension.ts'
import { createCockpit } from '../cockpit/index.ts'
import { createCar } from '../car/index.ts'
import { createWalker } from '../walker/index.ts'
import { createPilot } from '../pilot/index.ts'
import { paints } from '../game/events.ts'

function shadowMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'blur(10px)'
  ctx.fillStyle = '#fff'
  ctx.fillRect(20, 26, 88, 204)
  ctx.filter = 'blur(3px)'
  for (const x of [22, 96]) for (const y of [60, 186]) ctx.fillRect(x, y, 10, 13)
  const map = new THREE.CanvasTexture(canvas)
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.32, 5.84),
    new THREE.MeshBasicMaterial({
      color: 0x12131c,
      map,
      opacity: 0.77,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.026
  mesh.renderOrder = -1
  return mesh
}

type Orbit = { angle: number; elevation: number; radius: number; fov: number }
export class Rig {
  readonly car = createCar()
  readonly pilot = createPilot()
  readonly cockpit = createCockpit()
  readonly root = new THREE.Group()
  readonly camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  readonly orbit: Orbit = { angle: 0, elevation: 0.28, radius: 6.3, fov: 49 }
  private session: Session
  private ghost?: ReturnType<typeof createCar>
  private opponent?: { car: ReturnType<typeof createCar>; pilot: ReturnType<typeof createPilot> }
  private fade = { value: 0 }
  private yaw = 0
  private lastRelocation = -1
  private look = 0
  private up = 0
  private hold = 0
  private shock = 0
  private sway = 0
  private pitch = 0
  private roll = 0
  private suspension = new Suspension()
  private shadow = groundShadow()
  private eye = 0
  private zoom = 0
  private previous = ''
  private replayLift = 0
  private replayAngle = ''
  private follow = new THREE.Vector3()
  private target = new THREE.Vector3()
  private backward = false
  private systemTime = 0
  constructor(game: Session) {
    this.session = game
    this.walker = createWalker(game)
    this.walker.root.visible = false
    this.root.name = 'Road contact'
    this.car.root.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.material.transparent) {
        o.castShadow = true
        if (o.renderOrder === 0) o.renderOrder = -5
      }
    })
    this.car.root.add(this.pilot.root)
    this.root.add(this.car.root, this.shadow.mesh)
    this.camera.rotation.order = 'YXZ'
    this.camera.add(this.cockpit.root)
    this.cockpit.root.visible = false
  }

  enterPhoto() {
    const g = this.session
    this.orbit.angle = g.walking ? g.walker.yaw : g.car.yaw - 0.94
    this.orbit.elevation = g.walking ? g.walker.pitch : 0.21
    this.orbit.radius = g.walking ? 3.75 : 7
    this.orbit.fov = 48
    // Prefer the other rear quarter to a view straight down beside a wall.
    if (!g.walking && this.photoElevation(g.car.yaw + 0.94) < this.photoElevation(this.orbit.angle))
      this.orbit.angle = g.car.yaw + 0.94
  }

  private photoElevation(
    angle: number,
    targetY = this.session.streets.surface(this.session.car.x, this.session.car.z) + 0.7,
    elevation = this.orbit.elevation,
    radius = this.orbit.radius,
  ) {
    const { streets, replay } = this.session
    const car = replay?.car ?? this.session.car
    const s = Math.sin(angle),
      c = Math.cos(angle)
    const clearance = 0.3,
      reach = radius * Math.cos(Math.max(elevation, 0)) + clearance
    const { lots } = streets
    // Check every wall crossed by the orbit ray. A taller house behind a
    // bungalow can still hide the car when the nearer roof is in the clear.
    let result = elevation
    const endX = car.x + s * reach,
      endZ = car.z + c * reach
    for (
      let x = Math.floor(Math.min(car.x, endX) / lots.step) * lots.step;
      x <= Math.max(car.x, endX);
      x += lots.step
    ) {
      for (
        let z = Math.floor(Math.min(car.z, endZ) / lots.step) * lots.step;
        z <= Math.max(car.z, endZ);
        z += lots.step
      ) {
        for (const { p, roof } of lots.at(x, z)) {
          for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
            const ax = p[j] - car.x,
              az = p[j + 1] - car.z
            const bx = p[i] - car.x,
              bz = p[i + 1] - car.z
            const a = ax * c - az * s,
              b = bx * c - bz * s
            if (a < 0 === b < 0) continue
            const t = a / (a - b)
            const d = mix(ax, bx, t) * s + mix(az, bz, t) * c
            if (d <= 0 || d >= reach) continue
            const wall = Math.max(0, d - clearance)
            // Use the smaller rise that puts the lens in front of the wall
            // or clears its roof. Preserve zoom distance in both cases.
            result = Math.max(
              result,
              Math.min(Math.acos(wall / radius), Math.atan2(roof + clearance - targetY, wall)),
            )
          }
        }
      }
    }
    return result
  }

  // Start behind the wing, look down the road from the driver's seat, then
  // pull ahead of the nose. Keep the car framed when clearing a low wall or
  // another car. The lens can rise quickly but settles back over several frames.
  private trackFinish(height: number, dt: number, cut: boolean) {
    const g = this.session,
      c = this.camera
    const r = g.replay!
    const { car, rival, mount } = r
    const { radius, elevation: base } = mount
    const angle = car.yaw + mount.angle
    const sn = Math.sin(angle),
      cs = Math.cos(angle)
    const y = height + 0.76
    let lift = this.photoElevation(angle, y, base, radius)
    for (let d = 1.85; d < radius + 0.35; d += 0.32) {
      const x = car.x + sn * d,
        z = car.z + cs * d
      if (g.physics.test(x, z, 0.23, false)) lift = Math.max(lift, Math.atan2(2.35, d))
      if (rival && Math.hypot(x - rival.x, z - rival.z) < 2.2) lift = Math.max(lift, Math.atan2(1.18, d))
    }
    this.replayLift = cut || r.paused ? lift : Math.max(lift, damp(this.replayLift, lift, 4, dt))
    const reach = radius * Math.cos(this.replayLift)
    c.position.set(car.x + sn * reach, y + radius * Math.sin(this.replayLift), car.z + cs * reach)
    c.position.y = Math.max(c.position.y, g.streets.surface(c.position.x, c.position.z) + 0.38)
    // Leave room below the tyres for touch controls on a short screen.
    this.target.set(car.x, y + 0.18 - 0.49 * clamp((c.aspect - 1.5) / 0.65), car.z)
    c.lookAt(this.target)
    this.fov((360 / Math.PI) * Math.atan(0.37 * Math.max(1, 1.14 / c.aspect)))
  }

  drag(dx: number, dy: number) {
    const g = this.session
    if (g.replay) return g.replay.orbit(dx, dy)
    if (g.screen === 'photo' || g.screen === 'garage') {
      this.orbit.angle += dx * (g.walking ? -0.004 : 0.006)
      this.orbit.elevation = clamp(
        this.orbit.elevation + dy * (g.walking ? -0.004 : 0.0045),
        g.walking ? -1.35 : -0.06,
        1.48,
      )
    } else if (g.walking) {
      g.walker.yaw = turn(g.walker.yaw - dx * 0.0045)
      g.walker.pitch = clamp(g.walker.pitch - dy * 0.0045, -1.23, 1.28)
    } else {
      this.hold = 1.2
      this.look = turn(this.look + dx * 0.006)
      this.up = clamp(this.up + dy * 0.005, -0.19, 1.15)
    }
  }

  scroll(direction: number) {
    if (this.session.replay) return this.session.replay.orbit(0, 0, direction)
    const o = this.orbit
    if (this.session.walking) o.fov = clamp(o.fov * Math.exp(direction * 0.0012), 15, 82)
    else o.radius = clamp(o.radius * Math.exp(direction * 0.0012), 3.2, 58)
  }
  bump(power: number) {
    this.shock = Math.max(this.shock, Math.min(power * 0.018, 0.33))
  }
  private fov(value: number) {
    const c = this.camera
    if (Math.abs(value - c.fov) > 0.002) {
      c.fov = value
      c.updateProjectionMatrix()
    }
  }

  readonly walker: ReturnType<typeof createWalker>
  private footYaw = 0
  private footX = 0
  private footZ = 0
  private clearance = 0
  private footRadius = 0
  private stepsVisible = false

  private walkingCamera(dt: number, motion: number, first: boolean, lookBack: boolean, photo: boolean) {
    const g = this.session,
      w = g.walker,
      c = this.camera
    const floor = g.deck ?? contactHeight(g.streets, w.x, w.z)
    this.eye = first || photo ? floor : damp(this.eye, floor, 18, dt)
    const angle = photo ? this.orbit.angle : w.yaw + (lookBack ? Math.PI : 0)
    const pitch = photo ? this.orbit.elevation : w.pitch
    const follow = g.options.followOnFoot && !g.golf
    const s = Math.sin(angle),
      co = Math.cos(angle)
    // Let the lens rise over the roof while crossing behind the parked car.
    const dx = g.car.x - w.x,
      dz = g.car.z - w.z
    const along = dx * s + dz * co
    const side = Math.abs(dx * co - dz * s)
    const roof = clamp(along * 1.4) * clamp(6.1 - along) * clamp(2.45 - side)
    // A paused photograph redraws on demand. Settle the pose in a single
    // frame so refocusing or hiding the HUD cannot shift the composition.
    this.clearance = first || photo ? roof : damp(this.clearance, roof, 9, dt)
    const tilt = clamp(0.21 - pitch * 0.72 + 0.295 * this.clearance, -0.126, 1.12)
    const range = (photo ? this.orbit.radius : 3.48 + 0.18 * clamp(Math.abs(w.speed) / 5.6)) * Math.cos(tilt)
    let permitted = follow ? range : 0
    if (follow) {
      // Keep the camera in front of walls and out of dense hedges. Ignore
      // the low railings on the elevated pedestrian bridge.
      for (let r = 0.22; r <= range + 0.12; r += 0.16) {
        const x = w.x + s * r,
          z = w.z + co * r
        if (g.streets.inBuilding(x, z) || (g.deck === undefined && g.physics.test(x, z, 0.16, false))) {
          permitted = Math.max(0, r - 0.25)
          break
        }
      }
    }
    const portal = follow && portalFollow(g.garden, w, s, co, permitted)
    if (portal) permitted = portal.radius
    // Retract immediately, ease back out. Separate thresholds keep very
    // narrow passages from switching to first person every other frame.
    if (photo || first || !follow) this.footRadius = permitted
    else this.footRadius = Math.min(permitted, damp(this.footRadius, permitted, 8.2, dt))
    const visible = follow && this.footRadius > (this.stepsVisible ? 1.05 : 1.38)
    // Advance the same gait in either camera. Tracks stay in world space
    // while the hidden body skips skinning and foot IK.
    if (!g.golf) {
      const { root, update } = this.walker
      root.visible = visible
      const turnRate = first || motion <= 0 ? 0 : turn(w.yaw - this.footYaw) / motion
      root.position.set(w.x, floor, w.z)
      root.rotation.y = w.yaw
      const moved = Math.hypot(w.x - this.footX, w.z - this.footZ)
      const stride =
        first || motion <= 0 ? w.speed : Math.sign(w.speed) * Math.min(Math.abs(w.speed), moved / motion)
      update(motion, stride, turnRate, (x, z) => g.deck ?? contactHeight(g.streets, x, z))
    }
    if (visible) {
      const r = this.footRadius
      const centre = this.eye + 1.15 + 0.16 * (1 - clamp(r / 3.48))
      c.position.set(w.x + s * r, centre + Math.tan(tilt) * r, w.z + co * r)
      c.position.y = Math.max(c.position.y, g.streets.surface(c.position.x, c.position.z) + 0.34)
      if (portal && c.position.y > portal.ceiling) c.position.y = mix(c.position.y, portal.ceiling, portal.weight)
      c.lookAt(w.x, centre, w.z)
      this.fov(photo ? this.orbit.fov : 60)
    } else {
      const bob = photo ? 0 : 0.017 * clamp(Math.abs(w.speed) / 1.5)
      c.position.set(w.x, this.eye + 1.64 + Math.sin(w.steps * 2) * bob, w.z)
      c.rotation.set(pitch, angle, Math.sin(w.steps) * bob * 0.32, 'YXZ')
      this.fov(photo ? this.orbit.fov : 68)
    }
    this.stepsVisible = visible
    this.footYaw = w.yaw
    this.footX = w.x
    this.footZ = w.z
  }

  get wheelTravel() {
    return this.suspension.travel
  }

  wetFinish(enabled: boolean) {
    this.car.weather(enabled)
    this.opponent?.car.weather(enabled)
  }

  get opponentCar() {
    return this.opponent?.car
  }

  get opponentBody() {
    return this.opponent?.car.root
  }

  private drawOpponent(motion: number) {
    const g = this.session,
      rival = g.replay?.rival ?? g.trial?.duel?.rival
    if (!rival || g.screen === 'garage' || distance(rival, g.replay?.car ?? g.car) > 200) {
      if (this.opponent) this.opponent.car.root.visible = false
      return
    }
    if (!this.opponent) {
      const car = createCar(0x298aca, true),
        pilot = createPilot()
      car.root.name = 'Riviera · Rival'
      car.root.add(pilot.root)
      car.root.traverse((o) => {
        if (o instanceof THREE.Mesh && !o.material.transparent) o.castShadow = true
      })
      car.root.add(shadowMap())
      this.root.parent!.add(car.root)
      this.opponent = { car, pilot }
    }
    const { car, pilot } = this.opponent
    const { height, pitch, roll } = contact(g.streets, rival)
    car.root.visible = true
    car.root.position.set(rival.x, height + 0.012, rival.z)
    car.root.rotation.set(pitch, rival.yaw, roll, 'YXZ')
    car.setPaint([2, 7, 9].includes(g.options.paint) ? 0xff8a08 : 0x1875cb, true)
    car.update(
      motion,
      rival.speed,
      rival.steer,
      rival.braking,
      g.options.lighting !== 'day' || g.options.rain,
      rival.gear === -1,
      0,
      undefined,
      g.replay?.rivalWheelDistance,
    )
    pilot.root.visible = distance(rival, g.replay?.car ?? g.car) < 60
    if (pilot.root.visible) pilot.update(motion, rival.speed, rival.steer)
  }

  private drawGhost(motion: number) {
    const g = this.session,
      point = g.replay ? undefined : g.trial?.ghost()
    const range = point ? distance(point, g.car) : Infinity
    const behind =
      point && (point.x - g.car.x) * Math.sin(g.car.yaw) + (point.z - g.car.z) * Math.cos(g.car.yaw) > 0
    if (!point || range < 2.5 || range > 165 || g.screen === 'garage' || g.screen === 'photo') {
      if (this.ghost) this.ghost.root.visible = false
      return
    }
    if (!this.ghost) {
      const rival = (this.ghost = createCar(0x2378ff))
      rival.root.name = 'Time trial ghost'
      rival.root.add(shadowMap())
      // A single pixel mask over the complete car keeps windows, brake lights
      // and interior in depth order. Fade through the player on overtakes.
      rival.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const material = o.material as THREE.Material
          material.onBeforeCompile = (shader) => {
            shader.uniforms.phase = this.fade
            shader.fragmentShader =
              'uniform float phase;\n' +
              shader.fragmentShader.replace(
                '#include <clipping_planes_fragment>',
                `#include <clipping_planes_fragment>
              float hash = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
              if (hash > phase) discard;`,
              )
          }
          material.customProgramCacheKey = () => 'rival'
        }
      })
      this.root.parent!.add(rival.root)
    }
    const { height, pitch, roll } = contact(g.streets, point)
    const { root } = this.ghost
    const gap = distance(point, { x: this.camera.position.x, z: this.camera.position.z })
    this.fade.value =
      clamp((range - 2.5) / 3) *
      clamp((165 - range) / 20) *
      (behind ? clamp((gap - 1.9) / 2.2) * clamp((range - 6) / 7) : 0.93)
    root.visible = this.fade.value > 0.01
    root.position.set(point.x, height + 0.012, point.z)
    root.rotation.set(pitch, point.yaw, roll, 'YXZ')
    this.ghost.update(
      motion,
      point.speed,
      point.steer,
      point.braking,
      g.options.lighting !== 'day' || g.options.rain,
    )
  }

  update(dt: number, motion: number, lookBack: boolean) {
    const g = this.session,
      c = this.camera
    const replay = g.replay
    if (replay) lookBack = false
    const v =
      g.screen === 'garage'
        ? {
            x: -1180,
            z: 1850,
            yaw: -0.07,
            accel: 0,
            rate: 0,
            steer: 0,
            braking: false,
            gear: 0,
            speed: 0,
            rpm: 900,
            boosting: false,
            offroad: false,
          }
        : (replay?.car ?? g.car)
    const road = contact(g.streets, v)
    const { height, pitch, roll } = road
    const s = g.screen,
      first = s !== this.previous || this.lastRelocation !== g.relocation
    this.systemTime += dt
    this.root.position.set(v.x, height + 0.012, v.z)
    this.root.rotation.set(pitch, v.yaw, roll, 'YXZ')
    this.pitch = damp(this.pitch, v.accel * 0.0012, 8, first ? 1 : motion)
    this.roll = damp(this.roll, -v.speed * v.rate * 0.0015, 9, first ? 1 : motion)
    this.shadow.follow(g.streets, v, road)
    // Keep the camera on the original road plane. Only the player's
    // visible model rides over the edge of the contact patch.
    const suspension = g.started && s !== 'garage' ? this.suspension : undefined
    suspension?.update(g.streets, v, road, this.pitch, this.roll, motion, first)
    this.car.root.position.y = suspension?.lift ?? 0
    this.car.root.rotation.x = this.pitch + (suspension ? suspension.pitch - pitch : 0)
    this.car.root.rotation.z = this.roll + (suspension ? suspension.roll - roll : 0)
    this.car.setPaint(paints[g.options.paint].color, g.livery)
    this.car.update(
      motion,
      v.speed,
      v.steer,
      v.braking,
      g.options.lighting !== 'day' || g.options.rain || !g.started,
      v.gear === -1,
      s === 'garage' ? 0 : g.signal,
      suspension?.travel,
      replay?.wheelDistance,
    )
    this.pilot.root.visible = g.started && !g.walking && s !== 'garage'
    if (this.pilot.root.visible) this.pilot.update(motion, v.speed, v.steer)
    this.drawOpponent(motion)
    this.drawGhost(motion)
    const angleCut = (replay?.view ?? '') !== this.replayAngle
    this.replayAngle = replay?.view ?? ''
    if (first || angleCut) {
      this.yaw = v.yaw
      this.eye = height
      this.look = this.up = this.hold = this.shock = this.zoom = 0
      if (s === 'garage') {
        this.orbit.angle = v.yaw + 2.44
        this.orbit.elevation = 0.16
      }
      this.previous = s
      this.lastRelocation = g.relocation
    }
    this.root.visible = true
    this.walker.root.visible = this.walker.tracks.visible = false
    if (!g.walking) this.stepsVisible = false
    this.cockpit.root.visible = false
    const photo = s === 'photo',
      garage = s === 'garage'
    const menu = s === 'start' || (!g.started && !garage && !photo)
    const t = this.systemTime
    const aspect = c.aspect
    if (menu || garage || (photo && !g.walking)) {
      const az = photo || garage ? this.orbit.angle : v.yaw + 2.32 + Math.sin(t * 0.071) * 0.16
      const elevation = photo
        ? this.photoElevation(az, height + 0.7)
        : garage
          ? this.orbit.elevation
          : 0.097 + Math.cos(t * 0.112) * 0.023
      const radius = photo
        ? this.orbit.radius
        : (garage ? 7.29 : 7.35) * Math.max(1, (aspect < 1 ? 1.09 : 1.29) / aspect)
      const offset = photo ? 0 : aspect < 1.18 ? 0 : -1.67 * Math.min(1.31, aspect / 1.78)
      this.target.set(
        v.x + Math.cos(az) * offset,
        height + (photo || garage ? 0.7 : 0.87) + (aspect < 1.18 && !photo ? (garage ? 0.65 : 0.45) : 0),
        v.z - Math.sin(az) * offset,
      )
      const r = radius * Math.cos(elevation)
      c.position.set(
        v.x + Math.sin(az) * r + Math.cos(az) * offset,
        height + 0.76 + radius * Math.sin(elevation),
        v.z + Math.cos(az) * r - Math.sin(az) * offset,
      )
      c.position.y = Math.max(c.position.y, g.streets.surface(c.position.x, c.position.z) + 0.22)
      // Keep at least 5.7 m across the car at the initial 7 m orbit. Widen
      // the vertical field on tall displays without moving the lens back.
      let fov = photo ? this.orbit.fov : garage ? 40 : 42
      if (photo && aspect < 0.92)
        fov = (360 / Math.PI) * Math.atan((Math.tan((fov * Math.PI) / 360) * 0.92) / aspect)
      this.fov(fov)
      c.lookAt(this.target)
    } else if (replay && (replay.view === 'quarter' || replay.view === 'front' || replay.view === 'orbit')) {
      this.trackFinish(height, motion, first || angleCut)
    } else if (g.skim) {
      // The throw camera follows the stone. Keep the regular walker hidden.
      this.stepsVisible = false
    } else if (g.walking) {
      this.walkingCamera(dt, motion, first, lookBack, photo)
    } else {
      this.shock *= Math.exp(-9.6 * dt)
      this.hold -= dt
      if (this.hold < 0) {
        this.look = damp(this.look, 0, 7, dt)
        this.up = damp(this.up, 0, 7, dt)
      }
      this.yaw = turn(this.yaw + turn(v.yaw - this.yaw) * (1 - Math.exp(-dt * 9.5)))
      if (this.backward !== lookBack) {
        this.backward = lookBack
        this.yaw = v.yaw
      }
      const angle = this.yaw + (lookBack ? Math.PI : 0) + this.look
      const sn = Math.sin(angle),
        cs = Math.cos(angle)
      const fast = clamp(Math.abs(v.speed) / 43)
      this.zoom = damp(this.zoom, v.boosting ? 1 : 0, v.boosting ? 8 : 4.6, dt)
      this.sway = damp(this.sway, clamp((v.rate * v.speed) / 11, -1, 1), 6.2, dt)
      this.eye = damp(this.eye, height, 27, dt)
      if ((replay ? replay.view === 'cockpit' : g.options.camera === 2) && !lookBack) {
        const az = v.yaw + this.look
        c.position.set(
          v.x - 0.346 * Math.cos(v.yaw) + 0.195 * Math.sin(v.yaw),
          height + 1.109,
          v.z + 0.346 * Math.sin(v.yaw) + 0.195 * Math.cos(v.yaw),
        )
        c.rotation.set(pitch - 0.045 - this.up, az, roll + this.roll, 'YXZ')
        this.root.visible = false
        this.cockpit.root.visible = true
        this.cockpit.update(
          motion,
          v.speed,
          v.rpm,
          v.steer,
          v.gear,
          g.options.lighting !== 'day' || g.options.rain,
          paints[g.options.paint].color,
          c.aspect,
          g.livery,
          g.signal,
        )
        this.fov(64)
      } else {
        const far = !replay && g.options.camera === 1
        const portrait = clamp((1.05 - aspect) / 0.64)
        const portal = portalChase(g.garden, v, sn, cs)
        // Cross the threshold before the sliding leaf starts closing 4.95 m behind the car.
        const boom = mix((far ? 8.9 : 6.26) + fast * 0.66 + this.zoom * 0.36 + portrait * 2.66, 4.6, portal)
        const rise = mix(
          (far ? 4.48 : 2.82) + portrait * 0.65 + Math.sin(this.up) * boom * 0.91 - Math.sin(pitch) * boom * 0.57,
          1.78,
          portal,
        )
        const reach = boom * Math.cos(this.up * (1 - portal))
        this.follow.set(v.x + sn * reach, this.eye + rise, v.z + cs * reach)
        // Stay in the street if a wall intersects the chase boom.
        for (let u = 1.8; u <= boom; u += 0.42) {
          const px = v.x + sn * u,
            pz = v.z + cs * u
          if (g.streets.inBuilding(px, pz) || (u > 3.8 && g.physics.test(px, pz, 0.16, false))) {
            this.follow.x = v.x + sn * (u - 0.5)
            this.follow.z = v.z + cs * (u - 0.5)
            this.follow.y = Math.max(this.follow.y, height + (u < 3.3 ? 4.4 : 3.1))
            break
          }
        }
        this.follow.y = Math.max(this.follow.y, g.streets.surface(this.follow.x, this.follow.z) + 0.44)
        c.position.copy(this.follow)
        const vibration = (v.offroad ? 0.021 : 0.0025) * fast + this.shock
        c.position.x += Math.sin(t * 76) * vibration
        c.position.y += Math.cos(t * 93) * vibration
        const lead = mix(4.3 + fast * 1.7, 0.6, portal)
        this.target.set(
          v.x - sn * lead,
          this.eye + 0.93 - portrait * 0.55 + Math.sin(pitch) * lead * 0.69,
          v.z - cs * lead,
        )
        c.lookAt(this.target)
        c.rotateZ(-this.sway * 0.017 + this.shock * Math.sin(t * 48) * 0.14)
        // Preserve room for the rear corners in portrait as the boom draws in.
        const fov = mix(55, 62, fast) + this.zoom * 7 + (aspect < 1 ? 9 : 0)
        this.fov(portal ? mix(fov, Math.max(63, (360 / Math.PI) * Math.atan(0.44 / aspect)), portal) : fov)
      }
    }
  }
}
