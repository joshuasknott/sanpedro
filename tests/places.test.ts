import assert from 'node:assert/strict'
import test from 'node:test'
import { spots } from '../src/game/events.ts'
import { searchPlaces } from '../src/game/places.ts'
import { Navigator } from '../src/game/route.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const search = (query: string, limit?: number) => searchPlaces(streets, query, limit)

test('Baja street numbers match from the start of a word and merge spelling variants', () => {
  const seven = search('calle 7')
  assert.equal(seven[0].name, 'Calle 7')
  assert.equal(seven[0].area, 'Guadalmina Baja')
  assert.ok(!seven.some((p) => p.name === 'Calle 17'))
  assert.equal(search('7')[0].name, 'Calle 7')
  assert.equal(search('C/ 7 a')[0].name, 'Calle 7A')
  assert.equal(search('17')[0].name, 'Calle 17')
  assert.deepEqual(search('calle 18 a'), search('18A'))
  assert.equal(search('18A').length, 1)
})

test('original discovery coordinates and indices win over same-name roads', () => {
  spots.forEach(({ name, x, z }, spot) => {
    const results = search(name)
    assert.equal(results.filter((p) => p.name === name).length, 1)
    assert.deepEqual(results[0], { name, x, z, spot, area: results[0].area })
  })
  assert.equal(search('inmaculada cap')[0].name, 'La capilla')
  assert.equal(search('paseo maritimo')[0].name, 'Paseo Marítimo')
})

test('landmark pins route to the public approach from Calle 8', () => {
  const nav = new Navigator(streets)
  for (const [query, street] of [
    ['pueblo guad', 'Calle 8'],
    ['hotel', 'Calle 9'],
    ['centro comercial', 'Calle 19A'],
    ['club de golf', 'Calle 19E'],
    ['MARQUES del DUERO', 'Avenida Marqués del Duero'],
  ]) {
    const pin = search(query)[0]
    assert.equal(pin.spot, undefined)
    assert.equal(streets.nearest(pin.x, pin.z)?.segment.road.name, street)
    assert.ok(nav.via([spots[1].car, pin]), query)
  }
})

test('the ice factory search leads past the restored sign on the southern frontage lane', () => {
  const pin = search('ice factory')[0]
  assert.equal(pin.name, 'La Fábrica de Hielo')
  assert.deepEqual(pin, search('fabrica de hielo')[0])
  const route = new Navigator(streets).via([spots[1].car, pin])!
  assert.equal(route.at(route.length).road.id, 476767867)
})

test('results are bounded and caller edits cannot change the index', () => {
  assert.deepEqual(search('  -  '), [])
  assert.deepEqual(search('calle 7 unknown'), [])
  assert.deepEqual(search('calle', 0), [])
  const all = search('calle')
  assert.equal(all.length, 8)
  search('calle', 1)[0].x = Infinity
  assert.deepEqual(search('calle', 2), all.slice(0, 2))
})
