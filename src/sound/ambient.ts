import { gardenPlot } from '../azahar/site.ts'
import { fronts } from '../estates/fronts.ts'
import { chopoBridge } from '../game/paths/chopo.ts'
import type { Session } from '../game/session.ts'
import { clamp, ease, Grid, random, type Point } from '../math.ts'
import { bank } from '../mouth/banks.ts'
import { adelfasBeds, adelfasGardens, adelfasHedges } from '../trees/adelfas.ts'
import type { Streets } from '../world/town.ts'
import { sampleSea } from '../world/waves.ts'
import { events } from './events.ts'
import type { DriveInput } from './index.ts'
import { nearbySlider, sliderAudio } from './slider.ts'

// Small riffles near the open decks in golf/river.ts. Linda Vista has
// shallow winter pools. Avoid running a continuous river under dry streets.
const [ax, az, bx, bz] = chopoBridge
const crossings = [
  [-1243.9, -608.64],
  [-1234.43, -549.41],
  [-1265.12, -320.47],
  [-1060.32, 149.9],
  [-1026.43, 295.24],
  [-674.23, 805.95],
  [(ax + bx) / 2, (az + bz) / 2, 0.45],
  // Río Guadalmina at the Casasola road and the twin A-7 bridges.
  [-1812, 1150, 1, 38],
  [-1875, 820, 1, 42],
]

// One source just inside each stretch of garden wall. Index once, then
// query a single cell even on streets with many small villa entrances.
const gardens = new Grid<Point & { radius: number; strength: number }>(32)
function foliage(x: number, z: number, radius: number, strength: number) {
  gardens.add(x, z, { x, z, radius, strength }, radius)
}
for (const line of fronts) {
  for (let i = 4; i < line.length; i += 2) {
    const dx = line[i] - line[i - 2],
      dz = line[i + 1] - line[i - 1]
    const length = Math.hypot(dx, dz)
    const count = Math.ceil(length / 16)
    for (let j = 0; j < count; j++) {
      const u = (j + 0.5) / count
      const x = line[i - 2] + dx * u + (dz * 4) / length
      const z = line[i - 1] + dz * u - (dx * 4) / length
      foliage(x, z, 30, 1)
    }
  }
}

// The Adelfas garden walk is inside the wings, away from the street
// fronts. Low borders carry only a few metres. Share one rustle and let
// the strongest patch set its level so dense planting never stacks gain.
for (const [, x, z] of adelfasGardens) foliage(x, z, 19, 0.72)
for (const { x, z } of adelfasHedges()) foliage(x, z, 11, 0.44)
for (const { x, z } of adelfasBeds()) foliage(x, z, 7, 0.29)

const seas = new WeakMap<Streets, ReturnType<typeof sampleSea>>()
export function seaHeight(streets: Streets, x: number, z: number, time: number) {
  let sample = seas.get(streets)
  if (!sample) seas.set(streets, (sample = sampleSea(streets)))
  return sample(x, z, time)
}

// Estimate speed only for discs without velocity. Reject pool compaction
// jumps and gaps after a suspension.
const history = new WeakMap<Point, Point & { time: number; roll: number }>()
function rolling(p: Point, time: number) {
  const prev = history.get(p)
  if (!prev) {
    history.set(p, { x: p.x, z: p.z, time, roll: 0 })
    return 0
  }
  const dt = time - prev.time
  if (dt >= 0.075 || dt < 0) {
    const speed = Math.hypot(p.x - prev.x, p.z - prev.z) / dt
    prev.roll = dt > 0 && dt <= 0.25 && speed < 21 ? ease(speed / 10) : 0
    prev.time = time
    prev.x = p.x
    prev.z = p.z
  }
  return prev.roll
}

const humGain = (roll: number) => 0.059 + 0.071 * roll

