import * as THREE from 'three'
import { clamp, distance, ease, mix } from '../math.ts'
import { createGolfer } from './golfer.ts'
import type { Round } from './round.ts'

function flagIcon() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.lineWidth = 6
  ctx.strokeStyle = '#fff4e8'
  ctx.fillStyle = '#ee5129'
  ctx.beginPath()
  ctx.moveTo(64, 120)
  ctx.lineTo(24, 73)
  ctx.arc(64, 52, 45, 2.65, 6.76)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff9ed'
  ctx.fillRect(48, 26, 7, 53)
  ctx.beginPath()
  ctx.moveTo(54, 26)
  ctx.lineTo(93, 40)
  ctx.lineTo(54, 54)
  ctx.fill()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const icon = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, toneMapped: false, depthTest: false, depthWrite: false, fog: false }),
  )
  icon.renderOrder = 86
  return icon
}

// The camera follows the shot in real metres. Keep a small minimum apparent
// diameter so a ball in flight can still be tracked against bright clouds.
export class GreenView {
  readonly root = new THREE.Group()
  private golfer = createGolfer()
  private ball = new THREE.Mesh(
    new THREE.SphereGeometry(1, 22, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfffdf1,
      roughness: 0.42,
      emissive: 0x403c28,
    }),
  )
  private shade = new THREE.Mesh(
    new THREE.CircleGeometry(0.032, 19),
    new THREE.MeshBasicMaterial({
      color: 0x10150a,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -1,
    }),
  )
  private mark = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1, 44),
    new THREE.MeshBasicMaterial({
      color: 0xfff9bd,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
    }),
  )
  private line = new THREE.BufferAttribute(new Float32Array(3 * 1024), 3)
  private trace = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.84,
      depthTest: false,
      depthWrite: false,
    }),
  )
  private beacon = flagIcon()
  private cameraPoint = new THREE.Vector3()
  private target = new THREE.Vector3()
  private pin = new THREE.Vector3()
  private smoothed = new THREE.Vector3()
  private last = ''
  constructor() {
    this.root.name = 'Campo Sur'
    this.shade.rotation.x = this.mark.rotation.x = -Math.PI * 0.5
    this.ball.castShadow = true
    this.ball.receiveShadow = true
    this.mark.renderOrder = 83
    this.trace.frustumCulled = false
    this.trace.renderOrder = 82
    this.trace.geometry.setAttribute('position', this.line.setUsage(THREE.DynamicDrawUsage))
    this.root.add(this.golfer.root, this.ball, this.shade, this.mark, this.trace, this.beacon)
  }

  private traceBall(r: Round) {
    this.trace.visible = r.moving || r.ready
    this.mark.visible = r.ready
    if (!this.trace.visible) return
    const start = r.origin
    const dx = -Math.sin(r.yaw),
      dz = -Math.cos(r.yaw)
    let count = 0
    if (r.ready) {
      // The thin sight line indicates direction. It does not predict wind or roll.
      const reach = r.length
      const rise = r.putter ? 0.015 : Math.min(1.2, 0.018 * reach)
      for (let i = 0; i <= 40; i++) {
        const t = i / 40,
          x = start.x + dx * reach * t,
          z = start.z + dz * reach * t
        const y = r.sample(x, z).y + 0.034 + rise * 4 * t * (1 - t)
        this.line.setXYZ(count++, x, y, z)
        if (i === 40) this.mark.position.set(x, y, z)
      }
      this.mark.scale.setScalar(clamp(reach * 0.016, 0.074, 3))
      this.trace.material.color.setHex(0xb8ffe5)
      this.trace.material.opacity = r.viewFromAbove ? 0.82 : 0.59
    } else {
      const stride = Math.max(1, Math.ceil(r.frame / 1020))
      for (let i = Math.max(0, r.frame - 185); i <= r.frame; i += stride) {
        const p = r.frames[i]
        this.line.setXYZ(count++, p.x, p.y, p.z)
      }
      this.trace.material.color.setHex(0xfff8e7)
      this.trace.material.opacity = 0.77 * (r.phase === 'settle' ? 1 - ease(r.elapsed * 2) : 1)
    }
    this.trace.geometry.setDrawRange(0, count)
    this.line.needsUpdate = true
  }

  update(r: Round, camera: THREE.PerspectiveCamera, dt: number) {
    const b = r.ball,
      a = r.origin,
      pin = r.hole.pin
    const yaw = r.yaw,
      fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      right = -fz
    const lie = r.lie,
      ground = r.sample(b.x, b.z).y
    const golfer = this.golfer.root
    golfer.position.set(a.x, lie.y, a.z)
    golfer.rotation.y = yaw
    golfer.visible = !r.viewFromAbove && distance(a, b) < 42
    this.golfer.update(r.swing, r.ready ? (r.phase === 'address' ? r.mark : r.power) : r.power, r.putter, r.clock)
    this.ball.position.set(b.x, b.y, b.z)
    this.ball.visible = b.y >= ground - 0.004
    this.shade.position.set(b.x, ground + 0.004, b.z)
    this.shade.material.opacity = 0.53 / (1 + Math.max(0, b.y - ground - 0.02) * 0.76)
    this.shade.scale.setScalar(1 + clamp((b.y - ground) * 0.45, 0, 1.25))
    this.traceBall(r)

    const where = this.cameraPoint,
      look = this.target
    const portrait = Math.max(1, 1.1 / camera.aspect)
    const targetHeight = r.sample(pin.x, pin.z).y
    const base = r.putter ? 1.28 : 1.48
    const back = (r.putter ? 3.5 : 4.55) * Math.pow(portrait, 0.56)
    const side = r.putter ? -0.12 : -0.21
    where.set(a.x - fx * back - right * side, lie.y + base, a.z - fz * back - fx * side)
    const slope = clamp((targetHeight - lie.y) / r.length, -0.07, 0.07)
    const frameRight = camera.aspect < 1 ? 0.24 : 0.42
    look.set(
      a.x + fx * 4 - right * frameRight,
      lie.y + (r.putter ? 0.45 : 0.98) + slope * 4,
      a.z + fz * 4 - fx * frameRight,
    )
    this.beacon.visible = r.ready && r.length > 19
    if (this.beacon.visible) {
      const scale = r.length * (r.viewFromAbove ? 0.043 : 0.033)
      this.beacon.position.set(pin.x, targetHeight + 2.8 + scale * 0.78, pin.z)
      this.beacon.scale.setScalar(scale)
    }
    let fov = 44
    if (r.viewFromAbove) {
      const height = Math.max(4, r.length * 0.94)
      where.set(a.x + fx * r.length * 0.27, lie.y + height, a.z + fz * r.length * 0.27)
      look.set(a.x + fx * r.length * 0.5, (targetHeight + lie.y) * 0.5, a.z + fz * r.length * 0.5)
      fov = 61
      golfer.visible = false
    } else if (r.moving || r.phase === 'score' || r.phase === 'complete') {
      const t = r.phase === 'flight' ? ease((r.elapsed - 0.17) / (r.putter ? 0.48 : 0.72)) : 1
      const over = Math.max(0, b.y - ground)
      const camBack = (r.putter ? 3.3 : 6) + Math.min(10, over * 0.4)
      const height = (r.putter ? 2.06 : 3.32) + over * 0.39
      const off = r.putter ? 0.7 : 2
      const x = b.x - fx * camBack + right * off,
        z = b.z - fz * camBack + fx * off
      const y = Math.max(r.sample(x, z).y + 1.4, b.y + height)
      where.lerp(this.pin.set(x, y, z), t)
      const ahead = r.putter ? 0.47 : Math.min(3.5, r.remain * 0.3)
      look.lerp(this.pin.set(b.x + fx * ahead, b.y + 0.16, b.z + fz * ahead), t)
      fov = mix(fov, 51, t)
      if (r.putter && distance(a, b) < 1.95 && t > 0.85) golfer.visible = false
    }
    // Smooth the follow without delaying the next tee or an aim correction.
    const state = r.index + '/' + r.strokes + '/' + r.viewFromAbove
    if (this.last === state && r.phase === 'flight') this.smoothed.lerp(where, 1 - Math.exp(-dt * 16))
    else this.smoothed.copy(where)
    this.last = state
    camera.position.copy(this.smoothed)
    camera.lookAt(look)
    camera.fov = fov
    camera.updateProjectionMatrix()
    const scale = distance(camera.position, b)
    this.ball.scale.setScalar(Math.max(0.02135, (r.moving ? 0.0058 : 0.0045) * scale))
  }
}
