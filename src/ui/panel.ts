import { assetURL } from '../files.ts'
import { bindReplay } from './replay.ts'
import { bindGolf } from '../links/panel.ts'
import { bindStoneScreen } from '../skim/panel.ts'
import { album, bindPostcard, retryPostcard, savePostcard } from './album.ts'
import { escapeText } from './icons.ts'
import { Cartography } from './cartography.ts'
import { copyChallenge, openChallenge } from './challenge.ts'
import { Hud } from './hud.ts'
import { bindPhotoFocus, focusTapRadius, showFocus } from './photo.ts'
import { screen } from './screens.ts'
import { language, setLanguage, tr } from '../i18n.ts'
import { cameraLabel, lightLabel } from '../game/labels.ts'
import { paints, spots } from '../game/events.ts'
import { lights, rivals, settings, tracks } from '../game/save.ts'
import type { Action } from '../game/controls.ts'
import { fixedDt } from '../game/physics.ts'
import { bindSearch, type MapPin } from './search.ts'
import type { Session, Screen } from '../game/session.ts'
import type { WorldView } from '../view/scene.ts'

const hiddenScenes = new Set<Screen>(['events', 'map', 'settings', 'controls', 'courier'])
export class Interface {
  readonly hud: Hud
  readonly pad: HTMLElement
  readonly map: Cartography
  private game: Session
  private view: WorldView
  private layer: HTMLElement
  private root: HTMLElement
  private last?: Screen
  private card?: number
  private pin?: MapPin
  private hidden = false
  private cancelFocus?: () => void
  private notify: () => void
  private capture: () => void
  private flushInput: () => void
  drawActivity?: (pad: boolean) => void
  dirty = true
  constructor(view: WorldView, root: HTMLElement, notify: () => void, capture: () => void, flushInput: () => void) {
    this.game = view.game
    this.view = view
    this.root = root
    this.notify = notify
    this.capture = capture
    this.flushInput = flushInput
    root.innerHTML = `<div id="hud" hidden></div><main id="screen"></main>
      <div id="credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="${assetURL('credits.html')}" target="_blank" rel="noopener">IGN · Overture · ${tr('Credits', 'Créditos')}</a></div>`
    this.map = new Cartography(view.game, view.photos)
    this.hud = new Hud(root.querySelector('#hud')!, view.game, this.map)
    this.pad = root.querySelector('#touch')!
    this.layer = root.querySelector('#screen')!
    if (view.lens) {
      this.cancelFocus = bindPhotoFocus(
        view.renderer.domElement,
        () => this.focusTolerance > 0,
        (point, event) => {
          view.lens.focus = point
          this.dirty = true
          showFocus(this.layer, event)
        },
      )
    }
    root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')
      if (!el || el.hasAttribute('disabled')) return
      // In-place controls must remain the target of the next Enter or
      // gamepad press. Falling back to the primary map action ends a race.
      if (
        this.game.screen === 'garage' ||
        ['share', 'enlarge', 'reduce', 'all', 'locate', 'replayPlay', 'replayCamera', 'replaySlow'].includes(
          el.dataset.act!,
        )
      )
        el.focus({ preventScroll: true })
      else el.blur()
      this.handle(el.dataset.act!)
    })
    if (this.game.screen === 'start') openChallenge(this.game)
    window.addEventListener('hashchange', () => {
      if (openChallenge(this.game)) this.show()
    })
    this.show()
  }
  reveal() {
    if (this.hidden) {
      this.hidden = false
      this.show()
    }
  }
  get covered() {
    return hiddenScenes.has(this.game.screen)
  }
  private get canFocus() {
    return this.game.screen === 'photo' && !this.hidden && !!this.view.lens?.supported && !this.root.inert
  }
  get focusTolerance() {
    return this.canFocus && this.view.lens.focus ? focusTapRadius : 0
  }
  get cameraControls() {
    return this.game.active || this.game.screen === 'photo' || this.game.screen === 'garage' || !!this.game.replay
  }
  get needsDisplay() {
    return this.last !== this.game.screen
  }
  private displayMap() {
    const g = this.game
    const chart = this.layer.querySelector<HTMLCanvasElement>('[data-route]')
    if (chart)
      this.map.draw(
        chart,
        g.screen === 'courier' ? g.rounds[g.round] : g.races[g.selection].route,
        undefined,
        undefined,
        g.screen === 'courier' ? g.round : undefined,
      )
    const atlas = this.layer.querySelector<HTMLCanvasElement>('[data-atlas]')
    if (atlas) this.map.draw(atlas, undefined, this.pin ? undefined : g.selectedSpot, this.pin)
    if (!chart && !atlas) this.map.close()
  }
  resize() {
    if (this.game.screen === 'photo') {
      this.cancelFocus?.()
      if (!!this.view.lens?.supported !== !!this.layer.querySelector('[data-act="aperture"]')) return this.show()
    }
    this.displayMap()
    this.dirty = true
  }
  show() {
    const g = this.game,
      s = g.screen,
      change = s !== this.last
    this.cancelFocus?.()
    const lens = this.view.lens
    if (lens?.focus && (s !== 'photo' || !lens.supported)) lens.focus = undefined
    if (change) {
      // A map or pause can open and close between two input polls. Keep the
      // run toggle in step with the visible controls even on a slow frame.
      if (this.last && g.walking && (g.active || this.last === 'drive')) this.flushInput()
      this.hidden = false
      this.last = s
      this.card = undefined
      this.pin = undefined
      if (s === 'photo') this.view.rig.enterPhoto()
      if (s === 'map') {
        this.map.viewport.reset()
        if (g.target !== undefined) g.selectedSpot = g.target
        else if (g.destination) this.pin = g.destination
      }
    }
    this.dirty = true
    this.root.dataset.screen = s
    this.view.showGuide = !this.hidden
    this.hud.root.hidden = !g.active || this.hidden
    this.layer.hidden = g.active || this.hidden
    this.root.classList.toggle('hideAll', this.hidden)
    if (this.card !== undefined) {
      this.map.close()
      this.layer.innerHTML = album(g, this.card)
      bindPostcard(this.layer)
      return
    }
    this.layer.innerHTML = screen(g, this.pin, lens?.supported ? !!lens.focus : undefined)
    this.drawActivity =
      s === 'golf'
        ? bindGolf(this.layer, g.golf!)
        : s === 'skim'
          ? bindStoneScreen(this.layer, g)
          : s === 'replay'
            ? bindReplay(this.layer, g, () => {
                this.dirty = true
              })
            : undefined
    this.drawActivity?.(false)
    this.displayMap()
    if (s === 'map') {
      const map = this.layer.querySelector<HTMLCanvasElement>('[data-atlas]')!
      const toggle = this.layer.querySelector<HTMLButtonElement>('[data-act="aerial"]')!
      toggle.textContent = this.map.viewport.aerial ? tr('Street map', 'Calles') : tr('Aerial', 'Aérea')
      bindSearch(this.layer, g.streets, (place) => {
        const viewport = this.map.viewport
        viewport.zoom = Math.max(6, viewport.zoom)
        viewport.center(place)
        if (place.spot !== undefined) this.handle('spot-' + place.spot)
        else {
          this.pin = place
          this.notify()
          g.cues.push('ui')
          this.show()
        }
        this.layer.querySelector<HTMLButtonElement>('[data-act=navigate]')?.focus({ preventScroll: true })
      })
      this.map.viewport.bind(
        map,
        () => this.displayMap(),
        (e) => {
          const pick = this.map.pick(map, e)
          if (!pick) return
          if (pick.index !== undefined) this.handle('spot-' + pick.index)
          else {
            this.pin = pick.point
            this.show()
          }
        },
      )
      this.layer.querySelector('.locations .selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    if (s === 'events' || s === 'courier')
      this.layer.querySelector('.courses .selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  private navigateFocus(reverse: boolean) {
    if (this.game.screen === 'controls') {
      const guide = this.layer.querySelector<HTMLElement>('.controls')!
      guide.querySelector<HTMLButtonElement>('[data-act="back"]')?.focus({ preventScroll: true })
      guide.scrollTop += (reverse ? -1 : 1) * guide.clientHeight * 0.75
      return
    }
    const controls = [...this.layer.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter(
      (b) => b.offsetHeight,
    )
    if (!controls.length) return
    const idx = controls.indexOf(document.activeElement as HTMLButtonElement)
    const next =
      idx < 0
        ? reverse
          ? controls.at(-1)
          : this.layer.querySelector<HTMLButtonElement>('.raceSwitch [aria-pressed="true"]') ||
            this.layer.querySelector<HTMLButtonElement>('.primary') ||
            controls[0]
        : controls[(idx + controls.length + (reverse ? -1 : 1)) % controls.length]
    next?.focus()
  }

  command(key: Action) {
    const g = this.game
    if (key === 'left' || key === 'right') {
      // Keep up/down for the replay buttons. The timeline itself still
      // receives the browser's native one-frame keyboard steps.
      if (g.replay) {
        g.seekReplay(g.replay.frame + (key === 'left' ? -0.5 : 0.5) / fixedDt)
        this.dirty = true
        return
      }
      key = key === 'left' ? 'prev' : 'next'
    }
    if (g.screen === 'skim') {
      const round = g.skim!
      if (key === 'cancel') this.handle('pause')
      else if (key === 'confirm') {
        round.press()
        round.release()
      } else if (key === 'sound' || key === 'lights' || key === 'weather' || key === 'full') this.handle(key)
      return
    }
    if (g.screen === 'golf') {
      const round = g.golf!
      if (key === 'cancel') this.handle('pause')
      else if (key === 'reset') this.resetGolf()
      else if (key === 'map' || key === 'camera') round.survey()
      else if (key === 'confirm') {
        round.press()
        round.release()
      } else if (key === 'prev' || key === 'next') round.shift(key === 'prev' ? -1 : 1)
      else if (key === 'sound' || key === 'full' || key === 'lights' || key === 'weather') this.handle(key)
      return
    }
    if (key === 'cancel') {
      if (this.hidden) {
        this.hidden = false
        this.show()
        return
      }
      if (g.screen === 'start') return
      return this.handle(g.active ? 'pause' : 'back')
    }
    if (key === 'confirm') {
      if (g.active) return
      const focus = document.activeElement
      if (focus instanceof HTMLButtonElement) focus.click()
      else
        (
          this.layer.querySelector<HTMLButtonElement>('.primary') ||
          this.layer.querySelector<HTMLButtonElement>('button')
        )?.click()
      return
    }
    if (key === 'prev' || key === 'next') {
      if (this.card !== undefined) return this.handle(key === 'prev' ? 'older' : 'newer')
      this.navigateFocus(key === 'prev')
      return
    }
    if (key === 'hide' && (g.active || g.replay || g.screen === 'photo')) {
      this.hidden = !this.hidden
      this.show()
      return
    }
    if (key === 'help') {
      if (g.screen === 'controls') this.handle('back')
      else if (['drive', 'pause', 'start'].includes(g.screen)) this.handle('controls')
      return
    }
    if ((key === 'map' && g.screen === 'map') || (key === 'photo' && g.screen === 'photo')) {
      this.handle('back')
      return
    }
    if (key === 'photo' && g.replay) return this.handle('capture')
    if (key === 'camera' && g.replay) return this.handle('replayCamera')
    if (key === 'camera' && g.screen === 'photo') return this.handle('aperture')
    if (['full', 'sound', 'lights', 'weather'].includes(key)) return this.handle(key)
    if (['start', 'pause', 'result', 'receipt'].includes(g.screen) && ['map', 'trials'].includes(key))
      return this.handle(key === 'trials' ? 'events' : key)
    if (!g.active) return
    if (key === 'horn' && g.walking && g.skimSpot) return this.handle('skim')
    this.handle(key === 'trials' ? 'events' : key)
  }

  private resetGolf() {
    if (!this.game.golf?.ready) return
    this.flushInput()
    this.game.golf.reset()
  }

  handle(action: string) {
    if (action === 'aperture' && !this.canFocus) return
    const g = this.game,
      o = g.options,
      before = g.screen
    const scroll = before === 'settings' ? this.layer.querySelector('.simple')?.scrollTop : undefined
    const [cmd, val] = action.split('-'),
      id = Number(val)
    this.notify()
    if (cmd !== 'horn' && cmd !== 'sound') g.cues.push('ui')
    if (g.replay && (cmd === 'back' || cmd === 'pause')) {
      this.flushInput()
      g.endReplay()
      this.show()
      return
    }
    let info = ''
    switch (cmd) {
      case 'replay':
        g.watchFinish()
        if (g.replay) this.flushInput()
        break
      case 'replayPlay':
        g.toggleReplay()
        break
      case 'replaySlow':
        if (g.replay) g.replay.slow = !g.replay.slow
        break
      case 'replayCamera':
        g.replay?.nextCamera()
        break
      case 'skim':
        g.startSkimming()
        if (g.skim) this.flushInput()
        break
      case 'skimResume':
        g.screen = 'skim'
        this.flushInput()
        break
      case 'skimLeave':
        g.leaveBeachGame()
        this.flushInput()
        break
      case 'golf':
        this.view.teeOff()
        break
      case 'golfResume':
        g.screen = 'golf'
        break
      case 'golfView':
        g.golf?.survey()
        return
      case 'golfReset':
        this.resetGolf()
        return
      case 'longClub':
        g.golf?.shift(-1)
        return
      case 'shortClub':
        g.golf?.shift(1)
        return
      case 'drive':
        g.started = false
        g.roam()
        break
      case 'resume':
        g.screen = 'drive'
        break
      case 'leave':
        g.roam()
        break
      case 'album':
        this.card = g.save.found.has(g.selectedSpot) ? g.selectedSpot : [...g.save.found].at(-1)
        break
      case 'older':
      case 'newer': {
        const cards = [...g.save.found].sort((a, b) => a - b)
        if (this.card !== undefined && cards.length)
          this.card = cards[(cards.indexOf(this.card) + (cmd === 'older' ? -1 : 1) + cards.length) % cards.length]
        break
      }
      case 'share':
        void copyChallenge(g, this.layer)
        return
      case 'dismiss':
        g.dismissChallenge()
        if (location.hash.startsWith('#beat/')) {
          try {
            history.replaceState(history.state, '', location.pathname + location.search)
          } catch {
            /* Embedded preview */
          }
        }
        break
      case 'retryCard': {
        const img = this.layer.querySelector<HTMLImageElement>('[data-print]')
        if (img) retryPostcard(img)
        return
      }
      case 'print':
        if (this.card !== undefined) {
          const img = this.layer.querySelector<HTMLImageElement>('[data-print]')!
          void savePostcard(img, this.card).catch(() => {
            if (img.isConnected) this.layer.querySelector<HTMLButtonElement>('.retryCard')!.hidden = false
          })
        }
        return
      case 'back':
        if (this.card !== undefined) {
          this.card = undefined
          break
        }
        if (g.screen === 'skimPause') {
          g.screen = 'skim'
          this.flushInput()
          break
        }
        if (g.screen === 'golfPause') {
          g.screen = 'golf'
          break
        }
        if (g.golf) {
          g.title()
          break
        }
        if (g.screen === 'result' || g.screen === 'receipt') g.roam()
        else if (g.screen === 'pause') g.screen = 'drive'
        else g.screen = g.back
        break
      case 'pause':
        // A resume can arrive before another frame observes the pause.
        this.flushInput()
        if (g.active) g.open('pause')
        else if (g.screen === 'skim') {
          g.skim!.interrupt()
          g.screen = 'skimPause'
        } else if (g.screen === 'golf') {
          g.golf?.interrupt()
          g.screen = 'golfPause'
        }
        break
      case 'courier':
      case 'garage':
      case 'events':
      case 'settings':
      case 'map':
      case 'controls':
      case 'photo':
        g.open(cmd)
        break
      case 'home':
        g.title()
        break
      case 'round':
        g.round = id
        break
      case 'deliver':
        g.deliver()
        break
      case 'another':
        if (!g.job?.rating) g.deliver(g.currentRound)
        else if (g.currentRound + 1 === g.rounds.length) g.open('courier')
        else g.deliver(g.currentRound + 1)
        break
      case 'restart':
        g.restart()
        break
      case 'next':
        if (g.currentRace === g.races.length - 1) g.open('events')
        else g.race(g.currentRace + 1, !!g.trial?.duel)
        break
      case 'event':
        g.selection = id
        break
      case 'raceType':
        g.headToHead = !!id
        break
      case 'race':
        g.race(g.selection, g.headToHead)
        break
      case 'spot':
        this.pin = undefined
        g.selectedSpot = id
        if (this.map.viewport.zoom > 1.05) this.map.viewport.center(spots[id])
        else this.map.viewport.reset()
        break
      case 'aerial':
        this.map.viewport.aerial = !this.map.viewport.aerial
        break
      case 'parked':
        if (!g.walking) return
        this.pin = g.parkedPin
        this.map.viewport.center(this.pin)
        break
      case 'locate': {
        const v = this.map.viewport
        v.center(g.focus)
        // Aim for a metre per pixel even on short screens. Keep a closer zoom.
        v.transform(Math.max(1, 6 / v.zoom, 1 / v.scale))
        this.displayMap()
        return
      }
      case 'enlarge':
      case 'reduce':
      case 'all':
        if (cmd === 'all') this.map.viewport.reset()
        else {
          const v = this.map.viewport
          if (v.zoom === 1 && cmd === 'enlarge') v.center(this.pin ?? spots[g.selectedSpot])
          v.transform(cmd === 'enlarge' ? 1.75 : 1 / 1.75)
        }
        this.displayMap()
        return
      case 'travel':
        g.roam(g.selectedSpot)
        break
      case 'navigate':
        if (!g.started) g.roam()
        g.navigate(this.pin ? undefined : g.selectedSpot, this.pin)
        break
      case 'walk':
      case 'reset': {
        const beforeMove = g.relocation
        if (cmd === 'walk') g.exitOrEnter()
        else g.rescue()
        if (g.relocation !== beforeMove) this.flushInput()
        break
      }
      case 'horn':
        if (!g.walking) g.cues.push('horn')
        break
      case 'language':
        setLanguage(language === 'en' ? 'es' : 'en', true)
        this.hud.refreshLanguage()
        if (g.destination?.parking) g.destination = g.parkedPin
        this.root.querySelector('#credit a:last-child')!.textContent =
          'IGN · Overture · ' + tr('Credits', 'Créditos')
        this.view.renderer.domElement.setAttribute(
          'aria-label',
          tr('Game view of San Pedro de Alcántara', 'Vista del juego de San Pedro de Alcántara'),
        )
        g.message = undefined
        break
      case 'quality':
        o.quality = settings[(settings.indexOf(o.quality) + 1) % settings.length]
        break
      case 'units':
        o.units = o.units === 'mph' ? 'km/h' : 'mph'
        break
      case 'motionBlur':
        o.motionBlur = !o.motionBlur
        break
      case 'steer':
        o.steering = !o.steering
        break
      case 'line':
        o.guidance = !o.guidance
        break
      case 'ghost':
        o.rival = rivals[(rivals.indexOf(o.rival) + 1) % rivals.length]
        g.trial?.chooseRival(g.save)
        if (g.message?.split) g.message = undefined
        break
      case 'aperture':
        this.view.lens.focus = this.view.lens.focus ? undefined : { x: 0.5, y: 0.5 }
        break
      case 'camera':
        if (g.walking && g.screen !== 'settings') {
          o.followOnFoot = !o.followOnFoot
          info = o.followOnFoot
            ? tr('Follow camera', 'Cámara de seguimiento')
            : tr('First person', 'Primera persona')
          break
        }
        o.camera = (o.camera + 1) % 3
        info = tr(cameraLabel(o.camera) + ' camera', 'Cámara · ' + cameraLabel(o.camera))
        break
      case 'haptics':
        o.haptics = !o.haptics
        break
      case 'weather':
        o.rain = !o.rain
        info = o.rain ? tr('Rain', 'Lluvia') : tr('Clear skies', 'Cielo despejado')
        break
      case 'lights':
        o.lighting = lights[(lights.indexOf(o.lighting) + 1) % lights.length]
        info = lightLabel(o.lighting)
        break
      case 'sound':
        o.muted = !o.muted
        info = o.muted ? tr('Muted', 'Silenciado') : tr('Sound on', 'Sonido activado')
        break
      case 'music':
        if (!o.music) {
          o.music = true
          o.track = 0
        } else if (++o.track >= tracks.length) {
          o.music = false
          o.track = 0
        }
        if (o.music) o.muted = false
        info = o.music ? '96.3 FM · ' + tracks[o.track] : tr('Stereo off', 'Radio apagada')
        break
      case 'stripes':
        if (!g.champion || paints[o.paint].stripes) {
          this.layer.querySelector('#paintNote')!.textContent = paints[o.paint].stripes
            ? tr(
                'The Calle 8 finish includes permanent racing stripes.',
                'El acabado Calle 8 siempre lleva franjas.',
              )
            : tr(
                'Win all six head-to-head races to put stripes on any colour.',
                'Gana los seis duelos para añadir franjas a cualquier color.',
              )
          return
        }
        o.racingStripes = !o.racingStripes
        break
      case 'paint':
        if (g.points < paints[id].need) {
          const label = this.layer.querySelector('#paintNote')!
          label.textContent = tr(
            paints[id].name + ' unlocks at ' + paints[id].need + ' stars. You have ' + g.points + '.',
            paints[id].name + ' se desbloquea con ' + paints[id].need + ' estrellas. Tienes ' + g.points + '.',
          )
          return
        }
        o.paint = id
        break
      case 'full':
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
        else
          document.documentElement
            .requestFullscreen?.()
            .catch(() => g.say(tr('Full screen unavailable', 'Pantalla completa no disponible')))
        return
      case 'hide':
        this.command('hide')
        return
      case 'capture':
        this.capture()
        return
      default:
        return
    }
    if (info && g.active) g.say(info, '', 1.5)
    if (
      [
        'quality',
        'units',
        'motionBlur',
        'steer',
        'line',
        'ghost',
        'camera',
        'lights',
        'weather',
        'haptics',
        'sound',
        'music',
        'paint',
        'stripes',
      ].includes(cmd)
    )
      g.save.persistOptions()
    const redraw = g.screen !== before || (!g.playing && !g.replay)
    if (redraw) {
      this.show()
      if (
        g.screen === before &&
        (cmd === 'language' || ['settings', 'garage', 'map', 'events', 'courier', 'photo'].includes(before))
      ) {
        const control = this.layer.querySelector<HTMLButtonElement>('[data-act="' + escapeText(action) + '"]')
        control?.focus({ preventScroll: true })
        if (scroll !== undefined) {
          this.layer.querySelector('.simple')!.scrollTop = scroll
          control?.scrollIntoView({ block: 'nearest' })
        }
      }
    }
    this.dirty = true
  }
}
