import { clamp, distance, turn } from '../math.ts'
import { walkingTurn } from '../game/paths/turns.ts'
import { deliveryRadius } from '../game/courier.ts'
import { formatTime, metres } from '../game/events.ts'
import { spotNote } from '../game/labels.ts'
import { language, locale, tr } from '../i18n.ts'
import type { Session } from '../game/session.ts'
import type { Cartography } from './cartography.ts'
import { icon } from './icons.ts'
import type { Icon } from './icons.ts'

export const tool = (id: string, shape: Icon, name: string, shortcut = '') => {
  const text = name + (shortcut ? ' (' + shortcut + ')' : '')
  return (
    '<button type="button" class="tool" data-act="' +
    id +
    '" aria-label="' +
    text +
    '" title="' +
    text +
    '">' +
    icon(shape) +
    '</button>'
  )
}

const labels = {
  map: () => tr('Map', 'Mapa') + ' (M)',
  camera: () => tr('Change camera', 'Cambiar cámara') + ' (C)',
  photo: () => tr('Photo mode', 'Modo foto') + ' (V)',
  pause: () => tr('Pause', 'Pausa') + ' (Esc)',
  mapButton: () => tr('Open map', 'Abrir mapa'),
  walk: () => tr('Get out or get in', 'Bajar o subir al coche'),
  reset: (walking = false) =>
    walking ? tr('Return to car', 'Volver al coche') : tr('Return to road', 'Volver a la carretera'),
  KeyA: () => tr('Steer left', 'Girar a la izquierda'),
  KeyD: () => tr('Steer right', 'Girar a la derecha'),
  Space: () => tr('Handbrake', 'Freno de mano'),
  ShiftLeft: (walking = false) => (walking ? tr('Run', 'Correr') : tr('Boost', 'Turbo')),
  KeyS: (walking = false) =>
    walking ? tr('Move back', 'Retroceder') : tr('Brake or reverse', 'Frenar o dar marcha atrás'),
  KeyW: (walking = false) => (walking ? tr('Move forward', 'Avanzar') : tr('Accelerate', 'Acelerar')),
}
const hudTool = (id: keyof typeof labels, shape: Icon) => tool(id, shape, labels[id]())
const touch = (key: keyof typeof labels, shape: Icon) =>
  '<button type="button" data-key="' +
  key +
  '" aria-label="' +
  labels[key]() +
  '" tabindex="-1">' +
  icon(shape, 29) +
  '</button>'

export const hudMarkup = `
<div id="nav" class="hudPanel">
  <div id="direction">${icon('arrow', 36)}</div><div><strong id="turnDist"></strong><span id="turnName"></span></div>
</div>
<div id="trialPanel" class="hudPanel">
  <div><b id="clock"></b><span id="laps"></span></div><div class="bar"><i id="progress"></i></div>
</div>
<div id="drop"><b id="dropTitle"></b><div class="bar"><i id="handoff"></i></div></div>
<div class="hudTools">
  ${hudTool('map', 'map')}${hudTool('camera', 'eye')}${hudTool('photo', 'camera')}${hudTool('pause', 'pause')}
</div>
<div id="center"><div id="countdown"></div><div id="drift"></div><div id="notice"><b></b><span></span></div></div>
<div id="radar">
  <button data-act="map" id="mapButton" aria-label="${labels.mapButton()}"><canvas id="minimap" width="384" height="384"></canvas></button>
  <div class="street"><b id="street"></b><span id="district"></span></div>
</div>
<div id="dial">
  <div class="speed"><i id="gear"></i><strong id="speed">0</strong><small id="units">KM/H</small></div>
  <svg viewBox="0 0 240 15" preserveAspectRatio="none" id="tach" aria-hidden="true"></svg>
  <div class="fuel">${icon('bolt', 17)}<div class="bar"><i id="fuel"></i></div></div>
</div>
<div id="hint"></div>
<div id="beachTools" hidden>
  <button id="skimPrompt" data-act="skim"><kbd id="skimKey"></kbd><span id="skimLabel"></span></button>
  <button id="beachReturn" data-act="reset"><kbd id="returnKey"></kbd><span id="returnLabel"></span></button>
</div>
<div id="touch">
  <div class="pad leftPad">${touch('KeyA', 'left')}${touch('KeyD', 'right')}</div>
  <div class="pad rightPad">${touch('Space', 'brake')}${touch('ShiftLeft', 'bolt')}${touch('KeyS', 'brake')}${touch('KeyW', 'pedal')}</div>
  <div class="pad middlePad">${hudTool('walk', 'walk')}${hudTool('reset', 'reset')}</div>
</div>
`

