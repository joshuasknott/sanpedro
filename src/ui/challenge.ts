import { tr } from '../i18n.ts'
import type { Session } from '../game/session.ts'
import { challengeLink, readChallenge } from '../game/challenge.ts'

export function openChallenge(g: Session) {
  const challenge = readChallenge(location.hash, g.races)
  if (!challenge) {
    if (g.challenge) g.dismissChallenge()
    return g.screen === 'events'
  }
  g.challenge = challenge
  g.selection = g.races.findIndex((r) => r.id === challenge.id)
  g.headToHead = false
  if (g.screen !== 'start' && g.screen !== 'events') {
    if (g.active)
      g.say(
        tr('Challenge received', 'Has recibido un reto'),
        tr('Open Race events to play it', 'Abre Carreras para aceptarlo'),
      )
    return false
  }
  g.open('events')
  return true
}

export async function copyChallenge(g: Session, el: HTMLElement) {
  const trial = g.trial
  if (!trial?.finished || trial.duel) return
  const button = el.querySelector<HTMLButtonElement>('[data-act=share]')
  const field = el.querySelector<HTMLInputElement>('[data-challenge-url]')
  if (!button || !field) return
  const link = challengeLink(location.href, trial.event, trial.splits)
  try {
    await navigator.clipboard.writeText(link)
    button.querySelector('span')!.textContent = tr('Link copied', 'Enlace copiado')
    if (button.isConnected && document.activeElement === document.body) button.focus({ preventScroll: true })
  } catch {
    // Embedded and non-HTTPS pages may have no clipboard access.
    // Let the player use the browser's native Copy command.
    if (!field.isConnected) return
    button.hidden = true
    field.value = link
    field.hidden = false
    field.addEventListener('focus', () => field.select())
    field.focus()
    field.select()
  }
}
