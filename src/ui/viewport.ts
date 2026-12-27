import type { Point } from '../math.ts'
import { clamp } from '../math.ts'
import { bounds } from '../game/collision.ts'

type ScreenPoint = { x: number; y: number }

export class Viewport {
  x = -925
  z = 480
  zoom = 1
  scale = 1
  aerial = false

  reset() {
    this.x = -925
    this.z = 480
    this.zoom = 1
  }

  center(p: Point) {
    this.x = clamp(p.x, bounds.minX, bounds.maxX)
    this.z = clamp(p.z, bounds.minZ, bounds.maxZ)
  }

  transform(factor: number, from: ScreenPoint = { x: 0, y: 0 }, to = from) {
    const previous = this.scale
    const next = clamp(this.zoom * factor, 1, 14)
    const scale = (previous * next) / this.zoom
    this.zoom = next
    this.scale = scale
    this.center({ x: this.x + from.x / previous - to.x / scale, z: this.z + from.y / previous - to.y / scale })
  }

  bind(canvas: HTMLCanvasElement, draw: () => void, select: (event: PointerEvent) => void) {
    const points = new Map<number, ScreenPoint>()
    let start: ScreenPoint | undefined
    const pos = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }
    }
    const gesture = () => {
      const [a, b] = points.values()
      if (!b) return { center: a, r: 1 }
      return {
        center: { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 },
        r: Math.max(16, Math.hypot(a.x - b.x, a.y - b.y)),
      }
    }
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.transform(Math.exp(clamp(-e.deltaY * (e.deltaMode === 1 ? 0.028 : 0.00185), -0.65, 0.65)), pos(e))
        draw()
      },
      { passive: false },
    )
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || points.size >= 2) return
      canvas.setPointerCapture(e.pointerId)
      const p = pos(e)
      start = points.size ? undefined : p
      points.set(e.pointerId, p)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!points.has(e.pointerId)) return
      const p = pos(e),
        before = gesture()
      if (start && Math.hypot(p.x - start.x, p.y - start.y) < 5) return
      start = undefined
      points.set(e.pointerId, p)
      const after = gesture()
      this.transform(after.r / before.r, before.center, after.center)
      canvas.classList.add('panning')
      draw()
    })
    const release = (e: PointerEvent) => {
      if (!points.delete(e.pointerId)) return
      if (!points.size) canvas.classList.remove('panning')
      if (start && e.type === 'pointerup') select(e)
      start = undefined
    }
    canvas.addEventListener('pointerup', release)
    canvas.addEventListener('lostpointercapture', release)
    canvas.addEventListener('pointercancel', release)
  }
}
