import { clamp, ease, random, type Pose } from '../math.ts'
import { ambience } from './ambient.ts'
import { events, type Cue } from './events.ts'
import { foley, Footfalls, type footSound } from './foley.ts'
import { rainSample } from './rain.ts'
import { driveSamples, referenceRPM } from './samples.ts'

export { footSound } from './foley.ts'

type MovingCar = Pose & { vx: number; vz: number }
type Rival = MovingCar & { rpm: number; throttle: number; boosting: boolean; slip: number }

// Snapshot the pass so recorded frames don't retain mutable vehicles. Use
// world velocities, not position deltas across restarts and recoveries.
export function opponentSound(player: MovingCar, rival?: Rival) {
  if (!rival) return
  const dx = rival.x - player.x,
    dz = rival.z - player.z
  const distance = Math.hypot(dx, dz)
  if (distance >= 75) return
  const x = dx / Math.max(1, distance),
    z = dz / Math.max(1, distance)
  const vx = rival.vx - player.vx,
    vz = rival.vz - player.vz
  const closing = clamp(-vx * x - vz * z, -90, 90)
  return {
    pan: 0.87 * (x * Math.cos(player.yaw) - z * Math.sin(player.yaw)),
    // Hear more exhaust when following and more intake as it catches up.
    rear: 0.5 - 0.5 * (x * Math.sin(rival.yaw) + z * Math.cos(rival.yaw)),
    level: ease((75 - distance) / 30) / Math.sqrt(1 + (distance / 6) ** 2),
    doppler: 343 / (343 - closing),
    passing: clamp(Math.hypot(vx, vz) / 25),
    speed: Math.hypot(rival.vx, rival.vz),
    rpm: clamp(rival.rpm, 850, 7200),
    load: clamp(rival.throttle + (rival.boosting ? 0.2 : 0)),
    slip: clamp(rival.slip),
  }
}

export interface DriveInput {
  speed: number
  rpm: number
  throttle: number
  slip: number
  boost: boolean
  brake: boolean
  gear: number
  offroad: boolean
  walking: boolean
  rain?: boolean
  cockpit?: boolean
  sea: number
  dt: number
  opponent?: ReturnType<typeof opponentSound>
  foot?: ReturnType<typeof footSound>
  indicator?: number
}

type DriveSamples = ReturnType<typeof driveSamples>
let prepared: DriveSamples | undefined

// Fill the final buffers while assets load. Only the live gesture handler
// consumes them, so offline film rendering always uses its own context.
export function prepareDriveAudio() {
  if (prepared || typeof AudioContext === 'undefined' || typeof AudioBuffer === 'undefined') return
  try {
    prepared = driveSamples()
  } catch {
    // Some browsers only support creating buffers through a context.
  }
}

