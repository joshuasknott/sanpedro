import test from 'node:test'
import assert from 'node:assert/strict'
import { setLanguage } from '../src/i18n.ts'
import type { Session } from '../src/game/session.ts'
import { bindGolf, clubhouse, golfScreen } from '../src/links/panel.ts'
import { Round } from '../src/links/round.ts'

test('golf menu, controls and scorecard follow the language of the same round', (t) => {
  t.after(() => setLanguage('en'))
  const golf = new Round(() => ({ y: 0, kind: 2, dx: 0, dz: 0 }), [])
  const g = { golf, screen: 'clubhouse', save: { golf: 13 } } as Session
  assert.match(clubhouse(g), /Tee off/)
  setLanguage('es')
  assert.match(clubhouse(g), /Mantén pulsado «Cargar»/)
  assert.match(clubhouse(g), /Récord · 13 golpes/)
  assert.match(golfScreen(), /aria-label="Apuntar a la bandera"/)
  assert.match(golfScreen(), /title="Vista aérea · C"/)
  g.screen = 'golfPause'
  assert.match(clubhouse(g), /Reiniciar vuelta/)
  g.screen = 'scorecard'
  golf.scores.push(3, 4, 2, 3)
  assert.match(clubhouse(g), /Par · 12 golpes/)
  setLanguage('en')
  assert.match(clubhouse(g), /E · 12 shots/)
  assert.deepEqual(golf.scores, [3, 4, 2, 3])
})

test('live golf labels localise numbers, actions and penalties without changing play', (t) => {
  globalThis.matchMedia = () => ({ matches: false }) as MediaQueryList
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'matchMedia')
    setLanguage('en')
  })
  const r = new Round(() => ({ y: 0, kind: 1, dx: 0.012, dz: 0 }), [])
  const nodes: Record<string, { textContent?: string; ariaLabel?: string; style: object; dataset: { g: string } }> =
    Object.fromEntries(
      [...golfScreen().matchAll(/data-g="(\w+)"/g)].map(([, g]) => [g, { dataset: { g }, style: {} }]),
    )
  const layer = {
    dataset: {},
    classList: { toggle() {} },
    querySelectorAll: (selector: string) => (selector === '[data-g]' ? Object.values(nodes) : []),
  }
  const render = bindGolf({ querySelector: () => layer } as unknown as HTMLElement, r)
  r.club = 0
  r.ball.x = r.hole.pin.x + 4.5
  r.ball.z = r.hole.pin.z
  setLanguage('es')
  render(false)
  assert.equal(nodes.club.textContent, 'Hierro 5')
  assert.equal(nodes.range.textContent, '175 m · Calle')
  assert.equal(nodes.remain.textContent, '4,5 m')
  assert.equal(nodes.button.ariaLabel, 'Cargar')
  assert.match(nodes.timing.textContent!, /Espacio/)
  r.shift(-1)
  render(true)
  assert.equal(nodes.breeze.textContent, '1,2 % de pendiente')
  assert.equal(nodes.button.ariaLabel, 'Patear')
  r.phase = 'settle'
  r.reason = 'Water · one penalty stroke'
  render(false)
  assert.equal(nodes.result.textContent, 'Agua · 1 golpe de penalización')
  setLanguage('en')
  render(false)
  assert.equal(nodes.result.textContent, 'Water · one penalty stroke')
  assert.equal(nodes.remain.textContent, '4.5 m')
  assert.equal(r.reason, 'Water · one penalty stroke')
})
