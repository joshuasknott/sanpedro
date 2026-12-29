import { clamp } from '../math.ts'
import { neutral, type Input } from './physics.ts'

export type Action =
  | 'cancel'
  | 'map'
  | 'camera'
  | 'reset'
  | 'walk'
  | 'skim'
  | 'horn'
  | 'photo'
  | 'sound'
  | 'lights'
  | 'weather'
  | 'music'
  | 'hide'
  | 'restart'
  | 'help'
  | 'confirm'
  | 'next'
  | 'prev'
  | 'left'
  | 'right'
  | 'trials'
  | 'full'

const commands: Record<string, Action> = {
  Escape: 'cancel',
  KeyP: 'cancel',
  KeyM: 'map',
  KeyC: 'camera',
  KeyR: 'reset',
  KeyE: 'walk',
  KeyH: 'horn',
  KeyK: 'skim',
  KeyV: 'photo',
  KeyB: 'music',
  KeyN: 'sound',
  KeyT: 'lights',
  KeyJ: 'weather',
  KeyU: 'hide',
  KeyY: 'restart',
  KeyF: 'full',
  Slash: 'help',
  KeyG: 'trials',
}
const controller: [number, Action][] = [
  [1, 'cancel'],
  [2, 'walk'],
  [3, 'camera'],
  [4, 'horn'],
  [8, 'map'],
  [9, 'cancel'],
  [10, 'reset'],
  [12, 'prev'],
  [13, 'next'],
  [14, 'left'],
  [15, 'right'],
]

const triggerDown = (value: number) => value > 0.5

type Touch = { id: number; key: string; start: number; end: number; sampled: boolean }

export class Controls {
  private keys = new Set<string>()
  private touches: Touch[] = []
  private walking: () => boolean
  private onFoot = false
  private bolt?: HTMLElement | null
  private runPointer?: number
  private touchRun = false
  private gamepad: boolean[] = []
  private menuConfirm = false
  private gamepadAllowed = true
  private padIndex?: number
  private lastPoll?: number
  private waitForRelease = false
  private axisDead = [0.15, 0.15, 0.15, 0.15]
  private padInput = neutral()
  private applied = neutral()
  private pending: { at: number; input: Input }[] = []
  private enabled = true
  private gesture = new Map<number, { x: number; y: number; threshold: number }>()
  private command: (action: Action) => void
  private look: (x: number, y: number) => void
  private gameLayer: () => boolean
  connected = false
  hapticPad?: Gamepad