function build(ctx: AudioContext, output: AudioNode, samples?: DriveSamples, live = false) {
  const mix = ctx.createGain(),
    close = ctx.createGain(),
    master = ctx.createGain()
  const limit = ctx.createDynamicsCompressor(),
    rumble = ctx.createBiquadFilter()
  rumble.type = 'highpass'
  rumble.frequency.value = 32
  rumble.Q.value = -3
  limit.threshold.value = -10
  limit.knee.value = 9
  limit.ratio.value = 6
  limit.attack.value = 0.004
  limit.release.value = 0.19
  master.gain.value = 0
  mix.connect(rumble).connect(limit).connect(master).connect(output)
  close.connect(mix)
  // Short, dark early reflections give the car and transients some width.
  for (const side of [-1, 1]) {
    const delay = ctx.createDelay(0.05),
      level = ctx.createGain()
    const wall = ctx.createBiquadFilter(),
      pan = ctx.createStereoPanner()
    wall.frequency.value = 1780
    delay.delayTime.value = side < 0 ? 0.016 : 0.029
    pan.pan.value = 0.82 * side
    level.gain.value = side < 0 ? 0.13 : 0.09
    close.connect(delay).connect(wall).connect(pan).connect(level).connect(mix)
  }

  function loop(buffer: AudioBuffer, speed: number, offset: number, start = 0) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = speed
    source.start(start, offset)
    return source
  }

  function layer(input: AudioNode, output: AudioNode, q: number, channel = 0, type: BiquadFilterType = 'bandpass') {
    const filter = ctx.createBiquadFilter(),
      level = ctx.createGain()
    filter.type = type
    filter.Q.value = q
    level.gain.value = 0
    input.connect(filter, channel).connect(level).connect(output)
    let lastGain = 0,
      lastHz = 0
    return (t: number, gain: number, hz: number, slew = 0.045) => {
      if (Math.abs(lastGain - gain) > 0.0005 || (gain === 0 && lastGain !== 0)) {
        level.gain.setTargetAtTime(gain, t, slew)
        lastGain = gain
      }
      if ((gain || lastGain) && Math.abs(lastHz - hz) > 0.6) {
        filter.frequency.setTargetAtTime(hz, t, Math.min(0.032, slew))
        lastHz = hz
      }
    }
  }

  const { noise, engine } = samples ?? driveSamples(ctx)
  const motor = loop(engine, 850 / referenceRPM, 0)
  const mics = ctx.createChannelSplitter(2)
  motor.connect(mics)
  let roadRate = 0.55
  const road = loop(noise, roadRate, 2.2),
    wind = loop(noise, 1, 0.77),
    sea = loop(noise, 0.81, 3.1)

  let drops: AudioBuffer | undefined
  function createRain(start: number) {
    drops ??= rainSample(ctx)
    // Different phases and rates keep the dull taps on the roof independent
    // of the bright splashes outside. Both remain audible through the glass.
    const shower = loop(drops, 1, 0, start),
      roof = loop(drops, 0.59, 3.7, start),
      spray = loop(noise, 1.13, 1.4, start)
    const outside = layer(shower, mix, 0.48)
    const inside = layer(roof, mix, -3, 0, 'lowpass')
    const tyres = layer(spray, mix, 0.86)
    return {
      update(t: number, input: DriveInput) {
        const cabin = !input.walking && input.cockpit
        const breeze = 1 + 0.09 * Math.sin(0.86 * t) + 0.06 * Math.sin(2.23 * t)
        outside(t, breeze * (cabin ? 0.064 : input.walking ? 0.235 : 0.18), cabin ? 1250 : 2650, 0.12)
        inside(t, cabin ? 0.17 : 0, 1470, 0.09)
        const speed = input.walking ? 0 : Math.abs(input.speed)
        const rush = Math.sqrt(clamp(speed / 38)) * ease(speed / 4)
        const hiss = rush * (input.offroad ? 0.06 : 0.18) * (cabin ? 0.55 : 1)
        tyres(t, hiss, (1500 + 2350 * rush) * (cabin ? 0.64 : 1), 0.075)
      },
      stop(t: number) {
        outside(t, 0, 0, 0.02)
        inside(t, 0, 0, 0.02)
        tyres(t, 0, 0, 0.02)
        for (const source of [shower, roof, spray]) source.stop(t + 0.2)
      },
    }
  }
  let rainVoice: ReturnType<typeof createRain> | undefined

  // One mono point source, reusing the player's buffers at different phases.
  // Create only for the first audible duel and reuse across retries.
  function createOpponent() {
    const pan = ctx.createStereoPanner(),
      split = ctx.createChannelSplitter(2)
    pan.channelCount = 1
    pan.channelCountMode = 'explicit'
    pan.connect(mix)
    const car = loop(engine, 0.34, 1.17),
      tyres = loop(noise, 1, 1.5)
    car.connect(split)
    const pipe = layer(split, pan, -3, 0, 'lowpass')
    const intake = layer(split, pan, 0.85, 1)
    const tread = layer(tyres, pan, 0.75)
    return (t: number, rival?: DriveInput['opponent'], cabin = false) => {
      if (!rival) {
        pipe(t, 0, 0, 0.012)
        intake(t, 0, 0, 0.012)
        tread(t, 0, 0, 0.012)
        return
      }
      const { level, rear, rpm, load, doppler, speed, passing, slip } = rival
      const rev = (rpm - 850) / 6350,
        roll = Math.sqrt(clamp(speed / 36))
      const bright = (0.45 + 0.55 * level) * (cabin ? 0.68 : 1)
      const heard = level * (cabin ? 0.64 : 1)
      pan.pan.setTargetAtTime(rival.pan * (cabin ? 0.76 : 1), t, 0.018)
      car.playbackRate.setTargetAtTime((rpm / referenceRPM) * doppler, t, 0.025)
      pipe(
        t,
        heard * (0.72 + 0.28 * rear) * (0.1 + 0.12 * rev + 0.18 * load),
        270 + bright * (650 * rev + 900 * load),
        0.022,
      )
      intake(t, heard * (1 - 0.46 * rear) * (0.035 + 0.23 * load) * bright, (580 + 750 * rev) * doppler, 0.022)
      // A fast pass displaces air even when the other car is barely rolling.
      tread(
        t,
        heard * level * (roll * (0.19 + 0.42 * slip) + 0.36 * passing),
        (780 + 950 * roll + 490 * passing - 620 * slip) * bright * doppler,
        0.018,
      )
    }
  }
  let rivalVoice: ReturnType<typeof createOpponent> | undefined
  const outside = live ? ambience(ctx, mix, noise, layer, wind, loop(noise, 0.93, 1.6), road) : undefined
  const feet = new Footfalls(),
    play = foley()
  let transient: { level: AudioParam; fx: ReturnType<typeof events> } | undefined
  return {
    ctx,
    outside,
    master,
    mix,
    motor,
    road(t: number, rate: number) {
      // Skip sub-km/h changes on the broadband loop.
      if (Math.abs(rate - roadRate) < 0.003) return
      road.playbackRate.setTargetAtTime(rate, t, 0.075)
      roadRate = rate
    },
    fx: events(ctx, close, noise),
    menus: events(ctx, limit, noise),
    feet,
    liveFoley(frame: DriveInput['foot']) {
      const hit = feet.update(frame)
      if (!frame && transient) {
        // Fade any scheduled latch or scuff permanently, even on a quick resume.
        transient.level.setTargetAtTime(0, ctx.currentTime, 0.005)
        transient = undefined
      }
      if (!hit) return
      if (!transient) {
        const gain = ctx.createGain()
        gain.connect(close)
        transient = { level: gain.gain, fx: events(ctx, gain, noise) }
      }
      play(transient.fx, ctx.currentTime, hit)
    },
    opponent(t: number, rival?: DriveInput['opponent'], cabin?: boolean) {
      if (rival) rivalVoice ??= createOpponent()
      rivalVoice?.(t, rival, cabin)
    },
    rain(t: number, input?: DriveInput) {
      if (input?.rain) {
        rainVoice ??= createRain(t)
        rainVoice.update(t, input)
      } else if (rainVoice) {
        rainVoice.stop(t)
        rainVoice = undefined
      }
    },
    exhaust: layer(mics, close, -3, 0, 'lowpass'),
    intake: layer(mics, close, 0.94, 1),
    fan: layer(wind, close, 1.1),
    turbo: layer(wind, close, 3.6),
    rolling: layer(road, mix, 0.71),
    tread: layer(road, mix, 1.05),
    scrub: layer(road, mix, 4.8),
    squeal: layer(road, mix, 11),
    breeze: layer(wind, mix, 0.48),
    swell: layer(sea, outside?.surf ?? mix, 0.71),
    foam: layer(sea, outside?.surf ?? mix, 0.62),
  }
}