export function surroundings(g: Readonly<Session>) {
  // Stay at the thrower's station while the camera follows the stone.
  const { x, z, yaw: heading } = g.focus
  const yaw = g.skim?.yaw ?? heading
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const side = (dx: number, dz: number) => (dx * c - dz * s) / Math.sqrt(9 + dx * dx + dz * dz)
  const shore = g.streets.shore(x)
  const crest = shore - z < 165 ? ease((seaHeight(g.streets, x, shore, g.time) + 0.04) / 0.37) : undefined
  const slope = (g.streets.shore(x + 12) - g.streets.shore(x - 12)) / 24
  const surf = (-slope * c - s) / Math.sqrt(1 + slope * slope)
  let water = 0,
    waterPan = 0
  for (const [px, pz, strength = 1, radius = 23] of crossings) {
    const dx = px - x,
      dz = pz - z
    if (Math.abs(dx) >= radius || Math.abs(dz) >= radius) continue
    const level = strength * ease(1 - Math.hypot(dx, dz) / radius)
    if (level > water) {
      water = level
      waterPan = side(dx, dz)
    }
  }
  // Calle 9A follows the estuary before turning onto the boardwalk.
  // Reuse the ripple voice, fading out before the dry crossing. Distance
  // follows the nearer bank, direction the middle of the channel.
  if (z > 2020 && z < 2138 && x > -1610 && x < -1478) {
    const west = bank(z, -1),
      east = bank(z, 1)
    const gap = Math.max(west - x, x - east, 0)
    water = 0.7 * ease(1 - gap / 34) * ease(Math.min(z - 2020, 2138 - z) / 18)
    waterPan = side((west + east) / 2 - x, 0)
  }
  let garden = 0,
    gardenPan = 0,
    weightSum = 0
  for (const p of gardens.at(x, z)) {
    const dx = p.x - x,
      dz = p.z - z
    const d2 = dx * dx + dz * dz
    if (d2 >= p.radius * p.radius) continue
    const level = p.strength * ease(1 - Math.sqrt(d2) / p.radius)
    garden = Math.max(garden, level)
    weightSum += level ** 2
    gardenPan += level ** 2 * side(dx, dz)
  }
  const vx = g.walking ? -s * g.walker.speed : g.car.vx
  const vz = g.walking ? -c * g.walker.speed : g.car.vz
  let power = 0,
    audible = 0,
    balance = 0,
    closing = 0,
    tread = 0
  // traffic/vehicles.bounds writes three discs per car. Sum only centres
  // and pan by acoustic power so two passing cars don't exchange sides.
  const moving = g.physics.moving
  if (!g.trial)
    for (let i = 1; i < moving.length; i += 3) {
      const car = moving[i]
      const dx = car.x - x,
        dz = car.z - z
      const d2 = dx * dx + dz * dz
      if (d2 >= 80 * 80) continue
      const weight = (1 - d2 / 6400) ** 2 / (1 + d2 / 49)
      // Flow supplies world velocities even on the first frame after a
      // collision slot changes owner. Keep a stopped queue quiet beside a pass.
      const { vx: carVx, vz: carVz } = car
      const known = carVx !== undefined && carVz !== undefined
      const roll = known ? ease(Math.sqrt(carVx * carVx + carVz * carVz) / 10) : rolling(car, g.time)
      const energy = weight * humGain(roll) ** 2
      const scale = energy / Math.sqrt(9 + d2)
      tread += weight * roll
      power += weight
      audible += energy
      balance += scale * (dx * c - dz * s)
      if (known) closing += scale * ((vx - carVx) * dx + (vz - carVz) * dz)
    }
  // Let traffic recede behind the villa walls. The court opens back
  // onto the street as the nearest gate retracts into its pocket.
  const slider = nearbySlider(g)
  const shelter = gardenPlot(x, z) ? 1 - (slider ? (slider.level * slider.offset) / slider.length : 0) : 0
  return {
    slider,
    surf,
    crest,
    water,
    waterPan,
    garden,
    gardenPan: weightSum ? gardenPan / weightSum : 0,
    roll: power ? tread / power : 0,
    traffic: clamp(Math.sqrt(power)) * (1 - 0.56 * shelter),
    trafficPan: audible ? balance / audible : 0,
    // Small Doppler tilt of both noise bands. Limit fast head-on passes.
    trafficShift: audible ? 343 / (343 - clamp(closing / audible, -18, 18)) : 1,
    light: g.options.lighting,
  }
}

type Layer = (
  source: AudioNode,
  output: AudioNode,
  q: number,
) => (t: number, gain: number, hz: number, slew: number) => void

