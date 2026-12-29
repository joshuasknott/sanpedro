import { clamp, damp, distance, heading, turn } from '../math.ts'
import type { Point, Pose } from '../math.ts'
import type { Streets } from '../world/town.ts'
import type { Cue } from '../sound/events.ts'
import { createOverpass } from '../centro/overpass-walk.ts'
import { createCrossing } from '../landmarks/walk.ts'
import { drivewayExit, onDriveway } from '../azahar/departure.ts'
import { blockedGardenExit } from '../azahar/floor.ts'
import { GardenVisit } from '../azahar/visit.ts'
import { Courier, rounds } from './courier.ts'
import { findWalkRoute, walkInRange, localRange } from './walk-route.ts'
import { overChopo } from './paths/chopo.ts'
import { walk, type WalkPoint } from './paths/index.ts'
import { Collision } from './collision.ts'
import { createRaces, paints, spots } from './events.ts'
import type { Race } from './events.ts'
import { Vehicle } from './physics.ts'
import type { Input } from './physics.ts'
import { Navigator } from './route.ts'
import type { Direction, Route } from './route.ts'
import { Journal } from './save.ts'
import { decimal, locale, tr } from '../i18n.ts'
import { eventTitle, rivalLabel } from './labels.ts'
import type { Pace } from './pace.ts'
import { golfStars, Round } from '../links/round.ts'
import { Skimming, nearby, stations } from '../skim/round.ts'
import type { Sample } from '../links/lie.ts'
import { Duel } from './duel.ts'
import { Trial } from './trial.ts'
import { FinishReplay } from './replay.ts'
import type { Challenge } from './challenge.ts'

export type Destination = Point & { name?: string; area?: string; parking?: boolean; walkRadius?: number }

function pinRadius(pin: Destination) {
  return pin.parking ? 4.25 : (pin.walkRadius ?? 3)
}

export type Screen =
  | 'skim'
  | 'skimPause'
  | 'clubhouse'
  | 'golf'
  | 'golfPause'
  | 'scorecard'
  | 'start'
  | 'drive'
  | 'pause'
  | 'garage'
  | 'settings'
  | 'events'
  | 'map'
  | 'result'
  | 'replay'
  | 'courier'
  | 'receipt'
  | 'photo'
  | 'controls'
export interface Walker extends Pose {
  pitch: number
  speed: number
  steps: number
}
export interface Message {
  text: string
  detail: string
  life: number
  total: number
  split?: string
}
const gateTurnRange = 7
const home = { x: -1597, z: 1165, yaw: -2.94 }

export class Session {
  readonly streets: Streets
  readonly nav: Navigator
  readonly races: Race[]
  private pace: Record<string, Pace>
  readonly physics: Collision
  readonly garden: GardenVisit
  readonly overpass: ReturnType<typeof createOverpass>
  readonly crossing: ReturnType<typeof createCrossing>
  deck?: number
  readonly car: Vehicle
  readonly save = new Journal()
  readonly cues: Cue[] = []
  readonly walker: Walker = { x: 0, z: 0, yaw: 0, pitch: 0, speed: 0, steps: 0 }
  walking = false
  trial?: Trial
  challenge?: Challenge
  job?: Courier
  golf?: Round
  skim?: Skimming
  private readonly beaches: ReturnType<typeof stations>
  round = 0
  bestDelivery = false
  reward?: (typeof paints)[number]
  private retryChallenge?: Challenge
  readonly rounds: Route[]
  trip?: Route
  target?: number
  destination?: Destination
  gps = 0
  private indicating?: Direction
  private relayStart = 0
  headToHead = false
  selection = 0
  selectedSpot = 0
  screen: Screen = 'start'
  back: Screen = 'start'
  started = false
  time = 0
  relocation = 0
  message?: Message
  combo = 0
  chainTime = 0
  multiplier = 1
  banked = 0
  private departure?: ReturnType<typeof drivewayExit>
  private arrival?: { at: Point; notice?: Message }
  get nearBeach() {
    return this.target === 0 && !!this.arrival
  }
  get walkToPin() {
    return !!this.arrival && this.target === undefined && !!this.destination && !this.walking
  }
  // A marker dropped on the elevated footbridge is not on the road below it.
  private reachedPin(from: Point) {
    const goal = this.destination
    return (
      this.target === undefined &&
      !!goal &&
      distance(from, goal) <= 12 &&
      (!!goal.name || (this.crossing.deck(goal) === undefined && this.overpass.deck(goal) === undefined))
    )
  }
  private repath = 0
  private path?: WalkPoint[]
  private metresAfterTurn = 0
  private lastPlan?: Point
  private tick = 0
  private stalled = 0

