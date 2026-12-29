import { clamp } from '../math.ts'
import { golfStars } from '../links/round.ts'
import { rounds } from './courier.ts'
import type { Race } from './events.ts'
import { medal, paints, spots } from './events.ts'

export const tracks = ['Paseo', 'Levante', 'Brisa'] as const
export const lights = ['day', 'evening', 'night'] as const
export const lightNames = { day: 'Daylight', evening: 'Golden hour', night: 'Moonlight' }
export type Quality = 'Auto' | 'Eco' | 'High' | 'Ultra'
export const settings = ['Auto', 'Eco', 'High', 'Ultra'] as const
export const rivals = ['Auto', 'Bronze', 'Silver', 'Gold', 'Solo'] as const
export type Rival = (typeof rivals)[number]
export interface Options {
  muted: boolean
  rain: boolean
  haptics: boolean
  motionBlur: boolean
  lighting: (typeof lights)[number]
  camera: number
  followOnFoot: boolean
  racingStripes: boolean
  quality: Quality
  steering: boolean
  guidance: boolean
  rival: Rival
  paint: number
  music: boolean
  track: number
  units: 'km/h' | 'mph'
}

export interface RecordRun {
  time: number
  splits: number[]
}

const storageKey = 'alcantara.riviera.1'
const optionsKey = storageKey + '.options'
const defaults: Options = {
  muted: false,
  rain: false,
  haptics: true,
  motionBlur: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  lighting: 'day',
  camera: 0,
  followOnFoot: false,
  racingStripes: false,
  quality: 'Auto',
  steering: true,
  guidance: true,
  rival: 'Auto',
  paint: 0,
  music: false,
  track: 0,
  units: 'km/h',
}

type SkimRecord = { count: number; metres: number }
function betterThrow(next: SkimRecord, best?: SkimRecord) {
  return !best || next.count > best.count || (next.count === best.count && next.metres > best.metres)
}

