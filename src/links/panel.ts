import { distance, heading, turn } from '../math.ts'
import { decimal, tr } from '../i18n.ts'
import type { Session } from '../game/session.ts'
import { icon } from '../ui/icons.ts'
import { bindHold } from '../ui/hold.ts'
import { languageButton } from '../ui/hud.ts'
import { clubs } from './flight.ts'
import { names, holes, golfStars } from './round.ts'
import type { Round } from './round.ts'
import type { Icon } from '../ui/icons.ts'

const button = (cmd: string, shape: Icon, text: string, hot = false) =>
  `<button data-act="${cmd}" class="item ${hot ? 'primary' : ''}">${icon(shape)}<span>${text}</span>${hot ? icon('arrow') : ''}</button>`
const arrow = (dir: 'left' | 'right', label: string, a: string) =>
  `<button aria-label="${label}" ${a}>${icon(dir, 20)}</button>`
const delta = (s: number) => (s > 0 ? '+' + s : s === 0 ? tr('E', 'Par') : String(s).replace('-', '−'))
const metres = (d: number) =>
  d >= 10 ? Math.round(d) + ' m' : d >= 1 ? decimal(d, 1) + ' m' : Math.round(d * 100) + ' cm'

// Keep the round's original names. Terms such as wedge, putter, green and birdie are also used in Spain.
const spanish: Record<string, string> = {
  '5 iron': 'Hierro 5',
  '8 iron': 'Hierro 8',
  Fairway: 'Calle',
  Tee: 'Salida',
  Fringe: 'Antegreen',
  Bunker: 'Búnker',
  Bank: 'Talud',
  Gravel: 'Grava',
  River: 'Río',
  Water: 'Agua',
  'Water · one penalty stroke': 'Agua · 1 golpe de penalización',
  'Out of bounds · one penalty stroke': 'Fuera de límites · 1 golpe de penalización',
  'Stroke limit': 'Límite de golpes',
  'Hole in one': 'Hoyo en uno',
  'Double bogey': 'Doble bogey',
}
const term = (name: string) => tr(name, spanish[name] ?? name)

export function clubhouse(g: Session) {
  const paused = g.screen === 'golfPause'
  const score = g.screen === 'scorecard'
  const r = g.golf!
  const heading = paused
    ? tr('Paused', 'Pausa')
    : score
      ? delta(r.total - holes.length * 3) + ' · ' + r.total + tr(' shots', ' golpes')
      : tr('Guadalmina golf', 'Golf en Guadalmina')
  const best = g.save.golf
  const rows = holes
    .map(
      ({ number, metres }, i) =>
        `<li><b>${number}</b><span>${metres} m</span><strong>${r.scores[i] ?? '–'}</strong></li>`,
    )
    .join('')
  const stats =
    score || paused
      ? `<ul class="scoreRows">${rows}</ul>`
      : tr(
          '<p>Four par threes on the South Course. Finish beside the sea on hole 11. Six strokes per hole at most.</p>',
          '<p>Cuatro hoyos de par 3 en el Campo Sur. Termina junto al mar en el hoyo 11. Máximo de seis golpes por hoyo.</p>',
        )
  const instructions = tr(
    '<p>Aim with the arrows. Hold Swing and release at the white mark. Allow for wind and slope.</p>',
    '<p>Apunta con las flechas. Mantén pulsado «Cargar» y suelta en la marca blanca. Ten en cuenta el viento y la pendiente.</p>',
  )
  const record =
    score && g.reward
      ? tr(g.reward.name + ' unlocked in the garage', 'Has desbloqueado ' + g.reward.name + ' en el garaje')
      : best
        ? tr('Best · ', 'Récord · ') +
          best +
          tr(' strokes  ', ' golpes  ') +
          Array.from({ length: golfStars(best) }, () => icon('star', 17)).join('')
        : tr('Finish on par or better for three stars.', 'Consigue tres estrellas con 12 golpes o menos.')
  return `<div class="homeShade golfShade"></div>
    <div class="tools">${languageButton()}</div>
    <section class="homePanel golfBrief">
    <p class="eyebrow">${score && r.best ? tr('New personal best', 'Nuevo récord personal') : 'Campo Sur · Par 12'}</p><h2>${heading}</h2>
    ${stats}
    ${score || paused ? '' : instructions}
    <div class="courseRecord">${record}</div>
    <nav class="homeMenu" aria-label="Golf">
      ${paused ? button('golfResume', 'play', tr('Resume', 'Reanudar'), true) : score ? button('golf', 'reset', tr('Play again', 'Volver a jugar'), true) : button('golfResume', 'flag', tr('Tee off', 'Empezar'), true)}
      ${paused ? button('golf', 'reset', tr('Restart round', 'Reiniciar vuelta')) : ''}
      ${button('home', 'home', tr('Main menu', 'Menú principal'))}
    </nav></section>`
}

