import * as THREE from 'three'
import { clamp, ease } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { tyreSurface } from './tracks.ts'
import { billboards } from './billboard.ts'

const rubber = new THREE.Color(0xc4c6cb),
  earth = new THREE.Color(0xc1996e)
const sand = new THREE.Color(0xe1c395),
  vapour = new THREE.Color(0xafa9a6),
  droplets = new THREE.Color(0xa3b1bb)
const dusk = new THREE.Color(1.05, 0.71, 0.51)

export function createSpray(streets: Streets) {
  const clouds = billboards(192)
  const puffs = Array.from({ length: 192 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 0,
    spin: 0,
    angle: 0,
    size: 0,
    alpha: 0,
    lit: false,
    tint: rubber,
  }))
  const stones = Array.from({ length: 64 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0,
    age: 0,
    spin: 0,
    bounce: false,
  }))
  const chips = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    stones.length,
  )
  chips.name = 'Riviera · grit'
  chips.visible = chips.frustumCulled = false
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const scratch = new THREE.Object3D(),
    colour = new THREE.Color()
  let next = 0,
    chip = 0

  function reset() {
    for (const p of puffs) p.life = 0
    for (const q of stones) q.size = 0
    chips.visible = clouds.mesh.visible = false
    next = chip = 0
  }

  function puff(x: number, y: number, z: number, vx: number, vz: number) {
    const p = puffs[next]
    next = (next + 1) % puffs.length
    p.x = x
    p.y = y
    p.z = z
    p.vx = vx
    p.vz = vz
    return p
  }

  function water(
    rand: () => number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    intensity: number,
    elapsed: number,
    braking: boolean,
  ) {
    const p = puff(x, y, z, vx, vz)
    // The whole pool advances once at frame end. Account for when the tyre
    // crossed this point so even a long frame leaves a fresh tail.
    p.age = -elapsed
    p.life = 0.22 + intensity * 0.11 + rand() * 0.09
    // Most water skims the surface. Finer mist entrained in the turbulent
    // air behind the diffuser catches the stop lamps as it rises.
    const fine = rand() < 0.58
    p.lit = braking
    p.vy = 0.77 + intensity * (fine ? 1.65 : 0.42) + rand() * 0.6
    p.angle = rand() * Math.PI * 2
    p.size = (0.39 + intensity * (fine ? 0.52 : 0.19)) * (0.84 + 0.32 * rand())
    p.alpha = (0.041 + intensity * (fine ? 0.086 : 0.134)) * (0.8 + 0.34 * rand())
    p.tint = droplets
  }

  // Velocities are in world space. Particles keep only a fraction of the
  // car's momentum, then decelerate into the wake instead of following it.
  function emit(
    rand: () => number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    intensity: number,
    loose: boolean,
    beach: boolean,
    heat = false,
  ) {
    const p = puff(x, y, z, vx, vz)
    p.vy = heat ? 0.3 : 0.38 + rand() * (loose ? 0.86 : 0.64)
    p.age = 0
    p.life = (heat ? 0.42 : loose ? 1.08 : 1.38) * (0.72 + rand() * 0.55)
    p.spin = (rand() - 0.5) * 2.4
    p.angle = rand() * Math.PI * 2
    p.size = (heat ? 0.34 : 0.86 + intensity * 0.57) * (0.74 + 0.5 * rand())
    p.alpha = intensity * (heat ? 0.14 : loose ? 0.42 : 0.39) * (0.72 + rand() * 0.46)
    p.tint = heat ? vapour : loose ? (beach ? sand : earth) : rubber
  }

  function grit(rand: () => number, x: number, y: number, z: number, vx: number, vz: number, force: number) {
    const q = stones[chip]
    chip = (chip + 1) % stones.length
    q.x = x
    q.y = y + 0.026
    q.z = z
    q.vx = vx
    q.vz = vz
    q.vy = 0.56 + rand() * 2.96 * force
    q.size = 0.009 + rand() * 0.016
    q.spin = 8 + rand() * 28
    q.age = 0
    q.bounce = false
  }

  function update(dt: number, evening: boolean, night: boolean) {
    const drag = Math.exp(-2.7 * dt)
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[(next + i) % puffs.length]
      if (!p.life || (p.age += dt) >= p.life) {
        p.life = 0
        continue
      }
      const t = p.age / p.life
      colour.copy(p.tint)
      if (evening && p.tint !== droplets) colour.multiply(dusk)
      const alpha = p.alpha * ease(t * 12) * (1 - t) ** 1.45
      if (p.tint === droplets) {
        // Water scatters the local light. At night it is brightest under
        // the lamps, then cools and falls back into the darker street.
        if (night) colour.multiplyScalar(0.115)
        else if (evening) colour.multiplyScalar(0.79)
        const tail = 1 - ease(t * 3.15)
        colour.r += (p.lit ? 0.31 : 0.035) * tail
        // A low arc relative to the sampled road, widening as the spray settles.
        const travel = p.age * (1 - 0.5 * t)
        clouds.add(
          p.x + p.vx * travel,
          p.y + p.vy * p.age * (1 - t),
          p.z + p.vz * travel,
          p.size * (0.37 + 0.63 * Math.sqrt(t)),
          colour,
          alpha,
          p.angle,
          -1 - t,
        )
        continue
      }
      p.vx *= drag
      p.vz *= drag
      p.x += (p.vx + 0.52 * t) * dt
      p.y += p.vy * dt
      p.z += (p.vz - 0.22 * t) * dt
      p.angle += p.spin * dt
      clouds.add(p.x, p.y, p.z, p.size * (0.13 + t * (1.48 - 0.58 * t)), colour, alpha, p.angle, t)
    }
    clouds.flush()

    let n = 0
    for (const q of stones) {
      if (!q.size) continue
      q.age += dt
      q.x += dt * q.vx
      q.z += dt * q.vz
      q.y += dt * (q.vy - 4.905 * dt)
      q.vy -= 9.81 * dt
      const floor = tyreSurface(streets, q.x, q.z) + q.size
      if (q.age > 0.98 || (q.y <= floor && q.bounce)) {
        q.size = 0
        continue
      }
      if (q.y <= floor) {
        q.y = floor
        q.vy = Math.abs(q.vy) * 0.31
        q.vx *= 0.53
        q.vz *= 0.53
        q.bounce = true
      }
      const k = q.size * clamp((1 - q.age) * 5)
      scratch.position.set(q.x, q.y, q.z)
      scratch.scale.set(k, k * 0.68, k * 1.55)
      scratch.rotation.set(q.spin * q.age, q.spin, q.spin * q.age * 0.5)
      scratch.updateMatrix()
      chips.setMatrixAt(n, scratch.matrix)
      chips.setColorAt(n++, colour.copy(earth).multiplyScalar(0.16 + (q.spin % 1) * 0.75))
    }
    chips.count = n
    chips.visible = n > 0
    if (n) chips.instanceMatrix.needsUpdate = chips.instanceColor!.needsUpdate = true
  }
  return { clouds: clouds.mesh, chips, emit, water, grit, update, reset }
}