// Live only. Draw from the existing independent noise clocks. The number
// of filters and panners is constant no matter how busy the junction.
export function ambience(
  ctx: AudioContext,
  mix: AudioNode,
  noise: AudioBuffer,
  layer: Layer,
  wind: AudioNode,
  cars: AudioNode,
  road: AudioNode,
) {
  function direction(slew = 0.085) {
    const node = ctx.createStereoPanner()
    node.connect(mix)
    let last = 0
    return {
      node,
      pan(t: number, value: number) {
        if (Math.abs(last - value) < 0.01) return
        node.pan.setTargetAtTime(value, t, slew)
        last = value
      },
    }
  }
  const surf = direction(),
    creek = direction(),
    street = direction(0.024),
    hedge = direction()
  const leaves = layer(wind, hedge.node, 0.79)
  const ripple = layer(road, creek.node, 0.64)
  const hum = layer(cars, street.node, 0.82)
  const tyres = layer(cars, street.node, 0.95)
  const slider = sliderAudio(ctx, mix, noise)
  const rand = random(3928)
  let wait = 4 + 7 * rand()
  let calls: { volume: GainNode; fx: ReturnType<typeof events>; dark: boolean } | undefined
  return {
    surf: surf.node,
    update(t: number, input?: DriveInput) {
      slider(t, input)
      const frame = input?.foot
      const a = frame?.listener
      const dark = a?.light === 'night'
      const quiet = !a || !input?.walking || input.rain
      if (calls && (quiet || calls.dark !== dark)) {
        // Cut queued notes too, even when unmuted before the phrase ends.
        calls.volume.gain.setTargetAtTime(0, t, 0.008)
        calls = undefined
      }
      if (!a || !input || !frame) {
        surf.pan(t, 0)
        for (const band of [leaves, ripple, hum, tyres]) band(t, 0, 0, 0.012)
        return
      }
      const open = input.walking ? 1 : input.cockpit ? 0.19 : 0.51
      const time = frame.time
      if (input.sea) surf.pan(t, a.surf * 0.38)
      if (a.water) creek.pan(t, a.waterPan * 0.68)
      if (a.garden) hedge.pan(t, a.gardenPan * 0.49)
      if (a.traffic) street.pan(t, a.trafficPan * 0.83)
      const flutter = ease(0.4 + 0.34 * Math.sin(time * 0.83) + 0.26 * Math.sin(time * 1.37))
      const current = 0.5 + 0.28 * Math.sin(time * 3.13) + 0.22 * Math.sin(time * 7.27)
      leaves(t, open * a.garden * (input.rain ? 0.019 : 0.055) * flutter, 1450 + 940 * flutter, 0.24)
      ripple(t, open * a.water * (0.074 + 0.055 * current), 1040 + 1090 * current, 0.095)
      const traffic = a.traffic * open * (dark ? 0.78 : 1)
      // The broad tyre band crosses the listener faster than the low hum.
      // Keep it local to the shoulder so distant traffic stays in the bed.
      const shoulder = a.traffic * Math.abs(a.trafficPan)
      hum(t, traffic * humGain(a.roll), (152 + 106 * a.traffic) * a.trafficShift, 0.075)
      tyres(
        t,
        traffic * a.traffic * a.roll * (input.rain ? 0.112 : 0.074) * (1 + shoulder),
        (640 + 790 * a.traffic + 670 * shoulder) * a.trafficShift * (input.cockpit ? 0.72 : 1),
        0.032,
      )

      if (quiet) return
      wait -= clamp(input.dt, 0, 0.2)
      if (wait > 0) return
      wait = 12 + rand() * 23
      const shore = input.sea > 0.54
      if (dark && (shore || a.garden < 0.2)) return
      if (!calls) {
        const volume = ctx.createGain()
        volume.connect(mix)
        calls = { volume, fx: events(ctx, volume, noise, rand), dark }
      }
      const pan = shore ? 0.58 * a.surf : a.garden > 0.2 ? 0.7 * a.gardenPan : rand() - 0.5
      if (dark || (!shore && a.light === 'evening' && a.garden > 0.2 && rand() < 0.5)) {
        // One short, uneven stridulation rather than a looping night chorus.
        const hz = 3890 + rand() * 790
        const n = 3 + Math.floor(rand() * 4)
        for (let i = 0; i < n; i++) {
          calls.fx.burst(t, 0.049, 0.064 * a.garden, hz, hz * 0.97, 16, 0.011, pan)
          t += 0.054 + rand() * 0.018
        }
      } else {
        const level = shore ? 0.62 : 0.33 + 0.51 * Math.max(a.garden, a.water)
        calls.fx.bird(t, shore, pan, level * (1 - 0.65 * a.traffic))
      }
    },
  }
}
