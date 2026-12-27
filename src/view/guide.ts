import * as THREE from 'three'
import { clamp, distance, ease, heading, mix } from '../math.ts'
import type { Point, Pose } from '../math.ts'
import type { Session } from '../game/session.ts'
import { deliveryRadius } from '../game/courier.ts'
import { overChopo } from '../game/paths/chopo.ts'
import { canvasTexture } from '../world/batch.ts'

const mint = 0x62fae4,
  gold = 0xffdc47
const bright = new THREE.Color(gold),
  aqua = new THREE.Color(mint)
const white = new THREE.Color(0xfff9e9),
  dark = new THREE.Color(0x102833)

type MarkPose = Pose & { floor?: 'deck' | 'timber' }

function deckHeight(g: Session, p: Point) {
  return g.overpass.deck(p) ?? g.crossing.deck(p)
}

// One dynamic mesh for the direction chevrons and timing line. Sample the
// rendered surface on each corner, including both sides of a banked road.
class Markings {
  readonly mesh: THREE.Mesh
  private position = new THREE.BufferAttribute(new Float32Array(1024 * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private color = new THREE.BufferAttribute(new Float32Array(1024 * 4), 4).setUsage(THREE.DynamicDrawUsage)
  // Vertex order is stable while approaching a gate or holding at a drop.
  // Retain full-precision coordinates so a kerb crossing always resamples.
  private lastXZ = new Float64Array(this.position.count * 2).fill(NaN)
  private lastFloor: MarkPose['floor'][] = []
  private positionsChanged = false
  private n = 0
  private game: Session
  constructor(g: Session) {
    this.game = g
    const geometry = new THREE.BufferGeometry()
    const indices = []
    for (let i = 0; i < this.position.count; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    geometry.setIndex(indices)
    geometry.setAttribute('position', this.position)
    geometry.setAttribute('color', this.color)
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    })
    this.mesh = new THREE.Mesh(geometry, mat)
    this.mesh.renderOrder = 4
    this.mesh.frustumCulled = false
  }
  private corner(p: MarkPose, x: number, z: number, c: THREE.Color, a: number) {
    const px = p.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z,
      pz = p.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z
    const i = this.n * 2
    if (this.lastXZ[i] !== px || this.lastXZ[i + 1] !== pz || this.lastFloor[this.n] !== p.floor) {
      const deck = p.floor === 'deck' ? deckHeight(this.game, { x: px, z: pz }) : undefined
      // Chopo's planks sit 7.35 cm above the terrain sampled by the walker.
      const y = deck ?? this.game.streets.surface(px, pz) + (p.floor === 'timber' ? 0.074 : 0)
      this.position.setXYZ(this.n, px, y + 0.035, pz)
      this.lastXZ[i] = px
      this.lastXZ[i + 1] = pz
      this.lastFloor[this.n] = p.floor
      this.positionsChanged = true
    }
    this.color.setXYZW(this.n++, c.r, c.g, c.b, a)
  }
  arrow(p: MarkPose, scale: number, tint: THREE.Color, alpha: number) {
    if (alpha < 0.01 || this.n + 16 > this.position.count) return
    for (const k of [-1, 1]) {
      const w = scale * k * 0.67
      this.corner(p, 0, -scale * 0.96, dark, alpha * 0.72)
      this.corner(p, w * 1.12, scale * 0.32, dark, alpha * 0.72)
      this.corner(p, w * 1.12, scale * 0.94, dark, alpha * 0.6)
      this.corner(p, 0, -scale * 0.07, dark, alpha * 0.6)
      this.corner(p, 0, -scale * 0.79, tint, alpha)
      this.corner(p, w, scale * 0.38, tint, alpha)
      this.corner(p, w, scale * 0.76, tint, alpha)
      this.corner(p, 0, -scale * 0.23, tint, alpha)
    }
  }
  stripe(p: Pose, half: number, finish: boolean, alpha: number) {
    const n = Math.min(48, Math.ceil(half * 4))
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < n; i++) {
        const x = mix(-half, half, i / n),
          xx = mix(-half, half, (i + 1) / n)
        const c = finish ? ((i + j) % 2 ? white : dark) : j ? dark : bright
        const z = (j - 1) * (finish ? 0.48 : 0.32),
          zz = z + (finish ? 0.48 : j ? 0.095 : 0.32)
        this.corner(p, x, z, c, alpha)
        this.corner(p, xx, z, c, alpha)
        this.corner(p, xx, zz, c, alpha)
        this.corner(p, x, zz, c, alpha)
      }
  }
  delivery(p: Point, hold: number) {
    const center = { ...p, yaw: 0 }
    const steps = 96
    for (let i = 0; i < steps; i++) {
      const a = (Math.PI * 2 * i) / steps,
        b = (Math.PI * 2 * (i + 1)) / steps
      const arc = (theta: number, r: number) =>
        this.corner(
          center,
          Math.sin(theta) * r,
          Math.cos(theta) * r,
          i / steps < hold ? bright : aqua,
          i / steps < hold ? 0.97 : 0.7,
        )
      arc(a, deliveryRadius)
      arc(b, deliveryRadius)
      arc(b, deliveryRadius - 0.32)
      arc(a, deliveryRadius - 0.32)
    }
  }
  finish() {
    this.mesh.geometry.setDrawRange(0, this.n * 1.5)
    this.mesh.visible = this.n > 0
    if (this.n) {
      for (const attr of [this.position, this.color]) {
        if (attr === this.position && !this.positionsChanged) continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, this.n * attr.itemSize)
        attr.needsUpdate = true
      }
    }
    this.positionsChanged = false
    this.n = 0
  }
}

