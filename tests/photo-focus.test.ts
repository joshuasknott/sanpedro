import test from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/game/session.ts'
import { setLanguage } from '../src/i18n.ts'
import { Interface } from '../src/ui/panel.ts'
import { bindPhotoFocus } from '../src/ui/photo.ts'
import { loadStreets } from './fixture.ts'

test('photo focus is optional, localised and independent of the driving camera', (t) => {
  setLanguage('en')
  t.after(() => setLanguage('en'))
  const game = new Session(loadStreets())
  game.roam()
  const camera = game.options.camera
  const lens = { supported: false, focus: undefined as { x: number; y: number } | undefined }
  const view = { rig: { enterPhoto() {} }, lens: undefined as typeof lens | undefined }
  const layer = { innerHTML: '', querySelector: () => null }
  const ui: Interface = Object.assign(Object.create(Interface.prototype), {
    game,
    view,
    layer,
    root: { dataset: {}, classList: { toggle() {} } },
    hud: { root: {} },
    map: { close() {} },
    notify() {},
  })
  ui.command('photo')
  assert.doesNotMatch(layer.innerHTML, /data-act="aperture"/)
  ui.command('camera')
  view.lens = lens
  ui.show()
  ui.command('camera')
  assert.equal(lens.focus, undefined)
  assert.doesNotMatch(layer.innerHTML, /data-act="aperture"/)

  lens.supported = true
  ui.show()
  assert.match(layer.innerHTML, /data-act="aperture" aria-label="Depth of field .*aria-pressed="false"/)
  ui.dirty = false
  ui.command('camera')
  assert.equal(ui.dirty, true)
  assert.deepEqual(lens.focus, { x: 0.5, y: 0.5 })
  assert.match(layer.innerHTML, /Tap or click to focus/)
  ui.command('hide')
  ui.command('camera')
  setLanguage('es')
  ui.reveal()
  assert.match(layer.innerHTML, /aria-label="Profundidad de campo .*aria-pressed="true"/)
  assert.match(layer.innerHTML, /Toca o haz clic para enfocar/)
  ui.handle('aperture')
  assert.equal(lens.focus, undefined)
  assert.match(layer.innerHTML, /Arrastra para mirar/)
  ui.handle('aperture')
  ui.command('cancel')
  assert.equal(lens.focus, undefined)
  assert.equal(game.options.camera, camera)
  ui.command('camera')
  assert.notEqual(game.options.camera, camera)
})

test('only uninterrupted single taps focus, in canvas coordinates from the top left', () => {
  const ownerDocument = Object.assign(new EventTarget(), { defaultView: new EventTarget() })
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument,
    getBoundingClientRect: () => ({ top: 10, left: 20, width: 400, height: 200 }),
  })
  const points: { x: number; y: number }[] = []
  let enabled = true
  const cancel = bindPhotoFocus(
    canvas as unknown as HTMLCanvasElement,
    () => enabled,
    (p) => points.push(p),
  )
  const send = (type: string, pointerId = 1, clientX = 120, button = 0) =>
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY: 160, button }))
  const tap = () => {
    send('pointerdown')
    send('pointerup')
  }
  send('pointerdown')
  send('pointermove', 1, 180)
  send('pointerup')
  send('pointerdown')
  send('pointerup', 1, 180)
  send('pointerdown')
  send('pointerdown', 2)
  send('pointerup', 2)
  send('pointerup')
  send('pointerdown', 1, 120, 2)
  send('pointerup', 1, 120, 2)
  for (const interrupt of [
    cancel,
    () => send('pointercancel'),
    () => send('lostpointercapture'),
    () => send('wheel'),
    () => ownerDocument.dispatchEvent(new Event('visibilitychange')),
    () => ownerDocument.defaultView.dispatchEvent(new Event('blur')),
  ]) {
    send('pointerdown')
    interrupt()
    send('pointerup')
  }
  send('pointerdown')
  enabled = false
  send('pointerup')
  send('pointerdown')
  enabled = true
  send('pointerup')
  send('pointerdown')
  send('webglcontextlost')
  send('pointerup')
  tap()
  send('webglcontextrestored')
  assert.deepEqual(points, [])
  tap()
  assert.deepEqual(points, [{ x: 0.25, y: 0.75 }])
})
