// Clocked from displayed frame intervals, never from simulated vehicle time.
// Long frames affect the next decision, but a background tab or warp cannot
// make the governor drop several levels at once.
export class AutoQuality {
  readonly initial: number
  level: number
  private warm = 0
  private severe = 0
  private frames = 0
  private span = 0
  private stable = 0
  private retry = 0
  private delay = 12
  private upgraded = false

  constructor(compact: boolean, memoryGB?: number) {
    this.initial = compact ? 1 : 2
    // On small-memory desktops, let real frame times confirm headroom before
    // allocating the HDR, depth and AO targets. An absent hint changes nothing.
    this.level = memoryGB && memoryGB > 0 && memoryGB <= 4 ? 1 : this.initial
  }
  reset() {
    this.warm = this.span = this.stable = this.frames = this.severe = 0
  }
  private reduce() {
    // A failed upgrade in dense scenery warrants a longer settling period.
    if (this.upgraded && this.warm < 14) this.delay = Math.min(90, this.delay * 2)
    this.upgraded = false
    this.retry = this.delay
    this.level--
    this.reset()
  }
  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    dt = Math.min(0.25, dt)
    this.retry = Math.max(0, this.retry - dt)
    this.warm += dt
    // A dense intersection can make steering difficult long before the
    // ordinary sample ends. Ignore loading stalls and isolated long frames.
    if (this.warm > 0.48 && this.level > 0) {
      this.severe = dt >= 1 / 22 ? this.severe + Math.min(dt, 0.14) : Math.max(0, this.severe - dt * 2)
      if (this.severe >= 0.78) {
        this.reduce()
        return
      }
    }
    if (this.warm < 1.5) return
    this.span += dt
    this.frames++
    if (this.span < 2) return
    const fps = this.frames / this.span
    const recovering = this.level < this.initial
    if (fps < 42 && this.level > 0) {
      this.reduce()
    } else {
      const headroom = fps > 72 || (recovering && fps >= 56)
      this.stable = headroom ? this.stable + this.span : 0
      if (this.stable >= (recovering ? 8 : 16) && this.retry === 0 && this.level < 3) {
        this.level++
        this.upgraded = true
        this.reset()
      }
      // Fast frames at the cheaper level do not demonstrate that the next
      // level is affordable. Forgive old failures after a stable upgrade.
      if (this.upgraded && this.warm > 40 && fps >= 50) this.delay = 12
    }
    this.span = this.frames = 0
  }
}
