// Pointer capture has to survive an additional finger on an aim button.
// A cancelled gesture or another pointer lifting must never release a shot.
interface AimControl {
  hold(direction: number, source: symbol): void
  pan(delta: number): void
  press(source?: symbol, at?: number): void
  release(source?: symbol, at?: number): void
  cancelSwing(source?: symbol): void
}
export function bindHold(layer: HTMLElement, control: AimControl) {
  for (const b of layer.querySelectorAll<HTMLButtonElement>('[data-swing],[data-turn]')) {
    const source = Symbol()
    let active: number | undefined
    const direction = Number(b.dataset.turn) || 0
    b.onpointerdown = (e) => {
      if (e.button !== 0 || active !== undefined) return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      active = e.pointerId
      if (direction) control.hold(direction, source)
      else control.press(source, e.timeStamp)
    }
    const finish = (e: PointerEvent, released: boolean) => {
      if (active !== e.pointerId) return
      // Normal up also drops capture. Consume the pointer before either callback.
      active = undefined
      if (direction) control.hold(0, source)
      else if (released) control.release(source, e.timeStamp)
      else control.cancelSwing(source)
    }
    b.onpointerup = (e) => finish(e, e.button === 0)
    b.onpointercancel = b.onlostpointercapture = (e) => finish(e, false)
    b.onclick = (e) => {
      if (e.detail) return
      if (direction) control.pan(direction * 0.01)
      else {
        control.press()
        control.release()
      }
    }
  }
}
