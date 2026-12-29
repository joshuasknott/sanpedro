import { tr } from '../i18n.ts'
import { formatTime } from '../game/events.ts'
import type { Session } from '../game/session.ts'
import { icon } from './icons.ts'

const cameras = () => ['Auto', tr('Chase', 'Exterior'), tr('Cockpit', 'Interior'), tr('Orbit', 'Órbita')]

export function replayScreen(g: Session) {
  const change = tr('Switch camera', 'Cambiar cámara')
  const save = tr('Save photo', 'Guardar foto')
  const close = tr('Back to results', 'Volver a resultados')
  const half = tr('Half speed', 'Cámara lenta')
  return `<section class="finishFilm" aria-label="${tr('Finish replay', 'Repetición de la llegada')}">
    <button data-act="replayPlay"></button>
    <div class="filmReadout">
      <div class="filmTime"><b>${tr('Replay', 'Repetición')}</b><span></span></div>
      <div class="filmSpeed"><strong></strong> ${g.options.units === 'mph' ? 'MPH' : 'KM/H'}</div>
    </div>
    <button data-act="replayCamera" aria-label="${change}" title="${change} (C) · ${tr('Drag to orbit, scroll or pinch to zoom', 'Arrastra para girar, usa la rueda o pellizca para acercar')}">${icon('eye', 18)}<span></span></button>
    <button data-act="replaySlow" aria-label="${half}" title="${half}">½×</button>
    <button data-act="capture" title="${save} (V)" aria-label="${save}">${icon('camera', 18)}</button>
    <button data-act="back" title="${close} (Esc)" aria-label="${close}">${icon('close', 19)}</button>
    <input type="range" class="filmMeter" min="0" max="${g.replay!.lastFrame}" step="1" value="0"
      aria-label="${tr('Replay position', 'Posición de la repetición')}">
  </section>`
}

export function bindReplay(root: HTMLElement, g: Session, repaint: () => void) {
  const r = g.replay!,
    names = cameras()
  const meter = root.querySelector<HTMLInputElement>('.filmMeter')!
  const speed = root.querySelector<HTMLElement>('.filmSpeed strong')!
  const time = root.querySelector<HTMLElement>('.filmTime span')!
  const camera = root.querySelector<HTMLElement>('[data-act=replayCamera] span')!
  const slow = root.querySelector<HTMLElement>('[data-act=replaySlow]')!
  const play = root.querySelector<HTMLElement>('[data-act=replayPlay]')!
  const factor = g.options.units === 'mph' ? 2.23694 : 3.6
  let paused: boolean | undefined,
    frame = -1
  const draw = () => {
    if (frame !== r.frame) {
      frame = r.frame
      meter.valueAsNumber = frame
      meter.style.setProperty('--played', r.progress * 100 + '%')
      const stamp = formatTime(r.elapsed)
      meter.setAttribute('aria-valuetext', stamp)
      time.textContent = stamp
      speed.textContent = String(Math.round(Math.abs(r.car.speed) * factor))
    }
    if (paused !== r.paused) {
      paused = r.paused
      play.innerHTML = icon(paused ? 'play' : 'pause', 18)
      play.title = paused ? tr('Play', 'Reproducir') : tr('Pause', 'Pausa')
      play.setAttribute('aria-label', play.title)
    }
    if (camera.textContent !== names[r.camera]) {
      camera.textContent = names[r.camera]
      camera.parentElement!.setAttribute(
        'aria-label',
        tr('Switch camera', 'Cambiar cámara') + ', ' + camera.textContent,
      )
    }
    if (slow.getAttribute('aria-pressed') !== String(r.slow)) slow.setAttribute('aria-pressed', String(r.slow))
  }
  meter.addEventListener('input', () => {
    g.seekReplay(meter.valueAsNumber)
    draw()
    repaint()
  })
  return draw
}