// Screen-printed feather banners. Their curved tops flex with the wind.
// Place them on the verge, outside the route, and fade as the car crosses.
function flags(end: boolean) {
  const { texture, ctx: c } = canvasTexture(192, 768)
  c.fillStyle = '#101e2a'
  c.fillRect(0, 0, 192, 768)
  c.fillStyle = end ? '#fffaf1' : '#ffdc47'
  c.beginPath()
  c.moveTo(11, 631)
  c.lineTo(11, 13)
  c.quadraticCurveTo(166, 26, 179, 150)
  c.lineTo(179, 564)
  c.closePath()
  c.fill()
  c.globalCompositeOperation = 'destination-in'
  c.beginPath()
  c.moveTo(0, 765)
  c.lineTo(0, 0)
  c.quadraticCurveTo(182, 12, 192, 145)
  c.lineTo(192, 577)
  c.lineTo(10, 647)
  c.lineTo(10, 765)
  c.fill()
  c.globalCompositeOperation = 'source-atop'
  c.fillStyle = '#112231'
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 6; x++) if ((x + y) % 2 === 0) c.fillRect(11 + x * 28, 37 + y * 28, 28, 28)
  for (let j = 0; j < 3; j++) {
    const y = 278 + j * 95
    c.beginPath()
    c.moveTo(27, y)
    c.lineTo(95, y - 51)
    c.lineTo(163, y)
    c.lineTo(163, y + 41)
    c.lineTo(95, y - 10)
    c.lineTo(27, y + 41)
    c.fill()
  }
  const wind = new THREE.Uniform(0)
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    alphaTest: 0.12,
    toneMapped: false,
    depthWrite: false,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.z += (.11*sin(position.y*3.2+wind*4.)+.05*cos(position.y*5.3-wind*3.))*uv.x;',
      )
  }
  const plane = new THREE.PlaneGeometry(1.21, 4.84, 3, 12)
  plane.translate(0.6, 2.38, 0)
  const group = new THREE.Group()
  const pair = [new THREE.Mesh(plane, mat), new THREE.Mesh(plane, mat)]
  for (const mesh of pair) {
    mesh.renderOrder = 4
    group.add(mesh)
  }
  function place(p: Pose, half: number, g: Session, alpha: number) {
    mat.opacity = alpha
    wind.value = g.time
    for (let i = 0; i < 2; i++) {
      const k = 2 * i - 1,
        x = p.x + Math.cos(p.yaw) * k * half,
        z = p.z - Math.sin(p.yaw) * k * half
      const flag = pair[i]
      flag.position.set(x, g.streets.surface(x, z), z)
      flag.rotation.y = p.yaw - k * 0.18
      flag.scale.x = k
    }
    group.visible = true
  }
  return { group, place }
}

function pin(delivery = false) {
  const { texture, ctx: c } = canvasTexture(192, 224)
  c.fillStyle = '#0c1c28'
  c.strokeStyle = '#62fae4'
  c.lineWidth = 8
  c.beginPath()
  c.arc(96, 93, 80, 0, 2 * Math.PI)
  c.fill()
  c.stroke()
  c.fillStyle = '#62fae4'
  c.beginPath()
  c.moveTo(71, 187)
  c.lineTo(121, 187)
  c.lineTo(96, 217)
  c.fill()
  c.strokeStyle = '#fff9ec'
  c.lineWidth = 7
  c.lineJoin = 'round'
  if (delivery) {
    c.beginPath()
    c.moveTo(96, 39)
    for (const [x, y] of [
      [144, 66],
      [144, 119],
      [96, 146],
      [48, 119],
      [48, 66],
      [96, 39],
      [144, 66],
      [96, 93],
      [48, 66],
    ])
      c.lineTo(x, y)
    c.moveTo(96, 93)
    c.lineTo(96, 146)
    c.moveTo(71, 53)
    c.lineTo(119, 79)
    c.lineTo(119, 99)
    c.stroke()
  } else {
    c.strokeRect(48, 58, 96, 70)
    c.beginPath()
    c.moveTo(48, 116)
    c.lineTo(84, 83)
    c.lineTo(111, 108)
    c.lineTo(122, 97)
    c.lineTo(144, 118)
    c.stroke()
    c.fillStyle = '#ffbf41'
    c.beginPath()
    c.arc(117, 78, 9, 0, 2 * Math.PI)
    c.fill()
  }
  const marker = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }),
  )
  marker.renderOrder = 4
  return marker
}