  constructor(streets: Streets, pace: Record<string, Pace> = {}) {
    this.pace = pace
    this.beaches = stations(streets)
    this.streets = streets
    this.nav = new Navigator(streets)
    this.races = createRaces(this.nav)
    this.rounds = rounds.map((r) => this.nav.via([r.start, ...r.stops])!)
    this.physics = new Collision(streets)
    this.garden = new GardenVisit(this.physics.walls)
    this.overpass = createOverpass(streets.surface)
    this.physics.add(this.overpass.solids)
    this.crossing = createCrossing(streets.height)
    this.physics.add(this.crossing.solids)
    this.car = new Vehicle(this.physics)
    this.car.place(this.physics.spawn(home))
    if (paints[this.options.paint].need > this.points) this.options.paint = 0
  }

  get replay() {
    return this.screen === 'replay' ? this.trial?.replay : undefined
  }
  get sceneTime() {
    const replay = this.replay
    return replay ? this.time - replay.duration + replay.elapsed : this.time
  }
  get focus(): Pose {
    if (this.replay) return this.replay.car
    return this.skim?.site ?? this.golf?.focus ?? (this.walking ? this.walker : this.car)
  }
  get playing() {
    return (
      this.active ||
      this.screen === 'golf' ||
      this.screen === 'skim' ||
      (this.screen === 'replay' && !this.replay?.paused)
    )
  }
  get options() {
    return this.save.options
  }
  get points() {
    return this.save.points(this.races)
  }
  private earnedPaint(added: number) {
    const stars = this.points
    return paints.findLast((p) => p.need > stars - added && p.need <= stars)
  }
  get wins() {
    let count = 0
    for (const event of this.races) if (this.save.wins[event.id]) count++
    return count
  }
  get champion() {
    return this.wins === this.races.length
  }
  get livery() {
    return !!paints[this.options.paint].stripes || (this.options.racingStripes && this.champion)
  }
  get currentRace() {
    return this.trial ? this.races.indexOf(this.trial.event) : this.selection
  }
  get currentRound() {
    return this.job ? rounds.indexOf(this.job.round) : this.round
  }
  restart() {
    if (this.trial) this.startRace(this.currentRace, !!this.trial.duel, this.retryChallenge)
    else if (this.job) this.deliver(this.currentRound)
  }
  get progress() {
    return this.trial?.progress ?? this.gps
  }
  get guide() {
    return this.trial?.route ?? this.trip
  }
  // The clock freezes with gameplay. Both the instrument panel and the
  // exterior lamps share this pulse, including on slow displays.
  get signal() {
    if (!this.trip || !this.indicating || (this.time - this.relayStart) % 0.74 >= 0.37) return 0
    return this.indicating.signal
  }
  private signalJunction(error: number) {
    const s = this.gps
    let next = this.trip!.turns.find((t) => (t.exit ?? t.s) + 4 > s)
    if (next?.signal && this.car.speed >= -0.1 && this.car.gear > 0 && error < 9) {
      const left = (next.exit ?? next.s) - s
      // Keep the flasher running as the driver slows for the turn. Waiting
      // until the last part of a roundabout avoids indicating an earlier exit.
      const lead = next.circle ? 12 : clamp(2.7 * this.car.speed + 5, 17, 46)
      if (
        s < (next.indicateFrom ?? 0) ||
        (left > lead && (next !== this.indicating || left > 50)) ||
        this.turnBackTarget
      )
        next = undefined
    } else next = undefined
    if (this.indicating !== next) this.relayStart = this.time
    this.indicating = next
  }
  get turnBackTarget() {
    const route = this.guide
    if (!route || (this.trip && this.departure) || (this.trial && this.car.speed <= 2)) return
    // On a new route, drivers need to know which way to set off before
    // accelerating. A short lookahead alone can cross a hairpin.
    const ahead = route.at(this.progress + 5)
    if (
      Math.abs(turn(ahead.yaw - this.car.yaw)) > 2.26 &&
      Math.abs(turn(route.at(this.progress).yaw - this.car.yaw)) > 2.26
    )
      return route.at(this.progress + 17)
  }
  get active() {
    return this.screen === 'drive'
  }
  get parkedPin(): Destination {
    const c = this.car
    return {
      x: c.x,
      z: c.z,
      name: tr('Parked car', 'Coche aparcado'),
      area: this.streets.district(c),
      parking: true,
    }
  }
  get carInReach() {
    const w = this.walker
    return (
      distance(w, this.car) <= 4.8 && (this.deck === undefined || this.deck - this.streets.surface(w.x, w.z) < 0.75)
    )
  }
  get returnToCar() {
    return this.walking && !!this.destination && !this.path
  }
  get trail() {
    return this.walking && this.destination ? this.path : this.beachPath
  }
  get beachPath() {
    return this.target === 0 && (this.nearBeach || this.walking) ? walk : undefined
  }
  say(text: string, detail = '', seconds = 3) {
    this.message = { text, detail, life: seconds, total: seconds }
  }
  saySplit(rival: string, gap: number) {
    this.message = {
      text: (gap < 0 ? '−' : '+') + decimal(Math.abs(gap), 2) + ' s',
      detail: tr(rival + ' split', 'Parcial · ' + rivalLabel(rival)),
      split: rival,
      life: 1.5,
      total: 1.5,
    }
  }
  open(screen: Screen) {
    if (
      this.screen === 'drive' ||
      this.screen === 'start' ||
      this.screen === 'pause' ||
      this.screen === 'result' ||
      this.screen === 'receipt'
    ) {
      this.back = this.screen === 'drive' ? 'drive' : this.screen
    }
    this.screen = screen
  }