  constructor(
    canvas: HTMLElement,
    pad: HTMLElement,
    gameLayer: () => boolean,
    command: (action: Action) => void,
    look: (x: number, y: number) => void,
    zoom: (value: number) => void,
    tapThreshold: () => number = () => 0,
    walking?: () => boolean,
  ) {
    this.command = command
    this.look = look
    this.gameLayer = gameLayer
    this.walking = walking ?? (() => false)
    if (walking) this.bolt = pad.querySelector('[data-key="ShiftLeft"]')
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.code
      // Leave native editing and link activation to the browser.
      const target = (e.target as Element | null)?.tagName
      if (target === 'INPUT' && k !== 'Escape') {
        // On the replay timeline keep native stepping, Home and End, and
        // allow the player to switch view or save the selected frame.
        if ((e.target as HTMLInputElement).type !== 'range' || !['KeyC', 'KeyU', 'KeyV', 'Enter'].includes(k))
          return
      }
      if (target === 'A' && k === 'Enter') return
      // A key held through an interruption can keep generating repeats.
      if (e.repeat && !this.keys.has(k)) {
        e.preventDefault()
        return
      }
      // A keyboard-focused toolbar button owns Space, even during a
      // round. Keep the dedicated hold controls in the simulation.
      if (
        k === 'Space' &&
        document.activeElement instanceof HTMLButtonElement &&
        (!gameLayer() || document.activeElement.hasAttribute('data-act'))
      )
        return
      if (gameLayer() && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k))
        e.preventDefault()
      this.keys.add(k)
      if (e.repeat) return
      this.record(e.timeStamp)
      if (commands[k]) {
        e.preventDefault()
        command(commands[k])
      } else if (!gameLayer() && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
        e.preventDefault()
        if (k === 'ArrowLeft' || k === 'ArrowRight') command(k === 'ArrowLeft' ? 'left' : 'right')
        else command(k === 'ArrowDown' ? 'next' : 'prev')
      } else if (k === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
        e.preventDefault()
        command('confirm')
      }
    })
    window.addEventListener('keyup', (e) => {
      if (this.keys.delete(e.code)) this.record(e.timeStamp)
    })
    pad.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')
      if (!cell) return
      e.preventDefault()
      cell.setPointerCapture(e.pointerId)
      cell.classList.add('held')
      this.syncWalking()
      if (this.onFoot && cell === this.bolt && e.pointerType === 'touch') {
        this.runPointer = e.pointerId
        return
      }
      if (this.touches.length >= 16) this.touches = this.touches.filter((t) => t.end === Infinity)
      this.touches.push({
        id: e.pointerId,
        key: cell.dataset.key!,
        start: e.timeStamp,
        end: Infinity,
        sampled: false,
      })
    })
    const release = (e: PointerEvent) => {
      const runTap = this.runPointer === e.pointerId
      if (runTap && e.type === 'pointerup') this.setRun(this.walking() && !this.touchRun)
      // Capture loss after a normal up is harmless. Cancellation discards
      // only this contact, even if another finger already completed a tap.
      const touch = this.touches.find((t) => t.id === e.pointerId && t.end === Infinity)
      if (e.type === 'pointercancel' || (e.type === 'lostpointercapture' && (touch || runTap))) this.setRun(false)
      if (touch) {
        if (e.type === 'pointerup') touch.end = e.timeStamp
        else this.touches.splice(this.touches.indexOf(touch), 1)
      }
      const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')
      cell?.classList.remove('held')
    }
    for (const evt of ['pointercancel', 'pointerup', 'lostpointercapture'] as const)
      pad.addEventListener(evt, release)
    // Assistive activation can dispatch a click without any pointer events.
    this.bolt?.addEventListener('click', (e) => {
      if (e.detail !== 0 || !this.enabled) return
      this.syncWalking()
      if (this.onFoot) this.setRun(!this.touchRun)
    })
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.button !== 0) return
      if (this.gesture.size >= 2) return
      this.gesture.set(e.pointerId, { x: e.clientX, y: e.clientY, threshold: tapThreshold() })
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      const p = this.gesture.get(e.pointerId)
      if (!p) return
      if (this.gesture.size === 2) {
        const other = [...this.gesture.values()].find((x) => x !== p)!
        const before = Math.max(12, Math.hypot(other.x - p.x, other.y - p.y))
        const after = Math.max(12, Math.hypot(other.x - e.clientX, other.y - e.clientY))
        zoom(Math.log(before / after) / 0.0012)
        other.threshold = 0
      } else {
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y
        if (p.threshold > 0 && Math.hypot(dx, dy) < p.threshold) return
        this.look(dx, dy)
      }
      p.threshold = 0
      p.x = e.clientX
      p.y = e.clientY
    })
    canvas.addEventListener('lostpointercapture', (e) => {
      this.gesture.delete(e.pointerId)
    })
    canvas.addEventListener('pointercancel', () => this.setRun(false))
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (this.enabled) zoom(e.deltaY)
      },
      { passive: false },
    )
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (enabled) return
    this.setRun(false)
    this.keys.clear()
    this.touches.length = 0
    this.gesture.clear()
    this.hapticPad = undefined
    this.requireNeutralPad()
    this.padInput = neutral()
    this.resetInput(neutral())
    document.querySelectorAll('.held').forEach((el) => el.classList.remove('held'))
  }

  private setRun(run: boolean) {
    this.runPointer = undefined
    this.touchRun = run
    if (this.onFoot) this.bolt?.setAttribute('aria-pressed', String(run))
    else this.bolt?.removeAttribute('aria-pressed')
  }

  private syncWalking(reset = false) {
    const walking = this.walking()
    if (this.onFoot === walking) {
      if (reset) this.setRun(false)
      return
    }
    this.onFoot = walking
    this.setRun(false)
    // A held driving boost must not become a run when stepping out.
    this.touches = this.touches.filter((t) => t.key !== 'ShiftLeft')
  }

  private requireNeutralPad() {
    this.gamepad = []
    this.menuConfirm = false
    this.waitForRelease = true
    this.axisDead = [1, 0.15, 1, 1]
    this.lastPoll = undefined
  }

  private current(keys = this.keys, pad = this.padInput): Input {
    const held = (k: string, alt = '') => keys.has(k) || keys.has(alt)
    return {
      ...pad,
      gas: Math.max(+held('KeyW', 'ArrowUp'), pad.gas),
      brake: Math.max(+held('KeyS', 'ArrowDown'), pad.brake),
      steer: clamp(+held('KeyA', 'ArrowLeft') - +held('KeyD', 'ArrowRight') + pad.steer, -1, 1),
      slide: held('Space') || pad.slide,
      boost: held('ShiftLeft', 'ShiftRight') || pad.boost,
      lookBack: held('KeyQ') || pad.lookBack,
    }
  }

  // A reset or vehicle change invalidates old taps, not continuous holds.
  flush(input = this.current()) {
    this.syncWalking(true)
    this.syncInput(input)
  }

  private syncInput(input: Input) {
    this.resetInput(input)
    if (this.touches.length) this.touches = this.touches.filter((t) => t.end === Infinity)
  }

  private withTouches(input: Input, time?: number): Input {
    if (!this.touches.length) return input
    const keys = new Set<string>()
    for (let i = this.touches.length - 1; i >= 0; i--) {
      const touch = this.touches[i]
      if (time === undefined) {
        if (touch.end === Infinity) keys.add(touch.key)
      } else if (touch.start <= time) {
        // Sample even a sub-tick tap once, then retire it on release.
        if (!touch.sampled || touch.end > time) keys.add(touch.key)
        touch.sampled = true
        if (touch.end <= time) this.touches.splice(i, 1)
      }
    }
    // Only touch pedals inherit the toggle. Keyboard and gamepad still require a hold.
    if (this.touchRun && (keys.has('KeyW') || keys.has('KeyS'))) keys.add('ShiftLeft')
    return this.current(keys, input)
  }

  private resetInput(input: Input) {
    this.pending.length = 0
    this.applied = input
  }

  private record(at: number, input = this.current(), sampledAt = at) {
    if (!this.gameLayer()) return this.resetInput(input)
    const tail = this.pending.at(-1)
    const last = tail?.input ?? this.applied
    // Keep the latest analogue sample without building up latency above 120Hz.
    // Changes of direction, buttons or golf trigger thresholds are discrete.
    if (
      input.slide === last.slide &&
      input.boost === last.boost &&
      Math.sign(input.steer) === Math.sign(last.steer) &&
      triggerDown(input.gas) === triggerDown(last.gas) &&
      triggerDown(input.brake) === triggerDown(last.brake)
    ) {
      if (tail) {
        input.slideAt = last.slideAt
        input.slideCancelled = last.slideCancelled
        tail.input = input
      } else this.applied = input
      return
    }
    if (input.slide !== last.slide) input.slideAt = sampledAt
    // Discard a flood rather than play a backlog of stale steering or pedals.
    if (this.pending.length >= 16) return this.resetInput(input)
    this.pending.push({ at, input })
  }

  // Keep even a sub-tick press for one step, including a controller sample
  // from a high refresh frame in which the accumulator never ran physics.
  tick(end: number): Input {
    if (this.pending.length && this.pending[0].at <= end) this.applied = this.pending.shift()!.input
    return this.withTouches(this.applied, end)
  }

  read(dt: number, frameTime?: number): Input {
    if (!this.enabled) return neutral()
    let pad: Gamepad | null | undefined
    if (this.gamepadAllowed) {
      try {
        pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
      } catch {
        this.gamepadAllowed = false
      } // Embeds can disable this API via Permissions Policy.
    }
    const lostPad = this.connected && (!pad || pad.index !== this.padIndex)
    const cancelSlide = lostPad && this.padInput.slide
    if (lostPad) this.requireNeutralPad()
    this.padIndex = pad?.index
    this.connected = !!pad
    const previousPoll = this.lastPoll
    this.lastPoll = pad ? frameTime : undefined
    // Require released buttons and pedals after focus loss. A drifting stick
    // must not lock out menu navigation, acceleration or a golf swing.
    const recovering = this.waitForRelease
    if (pad && recovering) {
      this.waitForRelease = pad.buttons.some((b) => b.pressed || b.value > 0.1)
      if (this.waitForRelease) pad = undefined
    }
    // A held stick stays blocked until near centre. If it rests just outside
    // the normal dead zone, widen that axis alone for this focus session.
    if (pad && this.axisDead.includes(1)) {
      for (const n of [0, 2, 3]) {
        const raw = Math.abs(pad.axes[n] ?? 0)
        if (this.axisDead[n] === 1 && raw <= 0.22) this.axisDead[n] = raw > 0.15 ? 0.22 : 0.15
      }
    }
    if (recovering) pad = undefined
    const btn = (n: number) => !!pad?.buttons[n]?.pressed
    const press = (n: number) => pad?.buttons[n]?.value ?? 0
    const axis = (n: number) => {
      const dead = this.axisDead[n]
      if (!pad || dead === 1) return 0
      const raw = pad.axes[n] ?? 0
      return Math.sign(raw) * clamp((Math.abs(raw) - dead) / (1 - dead))
    }
    if (pad) {
      for (const [index, action] of controller) if (btn(index) && !this.gamepad[index]) this.command(action)
      if (btn(0) && !this.gamepad[0] && !this.gameLayer()) {
        this.menuConfirm = true
        this.command('confirm')
      }
      this.gamepad = pad.buttons.map((b) => b.pressed)
      const x = axis(2),
        y = axis(3)
      if (x || y) this.look(x * dt * 530, y * dt * 385)
    } else if (this.gamepad.length) this.gamepad = []
    if (!btn(0)) this.menuConfirm = false
    // Raw button and stick values may still be blocked after a menu or blur.
    this.hapticPad = pad && !this.menuConfirm && this.axisDead[0] !== 1 && this.gameLayer() ? pad : undefined
    this.padInput = {
      gas: press(7),
      brake: press(6),
      steer: -axis(0),
      slide: btn(0) && !this.menuConfirm,
      boost: btn(5),
      lookBack: btn(11),
    }
    const input = this.current()
    if (cancelSlide && !input.slide) input.slideCancelled = true
    // Direct reads (e.g. scripted captures) use the instantaneous state.
    this.syncWalking()
    if (frameTime === undefined || !this.gameLayer()) this.syncInput(input)
    else {
      // The physics window is clamped, but a device report can belong to
      // the full interval between polls. Reject stale or future timestamps.
      const start = frameTime - dt * 1000
      const stamp = pad?.timestamp ?? 0
      const fresh = stamp > 0 && stamp > (previousPoll ?? start) && stamp <= frameTime
      this.record(start, input, fresh ? stamp : frameTime)
      // Collapse only the part of a stall outside the simulated interval.
      // Retain edge timestamps so the clamp cannot turn a tap into a hold.
      if (dt >= 0.12) {
        while (this.pending.length && this.pending[0].at < start) {
          const next = this.pending.shift()!.input
          if (next.slide === this.applied.slide) {
            next.slideAt = this.applied.slideAt
            next.slideCancelled = this.applied.slideCancelled
          }
          this.applied = next
        }
        this.touches = this.touches.filter((t) => t.end > start)
      }
    }
    return this.withTouches(input)
  }
}