export function languageButton() {
  const name = tr('Español', 'English')
  return `<button type="button" class="tool language" data-act="language" title="${name}" aria-label="${name}">${tr('ES', 'EN')}</button>`
}

export class Hud {
  private game: Session
  private map: Cartography
  private dom: Record<string, HTMLElement> = {}
  private prev = new Map<string, string>()
  private lastMini = -1
  private lastRelocation = -1
  private lastRoute?: Session['guide'] | Session['destination']
  private lastTach = -1
  private tutorial = 0
  private controls = ''
  private manual = ''
  private boostHint = ''
  private walkHint = ''
  private points!: Intl.NumberFormat
  private lastRoad = ''
  private curve = ''
  readonly root: HTMLElement

  constructor(root: HTMLElement, game: Session, map: Cartography) {
    root.innerHTML = hudMarkup
    this.root = root
    this.game = game
    this.map = map
    root.querySelectorAll<HTMLElement>('[id]').forEach((el) => (this.dom[el.id] = el))
    this.dom.tach.innerHTML = Array.from(
      { length: 28 },
      (_, i) =>
        '<path d="M' +
        i * 8.45 +
        ' 14l4-13h6l-4 13z" fill="' +
        (i >= 24 ? '#ff552b' : i >= 21 ? '#ffd473' : '#fff') +
        '" />',
    ).join('')
    this.refreshLanguage()
  }
  private refreshLabels() {
    // Keep the original buttons and their pointer handlers when switching languages.
    for (const button of this.root.querySelectorAll('button')) {
      const key = button.id || button.dataset.key || button.dataset.act
      if (!key || !(key in labels)) continue
      const label = labels[key as keyof typeof labels](this.game.walking)
      button.setAttribute('aria-label', label)
      if (button.hasAttribute('title')) button.title = label
    }
  }
  refreshLanguage() {
    this.refreshLabels()
    this.points = new Intl.NumberFormat(locale())
    this.boostHint = tr('Hold ', 'Mantén ') + icon('bolt', 14) + tr(' to boost', ' para usar el turbo')
    this.walkHint =
      tr('Hold pedal · Tap ', 'Mantén el pedal · Toca ') +
      icon('bolt', 14) +
      tr(' to walk/run', ' para andar/correr')
    this.controls = tr(
      '<kbd>WASD</kbd> Drive &nbsp; <kbd>Shift</kbd> Boost &nbsp; <kbd>C</kbd> Camera &nbsp; <kbd>E</kbd> Get out',
      '<kbd>WASD</kbd> Conducir &nbsp; <kbd>Shift</kbd> Turbo &nbsp; <kbd>C</kbd> Cámara &nbsp; <kbd>E</kbd> Bajar',
    )
    this.manual = tr(
      '<kbd>W S</kbd> Walk &nbsp; <kbd>A D</kbd> Turn &nbsp; <kbd>Shift</kbd> Run &nbsp; <kbd>C</kbd> Camera &nbsp; <kbd>R</kbd> Return',
      '<kbd>W S</kbd> Andar &nbsp; <kbd>A D</kbd> Girar &nbsp; <kbd>Shift</kbd> Correr &nbsp; <kbd>C</kbd> Cámara &nbsp; <kbd>R</kbd> Volver',
    )
  }
  private text(id: string, value: string) {
    if (this.prev.get(id) === value) return
    this.dom[id].textContent = value
    this.prev.set(id, value)
  }
  private show(id: string, visible: boolean) {
    if (this.dom[id].hidden === visible) this.dom[id].hidden = !visible
  }
  draw(dt: number, pad: boolean) {
    if (this.root.hidden) {
      this.lastMini = -1
      return
    }
    const g = this.game,
      d = this.dom,
      c = g.car,
      trial = g.trial,
      p = g.focus
    const touchMode = !pad && matchMedia('(pointer:coarse)').matches
    if (this.root.classList.contains('onFoot') !== g.walking) {
      this.root.classList.toggle('onFoot', g.walking)
      this.refreshLabels()
    }
    this.root.classList.toggle('inTrial', !!trial)
    this.root.classList.toggle('surge', c.boosting)
    // Throttle movement only. The first frame after travel or a route
    // change should already show the new position and guidance.
    const route = g.guide ?? g.destination
    const relocated = g.relocation !== this.lastRelocation
    if (relocated) this.lastRoad = ''
    if (relocated || route !== this.lastRoute || g.time - this.lastMini > 0.037 || g.time < this.lastMini) {
      this.map.mini(d.minimap as HTMLCanvasElement)
      this.lastMini = g.time
      this.lastRelocation = g.relocation
      this.lastRoute = route
    }
    const here = g.streets.nearest(p.x, p.z)
    const area = g.streets.district(p)
    const road = here && here.edge < 12 ? here.segment.road.name : ''
    if (road) this.lastRoad = road
    if (!here || here.edge > 20) this.lastRoad = ''
    this.text('street', this.lastRoad || area)
    this.text(
      'district',
      this.lastRoad ? area : g.walking ? tr('On foot', 'A pie') : tr('Free drive', 'Paseo libre'),
    )
    const mph = g.options.units === 'mph'
    this.text('speed', String(Math.round(Math.abs(c.speed) * (mph ? 2.23694 : 3.6))))
    this.text('units', mph ? 'MPH' : 'KM/H')
    this.text('gear', c.gear < 0 ? 'R' : Math.abs(c.speed) < 0.34 && c.throttle < 0.04 ? 'N' : String(c.gear))
    const tach = Math.round(clamp(c.rpm / 7200) * 28)
    if (tach !== this.lastTach) {
      this.lastTach = tach
      for (const [i, bar] of [...d.tach.children].entries()) bar.setAttribute('opacity', i < tach ? '1' : '.26')
    }
    d.fuel.style.transform = 'scaleX(' + c.fuel.toFixed(3) + ')'
    const instr = g.instruction
    this.show('nav', !!instr)
    if (instr) {
      const wrong = g.turnBackTarget
      const missed = !!trial && (trial.deviation > 22 || trial.progress > trial.next + 5)
      let angle = instr.angle
      if (wrong || missed) {
        const goal = trial?.route.at(trial.next) ?? wrong!
        angle = turn(Math.atan2(p.x - goal.x, p.z - goal.z) - p.yaw)
      }
      const bend = g.walking && g.trail ? walkingTurn(g.walker, g.trail) : undefined
      const circle = !!instr.circle && !missed && !wrong
      const variation = circle ? 'round' : 'line'
      if (this.curve !== variation) {
        d.direction.innerHTML = icon(circle ? 'circular' : 'arrow', 35)
        this.curve = variation
      }
      d.direction.style.transform = 'rotate(' + (circle ? 0 : -90 - (angle * 180) / Math.PI) + 'deg)'
      this.text(
        'turnName',
        missed
          ? tr('Return to checkpoint', 'Vuelve al control')
          : wrong
            ? tr('When safe', 'Cuando sea seguro')
            : bend
              ? (bend.left ? tr('Left in ', 'Izq. en ') : tr('Right in ', 'Dcha. en ')) + metres(bend.metres)
              : instr.text,
      )
      const exit = circle && instr.exiting ? tr('Exit ', 'Salida ') : ''
      this.text(
        'turnDist',
        wrong && !missed
          ? tr('U-turn', 'Da la vuelta')
          : exit + metres(missed ? distance(c, trial!.route.at(trial!.next)) : instr.metres),
      )
      d.nav.classList.toggle('warn', !!(wrong || missed))
    }
    const job = g.job
    this.show('trialPanel', !!trial || !!job)
    const arriving = job && distance(c, job.target) <= deliveryRadius
    this.show('drop', !!arriving)
    d.trialPanel.classList.toggle('urgent', !!job && job.remaining < 25)
    if (job) {
      this.text('clock', formatTime(Math.ceil(job.remaining), false))
      const condition = language === 'es' ? 'Carga al ' + job.condition + ' %' : job.condition + '% intact'
      this.text('laps', job.delivered + ' / ' + job.round.stops.length + ' · ' + condition)
      d.progress.style.transform = 'scaleX(' + clamp(job.remaining / job.round.limit).toFixed(4) + ')'
      if (arriving) {
        this.text(
          'dropTitle',
          job.hold > 0 ? tr('Delivering…', 'Entregando…') : tr('Stop to deliver', 'Detente para entregar'),
        )
        d.handoff.style.transform = 'scaleX(' + clamp(job.hold).toFixed(4) + ')'
      }
    }
    this.show('countdown', !!trial && trial.time < 0.84)
    if (trial) {
      this.text('clock', formatTime(Math.max(0, trial.time)))
      const duel = trial.duel
      const second = duel && (duel.finish > 0 || duel.progress > trial.progress + 0.3)
      const label = duel ? (second ? tr('2nd', '2.º') : tr('1st', '1.º')) + '  ·  ' : ''
      this.text('laps', label + trial.index + ' / ' + trial.event.gates.length + tr(' gates', ' controles'))
      d.progress.style.transform = 'scaleX(' + clamp(trial.progress / trial.route.length).toFixed(4) + ')'
      this.text('countdown', trial.time >= 0 ? tr('GO', '¡YA!') : String(Math.ceil(-trial.time)))
    }
    const drift = (c.slip > 0.1 && g.combo >= 10) || (g.chainTime > 0.12 && g.combo >= 40)
    const drafting = !drift && (trial?.duel?.draft ?? 0) > 0.2
    this.show('drift', drift || drafting)
    d.drift.classList.toggle('drafting', drafting)
    if (drafting) this.text('drift', tr('Slipstream', 'Rebufo'))
    else if (drift) {
      const combo = Math.floor(g.combo)
      const score = language === 'es' ? this.points.format(combo) : combo
      this.text('drift', tr('Drift  ', 'Derrape  ') + score + '  ×' + g.multiplier)
    }
    const msg = g.message
    this.show('notice', !!msg && !arriving)
    if (msg) {
      const notice = d.notice
      const title = notice.firstElementChild!,
        note = notice.lastElementChild!
      if (title.textContent !== msg.text) title.textContent = msg.text
      if (note.textContent !== msg.detail) note.textContent = msg.detail
      notice.style.opacity = String(Math.min(1, msg.life * 3.5))
    }
    if (!g.walking && !trial && Math.abs(c.speed) > 0.2) this.tutorial += dt
    let hint = ''
    const entryKey = pad ? 'X' : 'E'
    if (g.walking) {
      const walkingControls = pad
        ? tr('RT Walk · Left stick Turn · Hold RB to run', 'RT Andar · Stick izq. Girar · Mantén RB para correr')
        : touchMode
          ? this.walkHint
          : this.manual
      if (msg?.text === tr('On foot', 'A pie')) hint = walkingControls
      else if (g.target !== undefined && g.trail?.length) hint = spotNote(g.target)
      else if (g.carInReach) hint = '<kbd>' + entryKey + '</kbd> ' + tr('Get in', 'Subir al coche')
      else if (g.returnToCar || (!g.destination && (pad || touchMode)))
        hint = touchMode
          ? tr('Tap ', 'Toca ') + icon('reset', 14) + tr(' to return to the car', ' para volver al coche')
          : (pad ? tr('Press LS', 'Pulsa LS') : 'R') + tr(' · Return to the car', ' · Volver al coche')
      else if (g.target !== undefined) hint = spotNote(g.target)
      else hint = walkingControls
    } else if (job)
      hint = arriving
        ? ''
        : tr('Drop ', 'Entrega ') +
          (job.delivered + 1) +
          ' · ' +
          job.target.name +
          ' &nbsp; · &nbsp; ' +
          this.points.format(job.score) +
          ' pts'
    else if (g.nearBeach)
      hint = '<kbd>' + entryKey + '</kbd> ' + tr('Get out · Walk to the beach', 'Bajar · Ve a pie a la playa')
    else if (g.walkToPin)
      hint = '<kbd>' + entryKey + '</kbd> ' + tr('Get out · Walk to the marker', 'Bajar · Ve a pie a la marca')
    else if (trial?.challenge && trial.time < 2)
      hint = tr('Time to beat · ', 'Tiempo a batir · ') + formatTime(trial.challenge.time)
    else if (trial && trial.time < 0.8)
      hint = touchMode
        ? tr('Hold the orange pedal to launch', 'Mantén pisado el pedal naranja')
        : pad
          ? tr('Hold RT to launch', 'Mantén RT para salir')
          : tr('Hold <kbd>W</kbd> to launch', 'Mantén <kbd>W</kbd> para salir')
    else if (
      trial &&
      trial.time > 0.8 &&
      trial.event.id === 'baja' &&
      !g.save.records.baja &&
      !g.save.wins.baja &&
      trial.deviation < 12
    ) {
      // The first fast left on Calle 8. Prompt earlier if the driver used boost.
      const turnIn = trial.route.turns[0].s - trial.progress
      if (turnIn > 4 && turnIn < Math.max(62, c.speed * 1.4 + (c.speed ** 2 - 12 ** 2) / 17) && c.speed > 9) {
        hint =
          (touchMode ? '' : pad ? 'LT ' : '<kbd>S</kbd> ') + tr('Brake before the bend', 'Frena antes de la curva')
      } else if (turnIn < -50 && turnIn > -137 && c.fuel > 0.18 && !c.boosting) {
        hint = touchMode
          ? this.boostHint
          : (pad ? 'RB' : '<kbd>Shift</kbd>') + tr(' Boost on the straight', ' Turbo en la recta')
      }
    } else if (!trial && this.tutorial < 8)
      hint = touchMode
        ? tr('Orange pedal to go · ↓ Brake · H Handbrake', 'Naranja Acelerar · ↓ Freno · H Freno de mano')
        : pad
          ? tr('RT Accelerate · LT Brake · RB Boost · X Get out', 'RT Acelerar · LT Frenar · RB Turbo · X Bajar')
          : this.controls
    if (touchMode && hint.startsWith('<kbd>'))
      hint = g.walking
        ? tr('Tap the walking icon to get in', 'Toca el peatón para subir')
        : tr('Tap the walking icon to step out', 'Toca el peatón para bajar')
    if (this.prev.get('hint') !== hint) {
      d.hint.innerHTML = hint
      this.prev.set('hint', hint)
    }
    const skim = !!g.skimSpot
    this.show('beachTools', skim)
    if (skim) {
      this.show('skimKey', !touchMode)
      this.text('skimKey', pad ? 'LB' : 'K')
      this.show('returnKey', !touchMode)
      this.text('returnKey', pad ? 'LS' : 'R')
      this.text('returnLabel', touchMode ? tr('To car', 'Al coche') : tr('Return to car', 'Volver al coche'))
      this.text('skimLabel', tr('Skim stones', 'Rebotar piedras'))
    }
    this.show('hint', !!hint && !skim)
  }
}
