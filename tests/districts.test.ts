import assert from 'node:assert/strict'
import test from 'node:test'
import { rounds } from '../src/game/courier.ts'
import { spots } from '../src/game/events.ts'
import { searchPlaces } from '../src/game/places.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const district = (x: number, z: number) => streets.district({ x, z })
const casasola = 'Casasola · Estepona'

test('the two Estepona postcards and their car approaches are on the Casasola side', () => {
  for (const name of ['Torre de Baños', 'Punta de Baños']) {
    const spot = spots.find((p) => p.name === name)!
    assert.equal(streets.district(spot), casasola, name)
    assert.equal(streets.district(spot.car), casasola, name)
  }
  assert.equal(searchPlaces(streets, 'Calle León')[0].area, casasola)
  const wedding = rounds.find((r) => r.id === 'wedding')!
  assert.equal(streets.district(wedding.stops.find((p) => p.name === 'Calle León')!), casasola)
  assert.match(streets.district(wedding.stops.find((p) => p.name === 'Av. de los Andaluces')!), /Estepona/)
})

test('the river bends across the old longitude cutoff and separates both road crossings', () => {
  assert.equal(district(-2170, -620), 'Guadalmina Alta')
  assert.equal(district(-1902, 833), 'Nueva Atalaya')
  assert.equal(district(-1824, 818), 'Guadalmina Baja')
  assert.match(district(-1823, 1148), /Estepona/)
  assert.equal(district(-1781, 1155), 'Guadalmina Baja')
  assert.equal(district(-1823, 1420), 'Guadalmina Baja')
})

test('the tidal outlet separates the beaches even at the last tight bend', () => {
  assert.equal(district(-1530, 2178), casasola)
  assert.equal(district(-1514, 2178), 'Playa de Guadalmina')
  assert.equal(district(-1747.295, 2204.746), casasola)
  assert.equal(district(-1522.164, 2016.685), 'Guadalmina Baja')
})

test('Guadalmina postcards keep the villa and beach labels on the Marbella bank', () => {
  for (const name of ['Playa de Guadalmina', 'Calle 8', 'La capilla', 'Calle 12', 'Las Bóvedas']) {
    const spot = spots.find((p) => p.name === name)!
    assert.equal(streets.district(spot.car), 'Guadalmina Baja', name)
    const inland = name === 'Calle 8' || name === 'La capilla'
    assert.equal(streets.district(spot), inland ? 'Guadalmina Baja' : 'Playa de Guadalmina', name)
  }
})
