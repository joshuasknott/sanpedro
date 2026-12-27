import test from 'node:test'
import assert from 'node:assert/strict'
import { initialLanguage, language, locale, setLanguage } from '../src/i18n.ts'
import { eventTitle, eventSummary, spotNote } from '../src/game/labels.ts'
import { metres, spots, formatTime } from '../src/game/events.ts'
import { rounds } from '../src/game/courier.ts'
import { challengeLink, readChallenge } from '../src/game/challenge.ts'
import { Session } from '../src/game/session.ts'
import { data, loadStreets } from './fixture.ts'
import { decodePace } from '../src/game/pace.ts'

test.afterEach(() => setLanguage('en'))

test('An explicit language wins over the last choice, then the browser language', () => {
  assert.equal(initialLanguage('?lang=es', 'en', 'en-GB'), 'es')
  assert.equal(initialLanguage('?x=1&lang=en', 'es', 'es-ES'), 'en')
  assert.equal(initialLanguage('?lang=obsolete', 'es', 'en-GB'), 'es')
  for (const value of ['es', 'es-ES', 'es-MX', 'ES-ar']) {
    assert.equal(initialLanguage('', 'xx', value), 'es')
    assert.equal(initialLanguage('', 'en', value), 'en')
  }
  for (const value of ['', 'en-US', 'it', 'est']) assert.equal(initialLanguage('', null, value), 'en')
})

const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const streets = loadStreets()

test('All drives, courier rounds and discovery notes have both languages', () => {
  const g = new Session(streets, runs)
  const events = [...g.races, ...rounds]
  setLanguage('es')
  for (const event of events) {
    if (event.id === 'paseo') assert.equal(eventTitle(event), 'Costa del Sol')
    else assert.ok(eventTitle(event) && eventTitle(event) !== event.title, event.id)
    assert.ok(eventSummary(event) && eventSummary(event) !== event.summary, event.id)
  }
  for (const [i, place] of spots.entries()) assert.notEqual(spotNote(i), place.note)
  assert.equal(metres(1470), '1,5 km')
  assert.equal(locale(), 'es-ES')
  setLanguage('en')
  for (const event of events) {
    assert.equal(eventTitle(event), event.title)
    assert.equal(eventSummary(event), event.summary)
  }
  for (const [i, place] of spots.entries()) assert.equal(spotNote(i), place.note)
  assert.equal(metres(1470), '1.5 km')
})

test('Language changes leave active routes, courier stops and trial splits intact', () => {
  const g = new Session(streets, runs)
  setLanguage('es')
  g.roam()
  assert.match(g.message!.detail, /playa/)
  const trip = g.trip
  const dest = g.destination
  const nav = g.instruction
  assert.ok(trip && dest && nav)
  setLanguage('en')
  assert.equal(g.trip, trip)
  assert.equal(g.destination, dest)
  assert.equal(g.instruction!.metres, nav.metres)
  g.deliver(1)
  const stop = g.job!.target
  setLanguage('es')
  assert.equal(g.job!.target, stop)
  const event = g.races[0]
  const splits = runs[event.id].splits
  const root = 'https://example.org/sanpedro/'
  const link = challengeLink(root + '?lang=es', event, splits)
  const challenge = readChallenge(new URL(link).hash, g.races)!
  g.challenge = challenge
  g.race(0)
  const active = g.trial
  const time = formatTime(challenge.time)
  assert.ok(active?.challenge)
  g.saySplit('Challenge', -1.25)
  assert.equal(g.message?.detail, 'Parcial · Reto')
  assert.equal(g.message?.text, '−1,25 s')
  const save = JSON.stringify(g.save)
  setLanguage('en')
  assert.equal(language, 'en')
  assert.equal(g.trial, active)
  assert.deepEqual(g.trial?.challenge, challenge)
  assert.equal(formatTime(challenge.time), time)
  assert.equal(challengeLink(root, event, splits), link)
  g.dismissChallenge()
  assert.equal(g.message, undefined)
  assert.equal(g.trial!.challenge, undefined)
  assert.equal(JSON.stringify(g.save), save)
})
