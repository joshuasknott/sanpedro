import assert from 'node:assert/strict'
import test from 'node:test'
import { searchPlaces } from '../src/game/places.ts'
import { language, setLanguage } from '../src/i18n.ts'
import { streetSearch } from '../src/ui/search.ts'
import { loadStreets } from './fixture.ts'

test('switching language refreshes the search field and results on the same map', (t) => {
  const original = language
  t.after(() => setLanguage(original))
  const streets = loadStreets()
  const first = (q: string) => searchPlaces(streets, q, 1)[0]

  setLanguage('en')
  const field = streetSearch()
  assert.match(field, /aria-label="Search streets or places"/)
  const hotel = first('hotel guadalmina')
  assert.equal(hotel.name, 'Hotel Guadalmina · refurbishment')

  setLanguage('es')
  assert.match(streetSearch(), /aria-label="Buscar calles o lugares"/)
  assert.match(streetSearch(), /placeholder="Calles o lugares"/)
  assert.match(streetSearch(), /aria-label="Lugares encontrados"/)
  assert.equal(hotel.name, 'Hotel Guadalmina · en obras')
  assert.deepEqual(first('obras'), hotel)
  assert.equal(first('C/ 7 a').name, 'Calle 7A')
  assert.equal(first('Calle 8').spot, 1)
  assert.equal(first('Roman baths').area, 'Guadalmina Baja')
  assert.equal(first('Punta de Baños').area, 'Casasola · Estepona')
  for (const [spanish, english, name] of [
    ['Capilla de la Inmaculada', 'chapel', 'La capilla'],
    ['Termas romanas de las Bovedas', 'Roman baths', 'Las Bóvedas'],
    ['Basilica paleocristiana de Vega del Mar', 'early Christian basilica', 'Vega del Mar'],
    ['Paseo Marítimo de San Pedro de Alcántara', 'promenade', 'Paseo Marítimo'],
    ['puente peatonal del bulevar', 'footbridge', 'Pasarela'],
    ['Torre almenara de Casasola', 'watchtower', 'Torre de Baños'],
    ['casa club', 'clubhouse', 'Real Club de Golf Guadalmina'],
    ['fábrica de hielo', 'ice factory', 'La Fábrica de Hielo'],
  ]) {
    assert.equal(first(spanish)?.name, name, spanish)
    assert.deepEqual(first(english), first(spanish), english)
  }

  setLanguage('en')
  assert.equal(streetSearch(), field)
  assert.deepEqual(first('obras'), hotel)
})
