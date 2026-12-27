export const focusTapRadius = 5

// Controls owns pointer capture, orbit and zoom. Observe the same contacts without
// consuming them, and never promote the remaining finger after a pinch to a tap.
export function bindPhotoFocus(
  canvas: HTMLCanvasElement,
  enabled: () => boolean,
  focus: (point: { x: number; y: number }, event: PointerEvent) => void,
) {
  const contacts = new Set<number>()
  let start: PointerEvent | undefined
  let lost = false
  const cancel = () => {
    start = undefined
  }
  const interrupt = () => {
    cancel()
    contacts.clear()
  }
  const moved = (a: PointerEvent, b: PointerEvent) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) >= focusTapRadius
  canvas.addEventListener('pointerdown', (e) => {
    contacts.add(e.pointerId)
    start = contacts.size === 1 && e.button === 0 && !lost && enabled() ? e : undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    if (start?.pointerId === e.pointerId && moved(start, e)) cancel()
  })
  canvas.addEventListener('pointerup', (e) => {
    contacts.delete(e.pointerId)
    const down = start
    cancel()
    if (!down || e.pointerId !== down.pointerId || e.button !== 0 || moved(down, e) || !enabled()) return
    const box = canvas.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    const y = (e.clientY - box.top) / box.height
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) focus({ x, y }, e)
  })
  for (const type of ['pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(type, (e) => {
      contacts.delete(e.pointerId)
      if (start?.pointerId === e.pointerId) cancel()
    })
  canvas.addEventListener('wheel', cancel, { passive: true })
  canvas.addEventListener('webglcontextlost', () => {
    lost = true
    interrupt()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    interrupt()
  })
  canvas.ownerDocument.addEventListener('visibilitychange', interrupt)
  canvas.ownerDocument.defaultView?.addEventListener('blur', interrupt)
  return cancel
}

export function showFocus(layer: HTMLElement, e: PointerEvent) {
  layer.querySelector('.photoFocus')?.remove()
  const mark = document.createElement('span')
  mark.className = 'photoFocus'
  mark.setAttribute('aria-hidden', 'true')
  mark.style.left = e.clientX + 'px'
  mark.style.top = e.clientY + 'px'
  mark.innerHTML =
    '<svg width="42" height="42" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 2H2v9m29-9h9v9M2 31v9h9m20 0h9v-9"/></svg>'
  layer.append(mark)
  // Reduced motion disables the animation, so clean up independently of animationend.
  setTimeout(() => mark.remove(), 800)
}