  resetCar(point: Pose, refill = true) {
    this.placeCar(this.physics.spawn(point), refill)
  }

  private placeCar(point: Pose, refill: boolean) {
    this.walking = false
    this.deck = undefined
    this.car.place(point, !refill)
    this.combo = 0
    this.multiplier = 1
    this.chainTime = 0
    this.relocation++
    this.stalled = 0
    this.message = undefined
  }

  get skimSpot() {
    return this.active && this.walking && !this.trial && !this.job ? nearby(this.beaches, this.walker) : undefined
  }
  startSkimming() {
    const spot = this.skimSpot
    if (!spot) return
    this.skim = new Skimming(spot, this.streets, this.cues)
    this.walker.speed = 0
    this.message = undefined
    this.screen = 'skim'
  }
  leaveBeachGame() {
    if (!this.skim) return
    this.skim = undefined
    this.screen = 'drive'
  }

  teeOff(sample: Sample) {
    this.title()
    this.reward = undefined
    this.golf = new Round(sample, this.cues)
    this.walking = true
    this.started = true
    this.screen = 'clubhouse'
  }

  title() {
    this.skim = undefined
    this.golf = undefined
    this.job = this.trial = this.trip = this.destination = this.target = undefined
    this.arrival = undefined
    this.deck = undefined
    this.walking = this.started = false
    this.screen = 'start'
    this.car.place({ x: -1180, z: 1850, yaw: -0.07 })
    this.relocation++
  }

  roam(spot?: number) {
    const first = !this.started
    this.started = true
    this.screen = 'drive'
    this.job = this.trial = undefined
    this.trip = this.destination = this.target = undefined
    this.arrival = undefined
    if (spot !== undefined) {
      this.resetCar(spots[spot].car)
      this.navigate(spot)
    } else if (first) {
      this.resetCar(home)
      this.navigate(0)
      this.say(
        'Guadalmina Baja',
        tr('Follow the coastal route or take any turn', 'Sigue la ruta a la playa o explora a tu aire'),
        4.5,
      )
    } else {
      this.say(tr('Free drive', 'Paseo libre'), tr('Pick a destination on the map', 'Elige un destino en el mapa'))
    }
  }

  navigate(index?: number, point?: Destination) {
    this.job = this.trial = undefined
    this.target = index
    this.destination = index !== undefined ? spots[index] : point
    this.started = true
    this.gps = 0
    this.arrival = undefined
    this.screen = 'drive'
    this.recalculate()
    if (this.returnToCar)
      this.say(
        tr('No walking route', 'Sin ruta a pie'),
        tr('Return to the car for directions', 'Vuelve al coche para ver la ruta'),
        4,
      )
    else if (this.destination)
      this.say(this.destination.name || tr('Pin dropped', 'Punto marcado'), tr('Route set', 'Ruta trazada'))
  }

  private planWalk() {
    this.repath = 1.4
    this.lastPlan = { x: this.walker.x, z: this.walker.z }
    this.path = this.destination
      ? findWalkRoute(
          this.physics,
          this.walker,
          this.car,
          this.destination,
          this.target === undefined ? pinRadius(this.destination) : spots[this.target].radius,
          this.beachPath,
          { crossing: this.crossing, overpass: this.overpass, deck: this.deck, garden: this.garden },
        )
      : undefined
    // Only the current leg changes as the player walks. The straight-line
    // lengths of the later legs are fixed until the route is replaced.
    this.metresAfterTurn = 0
    if (this.path)
      for (let i = 2; i < this.path.length; i++) this.metresAfterTurn += distance(this.path[i - 1], this.path[i])
  }