type Graph = ReturnType<typeof build>

export class DriveAudio {
  private graph?: Graph
  private muted = false
  private paused = false
  private disposed = false
  private rand = random(445)
  private cueTimes: Partial<Record<Cue, number>> = {}
  private gear?: number
  private indicator = 0
  private shift = -1
  private downshift = false
  private travel = 0
  private boosting = false
  private recentLoad = 0
  private speed = 0
  private birds = 6

  // Schedule a shot before startRendering(), while the context clock is stopped.
  static offline(ctx: OfflineAudioContext, output: AudioNode) {
    const audio = new DriveAudio()
    // The sample and cue helpers are typed for AudioContext but only use
    // BaseAudioContext factories. Keep live resume/close out of this path.
    const g = (audio.graph = build(ctx as unknown as AudioContext, output))
    audio.fade()
    const play = foley()
    return (t: number, input: DriveInput, cues?: readonly Cue[], footfall?: ReturnType<Footfalls['update']>) => {
      if (footfall) play(g.fx, t, footfall)
      // Match GameApp.updateSound: impacts use the previous frame's speed.
      if (cues) for (const name of cues) audio.scheduleCue(g, name, t)
      audio.scheduleDrive(g, input, t)
    }
  }

  // The host calls this directly from its gesture handler. Constructing
  // DriveAudio or ticking the game before then doesn't touch Web Audio.
  async unlock(): Promise<void> {
    if (this.disposed || typeof AudioContext === 'undefined') return
    if (!this.graph || this.graph.ctx.state === 'closed') {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      this.graph = build(ctx, ctx.destination, prepared, true)
      prepared = undefined
      this.cueTimes = {}
      this.fade()
    }
    const { ctx } = this.graph
    // A system interruption can suspend a previously unlocked context.
    if (ctx.state !== 'running') await ctx.resume()
  }

