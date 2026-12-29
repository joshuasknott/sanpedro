import { tr } from './i18n.ts'
import { assetURL } from './files.ts'
import { clamp } from './math.ts'
import { tracks } from './game/save.ts'
import { Haptics } from './game/haptics.ts'
import { Controls } from './game/controls.ts'
import type { Input } from './game/physics.ts'
import { fixedDt } from './game/physics.ts'
import { DriveAudio, opponentSound, footSound } from './sound/index.ts'
import { savePhoto } from './ui/album.ts'
import { Interface } from './ui/panel.ts'
import { WorldView } from './view/scene.ts'
import type { Assets } from './world/assets.ts'

type GraphicsStatus = (state: 'lost' | 'failed' | 'ready') => void

export class GameApp {
  readonly view: WorldView
  readonly ui: Interface
  readonly controls: Controls
  readonly sound = new DriveAudio()
  private haptics = new Haptics()
  private canvas: HTMLCanvasElement
  private stereo?: HTMLAudioElement
  private nowPlaying = -1
  private stereoAllowed = false
  private simulation = 0
  private previous = -1
  private rendered = -1
  private raf = 0
  private running = false
  private interrupted = false
  private lost = false
  private graphics?: GraphicsStatus
  private paused = false
  private playing = false
  private lastScreen = ''
  private cooldown = 0
  get game() {
    return this.view.game
  }

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, assets: Assets, graphics?: GraphicsStatus) {
    this.canvas = canvas
    this.graphics = graphics
    const w = (this.view = new WorldView(canvas, assets))
    const ui = (this.ui = new Interface(
      w,
      root,
      () => this.unlock(),
      () => this.capture(),
      () => this.controls.flush(),
    ))
    this.controls = new Controls(
      canvas,
      ui.pad,
      () => this.game.playing && !this.game.replay,
      (key) => ui.command(key),
      (x, y) => {
        if (this.game.screen === 'skim') this.game.skim?.pan(-x * 0.00155)
        else if (this.game.screen === 'golf') this.game.golf?.pan(-x * 0.00155)
        else if (ui.cameraControls) {
          w.rig.drag(x, y)
          ui.dirty = true
        }
      },
      (delta) => {
        if (this.game.screen === 'photo' || this.game.replay) {
          w.rig.scroll(delta)
          ui.dirty = true
        }
      },
      () => (this.game.replay ? 5 : ui.focusTolerance),
      () => this.game.active && this.game.walking,
    )
    canvas.addEventListener('click', () => {
      if (!this.interrupted) ui.reveal()
    })
    window.addEventListener('resize', () => {
      if (!this.lost) {
        w.resize()
        ui.resize()
      }
    })
    this.bindAudioGestures(window)

    let focused = document.hasFocus()
    const activity = () => {
      this.interrupted = this.lost || !focused || document.hidden
      this.previous = this.rendered = -1
      this.simulation = 0
      ui.dirty = true
      root.inert = this.interrupted
      this.controls.setEnabled(!this.interrupted)
      if (this.interrupted) {
        this.haptics.stop()
        if (this.game.replay) this.game.replay.paused = true
        else if (this.game.playing) ui.handle('pause')
        this.updateSound(0)
      }
    }
    window.addEventListener('blur', () => {
      focused = false
      activity()
    })
    window.addEventListener('focus', () => {
      focused = true
      activity()
    })
    document.addEventListener('visibilitychange', activity)
    activity()

    // Three registers its context handlers when WorldView is constructed.
    // Keep the session and the intent to run, including during first paint.
    canvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault()
      this.lost = true
      cancelAnimationFrame(this.raf)
      this.graphics?.('lost')
      activity()
      w.releaseGraphics()
    })
    canvas.addEventListener('webglcontextrestored', () => {
      const gl = w.renderer.getContext()
      if (!this.lost || gl.isContextLost()) return
      try {
        w.restoreGraphics()
        ui.resize()
        this.lost = false
        this.render(0, 0)
        if (this.running && !gl.isContextLost()) w.prepareRoad()
        if (gl.isContextLost()) return
      } catch (error) {
        this.lost = true
        if (!gl.isContextLost()) {
          console.error(error)
          this.graphics?.('failed')
        }
        return
      }
      activity()
      if (this.running) this.start()
    })
  }

  private bindAudioGestures(target: Window) {
    target.addEventListener('keydown', (e) => {
      if (!e.repeat) this.unlock()
    })
    target.addEventListener('pointerdown', () => this.unlock())
    // A captured pedal or drag may never click. Some touch browsers grant
    // activation only on release. DriveAudio reuses an already running graph.
    target.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') this.unlock()
      },
      true,
    )
  }

  private unlock() {
    if (this.interrupted) return
    // A browser may pause either audio path independently. Retry on a
    // gesture, never from a focus notification or every animation frame.
    this.stereoAllowed = true
    if (this.stereo?.paused) this.playing = false
    void this.sound.unlock().catch(() => {})
  }

  private updateSound(dt: number) {
    const g = this.game,
      v = g.replay?.car ?? g.car,
      o = g.options,
      p = g.focus
    const paused = this.interrupted || !g.playing
    this.sound.setMuted(o.muted || this.interrupted)
    if (this.paused !== paused) {
      this.paused = paused
      this.sound.setPaused(paused)
    }
    this.haptics.update(g, this.controls.hapticPad, o.haptics && !paused && !g.replay)
    for (const cue of g.cues) {
      this.sound.cue(cue)
    }
    g.cues.length = 0
    const music = !!(this.stereoAllowed && o.music && !o.muted && !g.walking && !paused)
    if (music !== this.playing || (music && o.track !== this.nowPlaying)) {
      this.playing = music
      if (!music) {
        this.stereo?.pause()
        return
      }
      if (!this.stereo) {
        this.stereo = document.querySelector<HTMLAudioElement>('#stereo') ?? new Audio()
        this.stereo.volume = 0.34
        this.stereo.addEventListener('ended', () => {
          o.track = (o.track + 1) % tracks.length
          this.playing = false
        })
      }
      if (this.nowPlaying !== o.track) {
        this.nowPlaying = o.track
        this.stereo.src = assetURL('audio/' + tracks[o.track].toLowerCase() + '.mp3')
      }
      this.stereo.play().catch((e: DOMException) => {
        if (!this.playing || !this.stereo?.paused) return
        this.playing = false
        if (e.name === 'AbortError' || e.name === 'NotAllowedError') {
          this.stereoAllowed = false
          return
        }
        o.music = false
        if (g.active) g.say(tr('Stereo unavailable', 'Radio no disponible'))
      })
    }
    if (paused) return
    this.sound.update({
      rain: o.rain,
      cockpit: g.replay ? g.replay.view === 'cockpit' : !g.walking && o.camera === 2,
      foot: footSound(g),
      indicator: o.camera === 2 ? g.signal : 0,
      opponent: opponentSound(v, g.replay?.rival ?? g.trial?.duel?.rival),
      speed: v.speed,
      rpm: v.rpm,
      throttle: v.throttle,
      slip: v.slip,
      boost: v.boosting,
      brake: v.braking,
      gear: v.gear,
      offroad: v.offroad,
      walking: g.walking,
      sea: clamp(1 - (g.streets.shore(p.x) - p.z) / 165),
      dt,
    })
  }

  advance(dt: number, input: Input, frameTime?: number) {
    const g = this.game
    if (this.lastScreen !== g.screen) {
      this.lastScreen = g.screen
      this.simulation = 0
      this.ui.dirty = true
    }
    const before = g.sceneTime
    if (g.playing) {
      this.simulation += dt
      while (this.simulation + 1e-9 >= fixedDt && g.playing) {
        // Scripted captures supply their own constant input. Live controls can
        // change between two ticks in the same animation frame.
        const tick =
          frameTime === undefined ? input : this.controls.tick(frameTime - (this.simulation - fixedDt) * 1000)
        g.step(fixedDt, tick)
        if (!g.replay && g.car.impact) this.view.rig.bump(g.car.impact)
        this.simulation -= fixedDt
      }
    }
    this.updateSound(dt)
    if (this.ui.needsDisplay) this.ui.show()
    if (g.active) this.ui.hud.draw(dt, this.controls.connected)
    this.ui.drawActivity?.(this.controls.connected)
    return g.sceneTime - before
  }

  render(dt: number, motion: number, backward = false) {
    if (this.lost) return
    this.view.prepare(dt, motion, backward)
    try {
      this.view.draw(motion)
    } catch (error) {
      // Context loss may be reported by GL before the DOM event arrives.
      if (!this.view.renderer.getContext().isContextLost()) throw error
      return
    }
    this.ui.dirty = false
  }
  private frame = (t: number) => {
    if (!this.running || this.lost) return
    this.raf = requestAnimationFrame(this.frame)
    if (this.interrupted) return
    const elapsed = this.previous < 0 ? 0 : (t - this.previous) * 0.001
    this.previous = t
    const dt = clamp(elapsed, 0, 0.12)
    const controls = this.controls.read(dt, t)
    const motion = this.advance(dt, controls, t)
    const g = this.game
    this.cooldown -= dt
    if (!this.ui.dirty && !g.playing && (g.screen !== 'start' || t - this.rendered < 1000 / 30)) return
    if (this.ui.covered && !this.ui.dirty) return
    this.view.adapt(elapsed)
    this.render(dt, motion, controls.lookBack)
    this.rendered = t
  }

  start() {
    this.running = true
    if (this.lost || this.view.renderer.getContext().isContextLost()) return
    cancelAnimationFrame(this.raf)
    this.view.prepareRoad()
    if (this.view.renderer.getContext().isContextLost()) return
    this.previous = -1
    this.graphics?.('ready')
    this.raf = requestAnimationFrame(this.frame)
  }
  stop() {
    this.haptics.stop()
    this.running = false
    cancelAnimationFrame(this.raf)
  }
  capture() {
    if (this.interrupted || this.cooldown > 0) return
    this.cooldown = 0.45
    const name =
      this.game.streets.district(this.game.focus) + ' - ' + new Date().toISOString().replace(/[:.]/g, '-')
    this.render(0, 0)
    savePhoto(this.canvas, name)
  }
}