  private walkingDirections() {
    const w = this.walker,
      path = this.path,
      goal = this.destination
    if (!goal) return
    // An unnamed pin on the footbridge is above the road below it.
    if (
      this.target === undefined &&
      (goal.parking ? this.carInReach : distance(w, goal) <= pinRadius(goal)) &&
      (goal.name ||
        (this.deck !== undefined && (!path || path.length <= 2)) ||
        (this.crossing.deck(goal) === undefined && this.overpass.deck(goal) === undefined))
    ) {
      this.destination = this.path = this.arrival = undefined
      this.say(tr('Destination reached', 'Has llegado'))
      return
    }
    if (!path || path.length < 2) {
      if (
        this.repath <= 0 &&
        (!this.lastPlan ||
          distance(w, this.lastPlan) > 12 ||
          (distance(w, goal) <= localRange && distance(this.lastPlan, goal) > localRange)) &&
        walkInRange(w, goal)
      )
        this.planWalk()
      return
    }
    let i = 1
    while (
      i < path.length - 1 &&
      distance(w, path[i]) <
        (path[i].precise ? 0.26 : path[i].raised || overChopo(path[i].x, path[i].z) ? 0.48 : 1.65)
    )
      i++
    // Retain only the current leg and what remains ahead. This keeps the map
    // and the arrows from sending the player back through earlier turns.
    if (i > 1) {
      for (let j = 2; j <= i; j++) this.metresAfterTurn -= distance(path[j - 1], path[j])
      this.path = path.slice(i - 1)
    }
    if (this.repath > 0) return
    const a = path[i - 1],
      b = path[i],
      dx = b.x - a.x,
      dz = b.z - a.z
    const f = clamp(((w.x - a.x) * dx + (w.z - a.z) * dz) / (dx * dx + dz * dz || 1))
    if (Math.hypot(w.x - a.x - f * dx, w.z - a.z - f * dz) > 5 || (f >= 1 && i < path.length - 1)) this.planWalk()
  }

  // Once we hand off to a walk, let the driver find a parking space.
  // The beach postcard is 116 m from the access lane. Measure departure
  // from the lane and keep the handoff while moving closer to the marker.
  private parkedNearApproach() {
    if (!this.arrival || !this.destination) return false
    const { at } = this.arrival
    return (
      distance(this.car, at) <= 36 || distance(this.car, this.destination) + 10 < distance(at, this.destination)
    )
  }

  private recalculate() {
    this.departure = undefined
    this.path = undefined
    if (!this.walking && this.destination?.parking) this.destination = undefined
    if (this.walking) {
      this.trip = undefined
      this.planWalk()
      return
    }
    this.gps = 0
    this.indicating = undefined
    this.repath = 2.3
    const goal = this.target === 0 ? walk[0] : this.destination
    // Test proximity before routing. Just beyond a one-way road's
    // endpoint the shortest legal drive can be a loop of several blocks.
    this.trip = undefined
    if (this.parkedNearApproach()) {
      return
    }
    this.arrival = undefined
    if (!goal) return
    if (!this.job) {
      if (this.reachedPin(this.car)) return
      const at = this.streets.nearest(goal.x, goal.z, false, true)
      if (at && distance(this.car, at) < 21 && !this.reachedPin(at)) {
        this.arrival = { at }
        return
      }
      this.departure = drivewayExit(this.garden, this.car, goal)
    }
    this.trip = this.nav.via([this.departure ?? this.car, goal])
    if (this.trip && this.trip.length < 9) this.trip = undefined
  }

  deliver(index = this.round) {
    this.round = index
    this.started = true
    this.screen = 'drive'
    this.trial = this.trip = this.target = undefined
    this.arrival = undefined
    this.reward = undefined
    this.bestDelivery = false
    this.physics.moving.length = 0
    const job = (this.job = new Courier(rounds[index]))
    this.resetCar(job.round.start)
    this.destination = job.target
    this.recalculate()
    this.cues.push('go')
    this.say(
      eventTitle(job.round),
      tr('Stop at each marker. Protect the cargo.', 'Para en cada punto. Cuida la carga.'),
      4.5,
    )
  }