  private fade() {
    const g = this.graph
    if (!g) return
    const silent = this.paused || this.muted
    // Finish and menu cues continue when the driving layers fade out.
    g.mix.gain.setTargetAtTime(this.paused ? 0 : 1, g.ctx.currentTime, this.paused ? 0.009 : 0.027)
    g.master.gain.setTargetAtTime(this.muted ? 0 : 0.82, g.ctx.currentTime, this.muted ? 0.009 : 0.027)
    if (silent) {
      g.liveFoley(undefined)
      g.outside?.update(g.ctx.currentTime)
      g.opponent(g.ctx.currentTime)
      g.rain(g.ctx.currentTime)
      this.gear = undefined
      this.indicator = 0
      this.recentLoad = 0
      this.shift = -1
    }
  }

  setMuted(muted: boolean) {
    if (muted === this.muted) return
    this.muted = muted
    this.fade()
  }

  setPaused(paused: boolean) {
    if (paused === this.paused) return
    this.paused = paused
    this.fade()
  }

  cue(name: Cue) {
    const g = this.graph
    if (!g || this.muted) return
    if (name === 'door') {
      if (!this.paused && g.ctx.state === 'running') g.feet.doorCue()
      return
    }
    this.scheduleCue(g, name, g.ctx.currentTime)
  }

  private scheduleCue(g: Graph, name: Cue, t: number) {
    const menu = name === 'finish' || name === 'ui'
    if (this.paused && !menu) return
    const interval = name === 'horn' ? 0.32 : name === 'crash' ? 0.24 : name === 'finish' ? 0.8 : 0.065
    if (t - (this.cueTimes[name] ?? -1) < interval) return
    this.cueTimes[name] = t
    const fx = menu ? g.menus : g.fx
    fx.cue(name, t, 0.38 + 0.62 * clamp(this.speed / 22))
  }

  update(input: DriveInput) {
    const g = this.graph
    if (!g || this.muted || this.paused) return
    if (g.ctx.state !== 'running') {
      g.liveFoley(undefined)
      g.outside?.update(g.ctx.currentTime)
      return
    }
    g.liveFoley(input.foot)
    g.outside?.update(g.ctx.currentTime, input)
    this.scheduleDrive(g, input, g.ctx.currentTime)
  }

