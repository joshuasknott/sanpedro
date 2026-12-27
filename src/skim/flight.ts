import { clamp, ease } from '../math.ts'
import { release, type Splash, type Station, type Water } from './types.ts'

// Gravity acts continuously. A spinning, nearly flat stone can only
// rebound while it has enough tangential speed to plane on the water.
// Tuned for play. The disc's face angle is distinct from its flight angle.
// Clanet, Hersen & Bocquet, https://pubmed.ncbi.nlm.nih.gov/14702075/
export class Flight {
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  rise: number
  angle: number
  spin: number
  rotation = 0
  range = 0
  count = 0
  sunk = false
  readonly hits: Splash[] = []
  private readonly dx: number
  private readonly dz: number
  private readonly control: number
  private last = -Infinity

  constructor(site: Station, yaw: number, power: number, target: number) {
    this.yaw = yaw
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    this.dx = -s
    this.dz = -c
    this.x = site.x + release.x * c + release.z * s
    this.z = site.z - release.x * s + release.z * c
    this.y = site.y + release.y
    const err = power - target
    this.control = 1 - ease(Math.abs(err) / 0.28)
    this.spin = 12 + 48 * this.control * power
    this.speed = 11 + power * 8 + this.control * 5.65
    this.rise = -0.86 + clamp(err * 4) * 4.4 + 2.4 * (1 - ease(power / 0.57))
    this.angle = ((20 + clamp(err * 69, -17, 35)) * Math.PI) / 180
  }

  // Called by the fixed 120 Hz clock. Measure incidence relative to the
  // moving patch of water, so a swell can prolong or swallow a low throw.
  advance(dt: number, time: number, sea: Water) {
    if (this.sunk) return
    this.speed *= 1 - 0.0029 * this.speed * dt
    const step = this.speed * dt
    this.x += step * this.dx
    this.z += step * this.dz
    this.range += step
    this.y += dt * (this.rise - 4.905 * dt)
    this.rise -= dt * 9.81
    this.spin *= 1 - 0.29 * dt
    this.rotation += this.spin * dt
    const surface = sea(this.x, this.z, time)
    if (this.y > surface + 0.009 || (this.rise > 0 && time - this.last < 0.095)) return

    const next = sea(this.x + this.dx * 0.3, this.z + this.dz * 0.3, time)
    const slope = clamp((next - surface) / 0.3, -0.09, 0.09)
    const descent = Math.max(0.25, -this.rise + slope * this.speed)
    const incidence = Math.atan2(descent, this.speed)
    this.sunk =
      this.speed < 5.05 + (1 - this.control) * 4.5 ||
      this.spin < 7.2 + (1 - this.control) * 5.4 ||
      incidence > 0.53 ||
      this.angle > 0.82 ||
      this.angle < 0.085 ||
      this.count >= 18
    this.y = surface + 0.012
    this.hits.push({
      x: this.x,
      y: surface,
      z: this.z,
      at: time,
      yaw: this.yaw,
      strength: clamp(this.speed / 24, 0.25, 1),
      last: this.sunk,
    })
    this.last = time
    if (this.sunk) return
    this.count++
    this.rise = clamp(descent * (0.42 + 0.195 * this.control) + slope * this.speed * 0.57, 0.65, 3.15)
    this.speed *= 0.63 + 0.244 * this.control - 0.09 * incidence
    this.spin *= 0.836 + 0.092 * this.control
  }
}