export class Guide {
  readonly root = new THREE.Group()
  private marks: Markings
  private gate = flags(false)
  private end = flags(true)
  private marker = pin()
  private parcel = pin(true)
  private game: Session
  constructor(game: Session) {
    this.game = game
    this.marks = new Markings(game)
    this.root.add(this.marks.mesh, this.gate.group, this.end.group, this.marker, this.parcel)
  }
  update(show: boolean) {
    const g = this.game,
      driver = g.focus,
      route = g.guide,
      trial = g.trial
    this.root.visible = show && g.active
    if (!this.root.visible) return
    this.end.group.visible = this.gate.group.visible = this.parcel.visible = this.marker.visible = false
    if (trial) {
      const p = trial.route.at(trial.next),
        d = distance(driver, p)
      if (d < 215) {
        const finish = trial.index === trial.event.gates.length - 1
        const half = p.road.width * 0.5 + 0.22
        const alpha = ease((215 - d) / 45)
        ;(finish ? this.end : this.gate).place(p, half, g, alpha)
        this.marks.stripe(p, half, finish, alpha * 0.92)
      }
    } else if (g.destination) {
      const target = g.returnToCar ? g.car : g.destination,
        d = distance(driver, target)
      if (d < 210) {
        const size = clamp(d * 0.058, 1.65, 9)
        if (g.job && d < 66) this.marks.delivery(target, g.job.hold)
        const marker = g.job ? this.parcel : this.marker
        const deck = !g.job && !g.returnToCar && !g.destination.name ? deckHeight(g, target) : undefined
        const y = deck ?? g.streets.surface(target.x, target.z)
        marker.position.set(target.x, y + 1.76 + size * 0.67 + Math.sin(g.time * 2) * 0.12, target.z)
        marker.scale.set(size, size * 1.167, 1)
        marker.material.opacity = ease((210 - d) / 40) * ease(g.job ? (d - 5) / 8 : d / 5)
        marker.visible = true
      }
    }
    if (route && g.options.guidance) {
      const pace = 9
      const start = g.progress
      const focus = trial ? trial.next : route.length
      const end = Math.min(route.length, focus + 30, start + 126)
      for (let s = Math.max(0, Math.ceil(start / pace) * pace); s < end; s += pace) {
        const p = route.smooth(s, 3, 0.84)
        const d = distance(driver, p)
        const alpha = ease((d - 4) / 8) * ease((126 - d) / 42)
        const bend = Math.abs(Math.sin(route.at(s + 9).yaw - route.at(s - 9).yaw))
        this.marks.arrow(p, 1 + 0.16 * bend, trial ? bright : aqua, (0.56 + 0.38 * bend) * alpha)
      }
    } else if (g.walking && g.trail && g.options.guidance) {
      this.trail(g.trail, driver)
    }
    this.marks.finish()
  }

  private trail(path: (Point & { raised?: boolean })[], driver: Pose) {
    let next = 1,
      ahead = 0
    // On a switchback the far side may be a metre away. Avoid showing the
    // arrows for a later return leg while approaching in the other direction.
    for (let i = 1; i < path.length && ahead < 80; i++) {
      const a = path[i - 1],
        b = path[i],
        d = distance(a, b)
      ahead += d
      // Skip distant segments while keeping the same spacing across joins.
      if (
        driver.x < Math.min(a.x, b.x) - 40 ||
        driver.x > Math.max(a.x, b.x) + 40 ||
        driver.z < Math.min(a.z, b.z) - 40 ||
        driver.z > Math.max(a.z, b.z) + 40
      ) {
        if (next < d) next += Math.ceil((d - next) / 4.6) * 4.6
        next -= d
        continue
      }
      for (; next < d; next += 4.6) {
        const x = mix(a.x, b.x, next / d),
          z = mix(a.z, b.z, next / d)
        const p: MarkPose = {
          x,
          z,
          yaw: heading(b.x - a.x, b.z - a.z),
          floor: a.raised && b.raised ? 'deck' : overChopo(x, z) ? 'timber' : undefined,
        }
        const depth = distance(driver, p)
        this.marks.arrow(p, 0.46, aqua, 0.64 * ease((depth - 1.7) / 2) * ease((40 - depth) / 16))
      }
      next -= d
    }
  }
}