  private scheduleDrive(g: Graph, input: DriveInput, t: number) {
    const walk = input.walking
    const cabin = !walk && !!input.cockpit
    g.opponent(t, walk ? undefined : input.opponent, cabin)
    g.rain(t, input)
    const v = walk ? 0 : Math.abs(input.speed)
    this.speed = v
    const throttle = walk ? 0 : clamp(input.throttle)
    const rpm = clamp(input.rpm, 850, 7200)
    const rev = (rpm - 850) / 6350
    const moving = ease(v / 6),
      fast = clamp(v / 64),
      slip = clamp(input.slip)
    const boost = input.boost && !walk,
      brake = input.brake && !walk

    const indicator = walk ? 0 : (input.indicator ?? 0)
    if (indicator !== this.indicator) {
      // A small relay in the dash. The return spring has a lower note.
      const hz = indicator ? 1480 : 990
      g.fx.burst(t, 0.035, 0.122, hz * 2.15, hz, 1.3)
      g.fx.tone(t + 0.004, 0.03, 0.022, hz * 0.62, hz * 0.41)
      this.indicator = indicator
    }
    if (!walk && this.gear !== undefined) {
      if (this.gear > 0 && input.gear > 0 && this.gear !== input.gear && v > 2 && t - this.shift > 0.13) {
        this.downshift = input.gear < this.gear
        this.shift = t
        g.fx.burst(t, 0.12, 0.16 + 0.12 * throttle, 330, 105)
      }
      if (this.boosting && !boost) g.fx.burst(t, 0.37, cabin ? 0.15 : 0.27, 2130, 560)
    }
    this.gear = walk ? undefined : input.gear
    if (v < 2) this.shift = -1
    this.boosting = boost

    // Physics already slews the RPM through both changes. Open the intake
    // briefly as the lower gear engages, cut torque on the way up.
    const age = t - this.shift
    const torque = ease((age - 0.035) / 0.12)
    const blip = this.downshift ? 0.56 * ease(age / 0.055) * (1 - torque) : 0
    const load = clamp(throttle + (boost ? 0.21 : 0)) * torque + blip
    // On lift, let the pipe pressure fall more slowly than the intake.
    // Keeping this on the crank loop also lets a quick reapplication cancel it.
    this.recentLoad = walk ? 0 : Math.max(throttle, this.recentLoad - 2.4 * input.dt)
    const overrun = (this.recentLoad - throttle) * moving * rev
    const wander = Math.sin(4.1 * t) + 0.46 * Math.sin(12.8 * t) + 0.3 * Math.sin(18.32 * t)
    const rpmNow = rpm + (15 - 11 * rev) * wander
    g.motor.playbackRate.setTargetAtTime(rpmNow / referenceRPM, t, torque < 1 ? 0.018 : 0.03)
    const body = (0.15 + 0.09 * rev + 0.22 * load + 0.12 * overrun) * (this.downshift ? 1 : 0.7 + 0.3 * torque)
    const pipe = 235 + 425 * rev + load * (485 + 775 * rev) + 260 * overrun
    g.exhaust(t, walk ? 0 : body * (cabin ? 0.92 : 1), pipe * (cabin ? 0.67 : 1), 0.027)
    // The harmonics sweep through the airbox resonance as revs climb.
    const induction = 0.024 + 0.032 * rev + load * (0.12 + 0.22 * rev)
    g.intake(
      t,
      walk ? 0 : induction * (cabin ? 0.72 : 1),
      (570 + 370 * rev + 255 * load) * (cabin ? 0.77 : 1),
      0.02,
    )
    const fan = 0.024 + 0.062 * rev + 0.08 * load + (boost ? 0.14 : 0)
    g.fan(t, walk ? 0 : fan * (cabin ? 0.56 : 1), 440 + rev * 1510)
    g.turbo(t, boost ? (cabin ? 0.11 : 0.2) : 0, 1180 + rev * 1050, 0.09)

    const dirt = input.offroad
    // Space out surface variations in metres so they slow with the wheels.
    // The live villa drive also supplies the joints sampled under each axle.
    const setts = g.outside && !walk && !dirt ? (input.foot?.setts ?? 0) : 0
    this.travel += v * clamp(input.dt, 0, 0.1)
    const grain = 0.62 * Math.sin(this.travel * 0.47) + 0.38 * Math.sin(this.travel * 0.89)
    const roll = Math.sqrt(clamp(v / 46)) * ease(v / 1.6) * (1 + grain * (dirt ? 0.27 : 0.1))
    g.road(t, 0.55 + fast * 0.88)
    g.rolling(t, roll * (dirt ? 0.48 : 0.22 + 0.11 * setts), dirt ? 120 : 145 + 95 * fast - 30 * setts)
    const tread = roll * (dirt ? 0.26 : 0.103 + 0.084 * fast + 0.04 * setts)
    const hiss = dirt ? 940 : 620 + fast * 1040 + 196 * setts
    g.tread(t, tread * (cabin ? 0.59 : 1), hiss * (cabin ? 0.72 : 1))
    // Light braking loads the tyres. Reserve the narrow squeal for actual slip.
    const contact = moving * (dirt ? 0.27 : 1) * (cabin ? 0.72 : 1)
    const rubber = 740 + 285 * fast + 158 * slip + 62 * wander + 37 * grain
    g.scrub(t, contact * Math.max(slip, brake ? 0.17 : 0) * 0.69, rubber, 0.034)
    g.squeal(t, (contact * slip) ** 2 * 0.63, rubber * 1.36 + 80, 0.065)

    const listener = g.outside && input.foot?.listener
    const coast = clamp(input.sea) * (walk ? 1 : cabin ? 0.18 : 0.42)
    const gust = 0.8 + 0.13 * Math.sin(0.74 * t) + 0.07 * Math.sin(1.92 * t)
    const crest = listener?.crest ?? ease(0.45 + 0.45 * Math.sin(1.08 * t) + 0.22 * Math.sin(t * 1.87))
    const wind = walk ? 0.095 : (0.024 + 0.35 * fast ** 1.6) * (cabin ? 0.57 : 1)
    g.breeze(t, gust * wind, 250 + 210 * gust + (cabin ? 270 : 730) * fast, walk ? 0.19 : 0.14)
    g.swell(t, coast * (0.112 + 0.156 * crest), 124 + 72 * crest, 0.21)
    g.foam(t, coast * (0.046 + 0.17 * crest), 790 + 810 * crest, 0.39)
    if (walk && !g.outside) {
      this.birds -= clamp(input.dt, 0, 0.2)
      if (this.birds <= 0) {
        g.fx.bird(t, coast > 0.5)
        this.birds = 11 + this.rand() * 18
      }
    }
  }

  dispose() {
    const g = this.graph
    this.disposed = true
    this.graph = undefined
    if (!g) return
    const { ctx, motor } = g
    if (ctx.state === 'running') {
      g.master.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
      motor.onended = () => {
        void ctx.close()
      }
      motor.stop(ctx.currentTime + 0.05)
    } else if (ctx.state !== 'closed') void ctx.close()
  }
}
