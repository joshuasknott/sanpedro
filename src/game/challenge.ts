import type { Race } from './events.ts'
import { fixedDt } from './physics.ts'
import { distance } from '../math.ts'

// A link records only the selected course and elapsed ticks at its gates.
// It never carries a save, a screen command or a player identity.
export type Challenge = { id: string; splits: number[]; time: number }

export function canShare(race: Race, splits: number[]) {
  return splits.length === race.gates.length && Math.round(splits.at(-1)! / fixedDt) * fixedDt <= 36000
}

export function challengeLink(href: string, race: Race, splits: number[]) {
  if (!canShare(race, splits)) throw Error('The run cannot be shared')
  const source = new URL(href)
  // Friends need a public address even if the sender plays a downloaded copy.
  const url = source.protocol === 'file:' ? new URL('https://joshuasknott.github.io/sanpedro/') : source
  url.search = ''
  url.hash = 'beat/' + race.id + '/' + splits.map((t) => Math.round(t / fixedDt)).join('-')
  return url.href
}

export function readChallenge(hash: string, races: Race[]): Challenge | undefined {
  if (hash.length > 768) return
  const parts = /^#beat\/([a-z]+)\/([1-9]\d{0,6}(?:-[1-9]\d{0,6})*)$/.exec(hash)
  if (!parts) return
  const race = races.find((r) => r.id === parts[1])
  if (!race) return
  const splits = parts[2].split('-').map((n) => Number(n) * fixedDt)
  if (splits.length !== race.gates.length) return
  let time = 0,
    last = race.route.at(0)
  for (let i = 0; i < splits.length; i++) {
    const at = splits[i],
      gate = race.route.at(race.gates[i])
    // Leave room for corners cut between gates and for passing near a flag.
    const minimum = Math.max(0.1, (distance(gate, last) - last.road.width - gate.road.width - 8) / 78)
    if (at > 36000 || at - time < minimum) return
    time = at
    last = gate
  }
  return { id: race.id, splits, time }
}

// Stretch each part of the recorded pace car to hit the sender's gate time.
// A continuous point on the same road is shared by two adjoining intervals.
export function challengePace(time: number, challenge: Challenge, pace: number[]) {
  if (time > challenge.time + 1e-8) return
  const target = challenge.splits
  let i = 0
  while (i < target.length - 1 && time > target[i]) i++
  const first = target[i - 1] ?? 0,
    start = pace[i - 1] ?? 0
  const ratio = (pace[i] - start) / (target[i] - first)
  return { seconds: start + Math.max(0, time - first) * ratio, ratio }
}