  private delivery(dt: number) {
    const job = this.job!
    const action = job.update(dt, this.car)
    if (action === 'impact')
      this.say(tr('Cargo damaged', 'Carga dañada'), job.condition + tr('% intact', '% intacto'), 1.7)
    if (action === 'delivery') {
      this.cues.push('collect')
      this.destination = job.target
      this.recalculate()
      this.say(
        tr('Delivered  +', 'Entrega  +') + job.lastAward.toLocaleString(locale()),
        tr('Next stop · ', 'Próxima parada · ') + job.target.name,
        2.6,
      )
    } else if (action === 'timeout' || action === 'finish') {
      if (action === 'finish') this.bankSlide()
      this.message = undefined
      this.screen = 'receipt'
      this.cues.push(action === 'finish' ? 'finish' : 'tick')
      if (job.rating)
        this.save.persist(() => {
          const id = job.round.id,
            best = this.save.deliveries[id]
          this.bestDelivery = !best || job.score > best.score
          const added = Math.max(0, job.rating - (best?.rating ?? 0))
          if (!this.bestDelivery && !added) return false
          this.save.deliveries[id] = {
            score: Math.max(best?.score ?? 0, job.score),
            rating: Math.max(best?.rating ?? 0, job.rating),
          }
          this.reward = this.earnedPaint(added)
          return true
        })
    }
  }

  dismissChallenge() {
    const pending = this.challenge,
      active = this.retryChallenge
    this.challenge = undefined
    // A different link can arrive mid-run, even on the same course.
    if (
      !active ||
      !pending ||
      pending.id !== active.id ||
      pending.splits.length !== active.splits.length ||
      pending.splits.some((t, i) => t !== active.splits[i])
    )
      return
    this.retryChallenge = undefined
    if (this.trial?.challenge && !this.trial.finished) {
      this.trial.challenge = undefined
      this.trial.chooseRival(this.save)
      if (this.message?.split === 'Challenge') this.message = undefined
    }
  }

  race(index = this.selection, duel = false) {
    this.startRace(index, duel, this.challenge)
  }

  private startRace(index: number, duel: boolean, challenge?: Challenge) {
    // Leave a newly received link selected for the next visit to Race events.
    if (!this.challenge || this.challenge === challenge) {
      this.headToHead = duel
      this.selection = index
    }
    this.job = undefined
    this.started = true
    this.screen = 'drive'
    this.trip = this.destination = this.target = undefined
    this.arrival = undefined
    const event = this.races[index]
    this.reward = undefined
    this.trial = new Trial(event, this.save, this.pace[event.id], duel ? undefined : challenge)
    this.trial.replay = new FinishReplay(this.physics, duel)
    this.retryChallenge = this.trial.challenge
    this.physics.moving.length = 0
    this.resetCar(event.route.at(0, 1))
    if (duel) {
      this.trial.duel = new Duel(event, this.pace[event.id], this.car, this.physics)
      this.trial.chooseRival(this.save)
    }
    this.cues.push('tick')
  }

  watchFinish() {
    if (this.screen !== 'result' || !this.trial?.finished || !this.trial.replay?.available) return
    this.trial.replay.start()
    this.relocation++
    this.screen = 'replay'
  }

  seekReplay(frame: number) {
    // A scrub is a cut. Don't smear the old camera or draw skids between the two frames.
    if (this.replay?.seek(frame)) this.relocation++
  }

  toggleReplay() {
    const r = this.replay
    if (!r) return
    if (r.paused && r.frame === r.lastFrame) this.seekReplay(0)
    r.paused = !r.paused
  }

  endReplay() {
    if (this.screen !== 'replay') return
    this.screen = 'result'
    this.relocation++
  }

  rescue() {
    if (this.walking) {
      this.walking = false
      this.deck = undefined
      this.relocation++
      this.recalculate()
      this.say(tr('Back at the car', 'De vuelta al coche'))
      return
    }
    const race = this.trial
    if (race && !race.finished) {
      if (race.time < 0) return
      if (race.duel) {
        this.placeCar(race.duel.rejoin(race.last), false)
      } else {
        this.resetCar(race.route.at(Math.min(race.last + 1, race.route.length - 1), 1), false)
      }
      race.replay?.clear()
      race.progress = race.last
      race.perfect = false
      this.say(tr('Back on course', 'De nuevo en carrera'))
    } else {
      this.resetCar(this.car, false)
      this.recalculate()
      this.say(tr('Back on the road', 'De vuelta a la carretera'))
    }
  }