export class Journal {
  readonly options: Options = { ...defaults }
  records: Record<string, RecordRun> = {}
  wins: Record<string, number> = {}
  deliveries: Record<string, { rating: number; score: number }> = {}
  found = new Set<number>()
  skim?: SkimRecord
  bestSlide = 0
  golf = 0
  saved = true
  private storage?: Storage
  private localGhost?: { id: string; time: number; ghost: number[] }
  constructor() {
    let opts
    try {
      if (typeof window === 'undefined') return
      this.storage = window.localStorage
      const raw = this.storage.getItem(storageKey)
      if (raw) {
        const obj = JSON.parse(raw)
        this.merge(obj)
        opts = obj.options
      }
    } catch {
      this.saved = false
    }
    // A fresh profile may have preferences but no progress. Older saves
    // carry preferences inside the journal, so keep those as a fallback.
    try {
      const raw = this.storage?.getItem(optionsKey)
      if (raw) {
        const preferences = JSON.parse(raw)
        if (preferences && typeof preferences === 'object' && !Array.isArray(preferences)) opts = preferences
      }
    } catch {
      /* Unreadable preferences do not invalidate progress. */
    }
    if (opts) {
      const o = this.options
      for (const k of [
        'muted',
        'rain',
        'haptics',
        'motionBlur',
        'steering',
        'guidance',
        'music',
        'followOnFoot',
        'racingStripes',
      ] as const) {
        if (typeof opts[k] === 'boolean') o[k] = opts[k]
      }
      if (lights.includes(opts.lighting)) o.lighting = opts.lighting
      if (rivals.includes(opts.rival)) o.rival = opts.rival
      if (settings.includes(opts.quality)) o.quality = opts.quality
      if (opts.units === 'mph') o.units = 'mph'
      if (Number.isInteger(opts.track)) o.track = clamp(opts.track, 0, tracks.length - 1)
      if (Number.isInteger(opts.camera)) o.camera = clamp(opts.camera, 0, 2)
      if (Number.isInteger(opts.paint)) o.paint = clamp(opts.paint, 0, paints.length - 1)
    }
  }
  // A tab can remain open while a player earns a better time elsewhere. Read
  // the latest progress at the save boundary.
  private merge(
    obj: Partial<Pick<Journal, 'bestSlide' | 'skim' | 'golf' | 'records' | 'deliveries' | 'wins'>> & {
      found?: unknown
    },
  ) {
    if (!obj) return
    if (Array.isArray(obj.found))
      for (const id of obj.found) {
        if (Number.isInteger(id) && id >= 0 && id < spots.length) this.found.add(id)
      }
    const golf = obj.golf ?? 0
    if (Number.isInteger(golf) && golf >= 4 && golf <= 24 && (!this.golf || golf < this.golf)) this.golf = golf
    const record = obj.skim
    if (
      record &&
      Number.isInteger(record.count) &&
      record.count > 0 &&
      record.count <= 18 &&
      Number.isFinite(record.metres) &&
      record.metres > 0 &&
      record.metres < 200 &&
      betterThrow(record, this.skim)
    ) {
      this.skim = { count: record.count, metres: record.metres }
    }
    this.bestSlide = Math.max(this.bestSlide, (obj.bestSlide ?? 0) | 0)
    for (const round of rounds) {
      const saved = obj.deliveries?.[round.id],
        local = this.deliveries[round.id]
      if (
        saved &&
        Number.isInteger(saved.rating) &&
        saved.rating >= 1 &&
        saved.rating <= 3 &&
        Number.isInteger(saved.score) &&
        saved.score > 0 &&
        saved.score <= round.stops.length * 1500
      ) {
        this.deliveries[round.id] = {
          rating: Math.max(saved.rating, local?.rating ?? 0),
          score: Math.max(saved.score, local?.score ?? 0),
        }
      }
    }
    for (const [id, time] of Object.entries(obj.wins ?? {})) {
      if (
        /^[a-z]+$/.test(id) &&
        Number.isFinite(time) &&
        time > 0 &&
        (!Object.hasOwn(this.wins, id) || time < this.wins[id])
      )
        this.wins[id] = time
    }
    for (const [id, rec] of Object.entries(obj.records ?? {})) {
      if (
        /^[a-z]+$/.test(id) &&
        Number.isFinite(rec?.time) &&
        rec.time > 0 &&
        Array.isArray(rec.splits) &&
        rec.splits.every(Number.isFinite) &&
        (!Object.hasOwn(this.records, id) || rec.time < this.records[id].time)
      ) {
        this.records[id] = { time: rec.time, splits: rec.splits }
      }
    }
  }
  points(races: Race[]) {
    return (
      this.found.size +
      this.deliveryStars +
      golfStars(this.golf) +
      races.reduce((n, race) => n + medal(race, this.records[race.id]?.time ?? 0), 0)
    )
  }
  get deliveryStars() {
    return Object.values(this.deliveries).reduce((s, d) => s + d.rating, 0)
  }
  // A settings change must never write a snapshot of another tab's progress.
  persistOptions() {
    try {
      this.storage?.setItem(optionsKey, JSON.stringify(this.options))
    } catch {
      this.saved = false
    }
  }
  // Compare results only after merging progress from other tabs. Return false
  // from the callback to skip a redundant write. Offline gains still count.
  persist(update?: () => boolean) {
    let options = this.options
    try {
      const latest = this.storage?.getItem(storageKey)
      if (latest)
        try {
          const obj = JSON.parse(latest)
          this.merge(obj)
          if (update && obj.options) options = obj.options
        } catch {
          /* A new save can replace unreadable data. */
        }
    } catch {
      this.saved = false
      update?.()
      return
    }
    if (update && !update()) return
    try {
      this.storage?.setItem(
        storageKey,
        JSON.stringify({
          options,
          golf: this.golf,
          wins: this.wins,
          deliveries: this.deliveries,
          records: this.records,
          found: [...this.found],
          skim: this.skim,
          bestSlide: this.bestSlide,
        }),
      )
      this.saved = !!this.storage
    } catch {
      this.saved = false
    }
  }
  saveThrow(count: number, range: number) {
    const shot = { count, metres: Math.round(range * 10) / 10 }
    let best = false
    if (count > 0)
      this.persist(() => {
        if (!betterThrow(shot, this.skim)) return false
        this.skim = shot
        best = true
        return true
      })
    return best
  }
  saveGhost(id: string, time: number, ghost: number[]) {
    if (this.records[id]?.time !== time) return
    // An offline best can be replayed here, but must not replace a saved ghost.
    this.localGhost = { id, time, ghost }
    if (!this.saved || !this.storage) return
    try {
      const latest = this.storage.getItem(storageKey)
      if (!latest || JSON.parse(latest)?.records?.[id]?.time !== time) return
      this.storage.setItem(storageKey + '.' + id, JSON.stringify({ time, ghost }))
      this.localGhost = undefined
    } catch {
      /* Timings take precedence on a full device. */
    }
  }
  loadGhost(id: string): number[] {
    try {
      const { time, ghost } =
        this.localGhost?.id === id && this.localGhost.time === this.records[id]?.time
          ? this.localGhost
          : JSON.parse(this.storage?.getItem(storageKey + '.' + id) || '{}')
      if (
        time > 0 &&
        time === this.records[id]?.time &&
        Array.isArray(ghost) &&
        ghost.length % 3 === 0 &&
        ghost.length <= 120000 &&
        ghost.every(Number.isFinite)
      )
        return ghost
    } catch {
      /* Storage can be disabled in an embedded browser. */
    }
    return []
  }
}
