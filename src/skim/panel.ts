import { decimal, tr } from '../i18n.ts'
import type { Session } from '../game/session.ts'
import { languageButton, tool } from '../ui/hud.ts'
import { bindHold } from '../ui/hold.ts'
import { icon } from '../ui/icons.ts'

const skips = (value: number) => value + ' ' + (value === 1 ? tr('skip', 'rebote') : tr('skips', 'rebotes'))
const length = (value: number) => decimal(value, 1) + ' m'
export function stoneScreen(g: Session) {
  const s = g.skim!
  if (g.screen === 'skimPause') {
    return `<div class="homeShade"></div><div class="tools">${languageButton()}</div>
    <div class="homePanel pause">
      <p class="eyebrow">${s.site.name}</p><h2>${tr('Paused', 'En pausa')}</h2>
      <nav class="homeMenu">
        <button class="item primary" data-act="skimResume">${icon('play')}<span>${tr('Resume', 'Continuar')}</span>${icon('arrow')}</button>
        <button class="item" data-act="skimLeave">${icon('back')}<span>${tr('Back to beach', 'Volver a la playa')}</span></button>
      </nav>
    </div>`
  }
  return `<section class="skimming">
    <div class="skimScore"><b>${s.site.name}</b>
      <strong data-s="score"></strong><span data-s="record"></span>
    </div>
    <div class="tools">
      ${tool('lights', 'sun', tr('Change time of day', 'Cambiar la hora del día'), 'T')}
      ${tool('pause', 'pause', tr('Pause', 'Pausa'), 'Esc')}
      ${tool('skimLeave', 'close', tr('Back to beach', 'Volver a la playa'))}
    </div>
    <div class="skimDeck" data-s="deck">
      <div class="skimResult" data-s="result" aria-live="polite" hidden></div>
      <div class="skimMeter" data-s="meter">
        <div><span data-s="help"></span><b data-s="target"></b></div>
        <div class="stoneGauge"><i data-s="fill"></i><span data-s="mark"></span></div>
      </div>
      <div class="skimActions">
        <button data-turn="1" aria-label="${tr('Aim left', 'Apuntar a la izquierda')}">${icon('left')}</button>
        <button class="primary" data-s="throw" data-swing></button>
        <button data-turn="-1" aria-label="${tr('Aim right', 'Apuntar a la derecha')}">${icon('right')}</button>
      </div>
    </div>
  </section>`
}

export function bindStoneScreen(root: HTMLElement, g: Session) {
  const s = g.skim!
  const layer = root.querySelector<HTMLElement>('.skimming')!
  const d = Object.fromEntries(
    [...layer.querySelectorAll<HTMLElement>('[data-s]')].map((el) => [el.dataset.s!, el]),
  )
  const content = (id: string, value: string) => {
    if (d[id].textContent !== value) d[id].textContent = value
  }
  bindHold(layer, s)
  return (pad: boolean) => {
    const f = s.flight
    const record = g.save.skim
    const result = s.phase === 'result'
    if (layer.dataset.phase !== s.phase) layer.dataset.phase = s.phase
    content('score', f ? skips(f.count) + ' · ' + length(f.range) : tr('Skim stones', 'Rebotes en el agua'))
    content(
      'record',
      record
        ? tr('Best · ', 'Récord · ') + skips(record.count) + ' · ' + length(record.metres)
        : tr('Try for 5 skips', 'Intenta conseguir 5 rebotes'),
    )
    d.deck.hidden = !s.canAim && !result
    if (d.deck.hidden) return
    d.result.hidden = !result
    d.meter.hidden = result
    const hint = pad ? 'A' : matchMedia('(pointer:coarse)').matches ? '' : tr('Space', 'Espacio')
    const command = result
      ? tr('New stone', 'Otra piedra')
      : s.secondTap
        ? tr('Tap to throw', 'Toca para lanzar')
        : s.phase === 'charge'
          ? tr('Release', 'Soltar')
          : tr('Hold to throw', 'Mantén para lanzar')
    content('throw', hint ? hint + ' · ' + command : command)
    if (result) {
      content(
        'result',
        s.best
          ? tr('New personal best', 'Nuevo récord personal')
          : f!.count === 0
            ? tr('It sank. Release at the white line.', 'Se hundió. Suelta en la línea blanca.')
            : s.power < s.target - 0.06
              ? tr('Use a little more power', 'Usa un poco más de fuerza')
              : s.power > s.target + 0.06
                ? tr('Use a little less power', 'Usa un poco menos de fuerza')
                : tr('Clean release', 'Buen lanzamiento'),
      )
    } else {
      content(
        'help',
        s.secondTap
          ? tr('Tap again at the white line', 'Toca de nuevo en la línea blanca')
          : tr('Release at the white line', 'Suelta en la línea blanca'),
      )
      const mark = Math.round(s.target * 100) + '%'
      content('target', mark)
      d.fill.style.transform = 'scaleX(' + s.power + ')'
      d.mark.style.left = mark
    }
  }
}