  exitOrEnter() {
    if (this.job) {
      this.say(
        tr('Courier run', 'Reparto en curso'),
        tr('Stay in the car until the last delivery', 'No bajes del coche hasta la última entrega'),
      )
      return
    }
    if (this.trial) {
      this.say(
        this.trial.duel ? tr('Head-to-head', 'Duelo') : tr('Time trial', 'Contrarreloj'),
        tr('Finish the run or switch to free drive', 'Termina la carrera o pasa al modo libre'),
      )
      return
    }
    const p = this.car,
      w = this.walker
    if (this.walking) {
      if (!this.carInReach) {
        this.say(
          tr('Car out of reach', 'El coche está lejos'),
          tr('Use reset to return to the car', 'Usa Reiniciar para volver al coche'),
        )
        return
      }
      if (this.returnToCar || this.message?.text === tr('On foot', 'A pie')) this.message = undefined
      this.walking = false
      this.deck = undefined
      this.recalculate()
    } else {
      if (Math.abs(p.speed) > 3) {
        this.say(tr('Slow down to get out', 'Frena para bajarte'))
        return
      }
      let clear = false
      for (const right of [-1.7, 1.7, -2.3, 2.3, 0]) {
        const back = right ? 0 : 3
        const x = p.x + Math.cos(p.yaw) * right + Math.sin(p.yaw) * back
        const z = p.z - Math.sin(p.yaw) * right + Math.cos(p.yaw) * back
        if (this.physics.test(x, z, 0.35) || this.streets.inBuilding(x, z) || blockedGardenExit(x, z)) continue
        w.x = x
        w.z = z
        w.speed = 0
        w.yaw = p.yaw
        w.pitch = 0
        p.place(p, true)
        clear = true
        break
      }
      if (!clear) {
        this.say(tr('No room to open the door', 'No hay sitio para abrir la puerta'))
        return
      }
      this.bankSlide()
      this.walking = true
      this.deck = undefined
      this.trip = undefined
      this.planWalk()
      const path = this.path?.find((point) => distance(point, w) > 3)
      if (path) {
        w.yaw = heading(path.x - w.x, path.z - w.z)
        w.pitch = -0.11
      }
      if (this.returnToCar)
        this.say(
          tr('On foot', 'A pie'),
          tr('No walking route · Drive closer to the marker', 'Sin ruta a pie · Acércate más en coche'),
        )
      else
        this.say(
          tr('On foot', 'A pie'),
          path ? tr('Follow the arrows', 'Sigue las flechas') : tr('Explore the neighbourhood', 'Explora la zona'),
        )
    }
    this.relocation++
    this.cues.push('door')
  }

  private stepOnFoot(dt: number, input: Input) {
    const w = this.walker,
      c = this.car
    const prior = { x: w.x, z: w.z }
    w.yaw = turn(w.yaw + input.steer * dt * 2.12)
    w.speed = damp(w.speed, (input.gas - input.brake) * (input.boost ? 5.6 : 2.3), 11.5, dt)
    w.steps += Math.abs(w.speed) * dt * 3.07
    w.x -= Math.sin(w.yaw) * w.speed * dt
    w.z -= Math.cos(w.yaw) * w.speed * dt
    const floor = this.deck ?? this.streets.surface(prior.x, prior.z)
    this.deck = this.overpass.step(prior, w, floor) ?? this.crossing.step(prior, w, floor)
    if (this.deck !== undefined) return
    for (let pass = 0; pass < 3; pass++) {
      const hit = this.physics.test(w.x, w.z, 0.31)
      if (!hit) break
      w.x += hit.nx * hit.depth
      w.z += hit.nz * hit.depth
    }
    const x = w.x - c.x,
      z = w.z - c.z
    const s = Math.sin(c.yaw),
      co = Math.cos(c.yaw)
    const a = clamp(x * s + z * co, -1.3, 1.3)
    const dx = x - s * a,
      dz = z - co * a
    const d = Math.hypot(dx, dz)
    if (d < 1.21 && d > 0) {
      w.x += dx * (1.21 / d - 1)
      w.z += dz * (1.21 / d - 1)
    }
  }