export function golfScreen() {
  return `<div id="links">
    <header class="pinInfo"><p>Campo Sur <span data-g="number"></span></p>
      <b data-g="remain"></b><span data-g="stroke"></span></header>
    <div class="courseTools">
      <button data-act="golfView" aria-label="${tr('Switch to overhead view', 'Cambiar a vista aérea')}" title="${tr('Overhead view', 'Vista aérea')} · C">${icon('eye')}</button>
      <button data-act="pause" aria-label="${tr('Pause', 'Pausar')}">${icon('pause')}</button>
    </div>
    <div class="seaBreeze"><i data-g="wind">${icon('arrow', 23)}</i><b data-g="breeze"></b></div>
    <div class="shotNote" aria-live="polite"><b data-g="result"></b><p data-g="detail"></p></div>
    <div class="clubs">
      <div class="iron">
        ${arrow('left', tr('Longer club', 'Palo más largo'), 'data-act="longClub"')}
        <div><b data-g="club"></b><span data-g="range"></span></div>
        ${arrow('right', tr('Shorter club', 'Palo más corto'), 'data-act="shortClub"')}
      </div>
      <div class="align">
        ${arrow('left', tr('Aim left', 'Apuntar a la izquierda'), 'data-turn="1"')}<button data-act="golfReset" aria-label="${tr('Aim at flag', 'Apuntar a la bandera')}" data-g="angle"></button>
        ${arrow('right', tr('Aim right', 'Apuntar a la derecha'), 'data-turn="-1"')}
      </div>
    </div>
    <div class="powerWell">
      <div class="strength">
        <span data-g="label"></span>
        <div class="meter"><div data-g="power"></div><i data-g="mark"></i></div>
        <span data-g="timing"></span>
      </div>
      <button data-swing class="primary" aria-label="${tr('Swing', 'Cargar')}" data-g="button"></button>
    </div>
  </div>`
}

export function bindGolf(root: HTMLElement, r: Round) {
  const layer = root.querySelector<HTMLElement>('#links')!
  const nodes = Object.fromEntries(
    [...layer.querySelectorAll<HTMLElement>('[data-g]')].map((n) => [n.dataset.g!, n]),
  )
  bindHold(layer, r)
  const content = (id: string, value: string) => {
    if (nodes[id].textContent !== value) nodes[id].textContent = value
  }
  const set = (id: string, state: boolean) => {
    if (nodes[id].hidden === state) nodes[id].hidden = !state
  }
  return (pad: boolean) => {
    if (layer.dataset.phase !== r.phase) layer.dataset.phase = r.phase
    const d = r.remain,
      n = r.hole.number,
      c = clubs[r.club]
    const rest = r.phase === 'address',
      strike = r.phase === 'charge',
      scored = r.phase === 'score'
    const lie = names[r.lie.kind] || 'Rough'
    const hole = tr('Hole ', 'Hoyo ') + n
    content('number', '· ' + hole)
    content('remain', metres(d))
    content(
      'stroke',
      r.index +
        1 +
        ' / ' +
        holes.length +
        '  ·  Par 3  ·  ' +
        (r.ready
          ? tr('Shot ', 'Golpe ') + (r.strokes + 1)
          : r.strokes + (r.strokes === 1 ? tr(' shot', ' golpe') : tr(' shots', ' golpes'))),
    )
    content('club', term(c.name))
    content('range', c.range + ' m · ' + term(lie))
    const a = (turn(heading(r.hole.pin.x - r.origin.x, r.hole.pin.z - r.origin.z) - r.yaw) * 180) / Math.PI
    content(
      'angle',
      Math.abs(a) < 0.045
        ? tr('On pin', 'Al hoyo')
        : decimal(Math.abs(a), 1) + '° ' + (a > 0 ? tr('R', 'D') : tr('L', 'I')),
    )
    const wind = r.wind,
      slope = r.lie
    const vector = r.putter ? { x: -slope.dx, z: -slope.dz } : wind
    const angle = r.yaw - heading(vector.x, vector.z) - Math.PI / 2
    nodes.wind.style.transform = 'rotate(' + angle + 'rad)'
    const amount = Math.hypot(vector.x, vector.z)
    set('wind', !r.putter || amount > 0.0005)
    content(
      'breeze',
      r.putter ? decimal(amount * 100, 1) + tr('% slope', ' % de pendiente') : decimal(amount, 1) + ' m/s',
    )
    const swing = r.putter ? tr('Putt', 'Patear') : tr('Swing', 'Cargar')
    content(
      'button',
      scored
        ? r.final
          ? tr('Scorecard', 'Tarjeta')
          : tr('Next hole', 'Siguiente hoyo')
        : strike
          ? tr('Hit', 'Golpear')
          : r.ready
            ? swing
            : tr('Skip', 'Saltar'),
    )
    if (nodes.button.ariaLabel !== nodes.button.textContent) nodes.button.ariaLabel = nodes.button.textContent
    const pct = (p: number) => Math.round(p * 100) + tr('%', ' %')
    content('label', strike ? pct(r.power) : tr('Target  ', 'Objetivo  ') + pct(r.mark))
    const touch = matchMedia('(pointer:coarse)').matches && !pad
    const help = pad ? 'A' : touch ? swing : tr('Space', 'Espacio')
    content(
      'timing',
      strike
        ? tr('Release or tap again', 'Suelta o pulsa de nuevo')
        : tr('Hold ', 'Mantén ') + help + tr(' · Release at the mark', ' · Suelta en la marca'),
    )
    nodes.power.style.transform = 'scaleX(' + r.power + ')'
    nodes.mark.style.left = r.mark * 100 + '%'
    let result = ''
    if (scored) result = term(r.status)
    else if (r.phase === 'settle') {
      const played = metres(distance(r.ball, r.origin))
      result = r.reason
        ? term(r.reason)
        : d < 0.03
          ? tr('In the cup', '¡Dentro!')
          : tr(played + ' played', 'Golpe de ' + played)
    }
    content('result', result)
    content(
      'detail',
      scored
        ? hole + '  ·  ' + delta(r.strokes - 3) + '  ·  Total ' + delta(r.total - 3 * r.scores.length)
        : r.phase === 'settle' && !r.reason && d > 0.03
          ? metres(d) + tr(' to the pin', ' a la bandera')
          : '',
    )
    if (rest) layer.classList.toggle('survey', r.viewFromAbove)
  }
}