  private pickups() {
    const p = this.focus
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i]
      if (distance(p, spot) > spot.radius) continue
      if (this.target === i) {
        this.target = this.trip = this.destination = undefined
        this.arrival = undefined
        this.say(spot.name, tr('Destination reached', 'Has llegado'))
      }
      if (this.save.found.has(i)) continue
      this.save.persist(() => {
        if (this.save.found.has(i)) return false
        this.save.found.add(i)
        this.selectedSpot = i
        this.cues.push('collect')
        const paint = this.earnedPaint(1)
        this.say(
          spot.name,
          paint
            ? tr(paint.name + ' paint unlocked', 'Color desbloqueado · ' + paint.name)
            : tr('Postcard ', 'Postal ') +
                this.save.found.size +
                ' / ' +
                spots.length +
                tr(' · View on map', ' · Ver en el mapa'),
          3.6,
        )
        return true
      })
    }
  }

  private guidance(dt: number) {
    this.repath -= dt
    if (this.walking) {
      this.walkingDirections()
      return
    }
    // A close pin may have no retained route, or the driver may have
    // reached the marker from a different direction after the road ended.
    if (!this.trip && !this.job && this.reachedPin(this.car)) {
      this.destination = this.arrival = undefined
      this.say(tr('Destination reached', 'Has llegado'))
      return
    }
    if (this.arrival && this.destination) {
      if (this.parkedNearApproach()) return
      if (this.message === this.arrival.notice) this.message = undefined
      this.recalculate()
      return
    }
    if (this.trip) {
      if (this.departure) {
        // Do not snap to the nearer, opposite street partway along the drive.
        if (onDriveway(this.car) || (this.car.edge > 0 && distance(this.car, this.trip.points[0]) < gateTurnRange))
          return
        this.recalculate()
        return
      }
      const near = this.trip.closest(this.car, Math.max(0, this.gps - 60), this.gps + 100)
      this.gps = near.s
      this.signalJunction(near.distance)
      const left = this.trip.length - near.s
      if (near.distance > 30 && this.repath <= 0) this.recalculate()
      else if (left < 12 && near.distance < 17 && !this.job) {
        const at = this.trip.at(this.trip.length)
        // Finishing navigation to the road is not enough to reach a pin
        // in a pedestrian street. Leave the last few metres of an ordinary
        // road route active until the vehicle enters the arrival radius.
        if (this.reachedPin(at) && !this.reachedPin(this.car)) return
        this.trip = undefined
        if (this.target === 0) {
          this.say(
            tr('Beach access', 'Acceso a la playa'),
            tr('Stop and step out to follow the track', 'Para y baja del coche para seguir el sendero'),
            6,
          )
        } else if (this.reachedPin(this.car)) {
          this.destination = undefined
          this.say(tr('Destination reached', 'Has llegado'))
        } else
          this.say(
            tr('End of the road', 'Fin de la carretera'),
            this.target === undefined
              ? tr('Get out and walk to the marker', 'Baja y ve a pie hasta la marca')
              : tr('Walk to the marker to find the postcard', 'Ve a pie hasta la marca para conseguir la postal'),
            5,
          )
        if (this.destination) this.arrival = { at, notice: this.message }
      }
    }
    if (
      this.destination &&
      !this.walking &&
      !this.trip &&
      this.repath <= 0 &&
      distance(this.car, this.destination) > (this.job ? 14 : 260)
    ) {
      this.recalculate()
    }
  }

  private bankSlide() {
    if (this.combo <= 0) return
    this.chainTime = 0
    this.banked = Math.floor(this.combo)
    if (this.banked > this.save.bestSlide)
      this.save.persist(() => {
        if (this.banked <= this.save.bestSlide) return false
        this.save.bestSlide = this.banked
        if (this.banked >= 50)
          this.say(tr('New drift best', 'Récord de derrape'), this.banked.toLocaleString(locale()) + ' pts', 2.2)
        return true
      })
    this.combo = 0
    this.multiplier = 1
  }

  private scoring(dt: number) {
    const c = this.car
    if (c.impact > 0) {
      this.combo = 0
      this.chainTime = 0
      this.multiplier = 1
      this.cues.push('crash')
      if (this.trial) {
        this.trial.hits++
        this.trial.perfect = false
      }
    } else if (c.slip > 0.25 && Math.abs(c.side) > 1.5 && c.speed > 4 && !c.offroad) {
      this.chainTime = 1.8
      this.combo += dt * c.slip * c.speed * 11 * this.multiplier
      this.multiplier = Math.min(5, 1 + Math.floor(this.combo / 420))
    } else if (this.chainTime > 0) {
      this.chainTime -= dt
      if (this.chainTime <= 0) this.bankSlide()
    }
  }

  step(dt: number, input: Input) {
    if (!this.playing) return
    if (this.screen === 'replay') {
      if (!this.replay?.advance()) this.endReplay()
      return
    }
    this.time += dt
    if (this.skim) {
      const s = this.skim,
        before = s.phase
      s.step(dt, this.time, input)
      if (before === 'flight' && s.phase === 'result' && s.flight)
        s.best = this.save.saveThrow(s.flight.count, s.flight.range)
      return
    }
    if (this.golf) {
      const r = this.golf
      const before = r.index,
        phase = r.phase
      r.step(dt, input)
      if (r.index !== before) this.relocation++
      if (phase !== 'score' && r.phase === 'score' && r.final)
        this.save.persist(() => {
          if (this.save.golf && r.total >= this.save.golf) return false
          const added = golfStars(r.total) - golfStars(this.save.golf)
          this.save.golf = r.total
          r.best = true
          this.reward = this.earnedPaint(added)
          return true
        })
      if (r.phase === 'complete') this.screen = 'scorecard'
      return
    }
    if (this.message && (this.message.life -= dt) <= 0) this.message = undefined
    this.garden.step(dt, this.walking ? this.walker : undefined, this.car)
    if (this.walking) this.stepOnFoot(dt, input)
    else if (!this.trial || this.trial.time >= 0) {
      this.car.step(dt, input, this.options.steering)
      const race = this.trial
      race?.duel?.step(dt, race.time + dt, this.car, race.progress)
      this.scoring(dt)
      const c = this.car
      this.stalled = Math.abs(c.speed) < 1 && (input.gas || input.brake) ? this.stalled + dt : 0
      if (this.stalled > 4) {
        this.say(
          tr('Stuck?', '¿No puedes salir?'),
          tr('Use reset to rejoin the road', 'Usa Reiniciar para volver a la carretera'),
        )
        this.stalled = 0
      }
    }
    if (this.trial) {
      const race = this.trial
      const sound = race.update(dt, this.car, this.save)
      if (race.time >= 0) race.replay?.record(this.car, race.duel?.rival)
      if (sound) {
        this.cues.push(sound)
        if (sound === 'finish') {
          this.reward = this.earnedPaint(race.starsEarned)
          this.bankSlide()
          this.screen = 'result'
          this.message = undefined
        }
        if (sound === 'gate' && Math.abs(this.trial.gap) > 0.01) {
          this.saySplit(this.trial.rivalName, this.trial.gap)
        }
      }
    } else {
      this.guidance(dt)
      if (this.job) this.delivery(dt)
      else if (++this.tick % 12 === 0) this.pickups()
    }
  }

  get instruction() {
    if (this.returnToCar) {
      const p = this.walker,
        c = this.car
      return {
        text: tr('Return to car', 'Vuelve al coche'),
        metres: distance(p, c),
        angle: turn(heading(c.x - p.x, c.z - p.z) - p.yaw),
        circle: false,
      }
    }
    if (this.trip && this.departure) {
      const gate = this.departure
      // At the opening, point along the first lane so the driver sees which way to turn.
      const aim = distance(this.car, this.trip.points[0]) < gateTurnRange ? this.trip.at(6) : gate
      const label = gate.east ? tr('East gate', 'Salida este') : tr('West gate', 'Salida oeste')
      return {
        text: 'road' in aim ? aim.road.name : label,
        metres: distance(this.car, aim),
        angle: turn(heading(aim.x - this.car.x, aim.z - this.car.z) - this.car.yaw),
        circle: false,
      }
    }
    if (this.job && (!this.trip || this.trip.length - this.gps < 32)) {
      const p = this.car,
        d = this.job.target
      return {
        text: d.name,
        metres: distance(p, d),
        angle: turn(heading(d.x - p.x, d.z - p.z) - p.yaw),
        circle: false,
      }
    }
    if (!this.trial && !this.trip && this.destination) {
      const p = this.focus,
        path = this.trail,
        d = path?.[1] ?? this.destination
      const remaining = distance(p, d) + (this.walking && path ? Math.max(0, this.metresAfterTurn) : 0)
      return {
        text: this.destination.name || tr('Map pin', 'Punto del mapa'),
        metres: remaining,
        angle: turn(heading(d.x - p.x, d.z - p.z) - p.yaw),
        circle: false,
      }
    }
    const route = this.guide
    if (!route) return
    const s = this.progress
    const target = route.turns.find((t) => (t.exit !== undefined ? s < t.exit : t.s > s - 3))
    if (target?.exit !== undefined && s >= target.s) {
      return {
        text: target.name || tr('Exit roundabout', 'Sal de la rotonda'),
        angle: target.delta,
        metres: target.exit - s,
        circle: true,
        exiting: true,
      }
    }
    return target
      ? {
          text: target.name || (target.circle ? tr('Roundabout', 'Rotonda') : tr('Next turn', 'Próximo giro')),
          angle: target.delta,
          metres: Math.max(0, target.s - s),
          circle: target.circle,
        }
      : {
          text: this.trial
            ? tr('Finish', 'Meta')
            : this.job
              ? this.job.target.name
              : this.destination?.name || tr('Map pin', 'Punto del mapa'),
          metres: route.length - s,
          angle: 0,
          circle: false,
        }
  }
}
