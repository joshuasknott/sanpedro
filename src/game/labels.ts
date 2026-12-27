import { tr, language } from '../i18n.ts'
import { lightNames, type Options } from './save.ts'
import { spots } from './events.ts'

const itineraries: Record<string, [string, string]> = {
  baja: ['Camino del mar', 'Baja por la calle 8 entre los campos de golf y sigue las curvas hasta la costa.'],
  paseo: ['Costa del Sol', 'Lánzate por la recta hasta la fuente y acelera a fondo por el paseo marítimo.'],
  villas: ['Entre villas', 'Recorre las calles estrechas que van del hotel al acceso este de la playa.'],
  river: [
    'Al otro lado del río',
    'Pasa junto a la capilla y cruza el río Guadalmina. La meta está en la otra orilla.',
  ],
  oldtown: [
    'Casco antiguo',
    'Sube hasta el pueblo. Busca la iglesia y elige bien la trazada entre las callejuelas.',
  ],
  links: ['La gran vuelta', 'Desde el final de la calle León hasta San Pedro, entre villas y por el bulevar.'],
  breakfast: [
    'Desayuno junto al mar',
    'Reparte pan recién hecho en las villas y lleva la última cesta a la carretera de la playa.',
  ],
  flowers: [
    'Flores en el centro',
    'Reparte ramos por las calles de sentido único que rodean la plaza de la Iglesia.',
  ],
  wedding: ['De boda', 'Reparte los detalles de boda por el paseo, pasa por la capilla y cruza el río Guadalmina.'],
}
export function eventTitle(event: { id: string; title: string }) {
  return language === 'es' ? (itineraries[event.id]?.[0] ?? event.title) : event.title
}
export function eventSummary(event: { id: string; summary: string }) {
  return language === 'es' ? (itineraries[event.id]?.[1] ?? event.summary) : event.summary
}
const terms: Record<string, string> = {
  Easy: 'Fácil',
  Sport: 'Sport',
  Expert: 'Experto',
  Finish: 'Meta',
  Bronze: 'Bronce',
  Silver: 'Plata',
  Gold: 'Oro',
  Solo: 'Sin rival',
  'Personal best': 'Mejor marca',
  Best: 'Récord',
  Challenge: 'Reto',
  High: 'Alta',
  Ultra: 'Ultra',
  Eco: 'Eco',
  Auto: 'Auto',
}
function localized(value: string) {
  return language === 'es' ? (terms[value] ?? value) : value
}
export { localized as difficultyLabel, localized as rivalLabel, localized as qualityLabel }
const cameras = ['Chase', 'Wide', 'Cockpit']
const vistas = ['Exterior', 'Amplia', 'Interior']
export function cameraLabel(index: number) {
  return tr(cameras[index], vistas[index])
}
const luces = { day: 'Día', evening: 'Atardecer', night: 'Noche' }
export function lightLabel(mode: Options['lighting']) {
  return tr(lightNames[mode], luces[mode])
}

// In postcard order, with real street and place names in both languages.
const directions = [
  'Sigue el último tramo del sendero a pie hasta llegar al mar.',
  'La tranquila entrada oeste, entre el campo de golf y las villas.',
  'La capilla junto a la entrada de Guadalmina Baja.',
  'Al final de la calle, toma el paso estrecho que lleva a la playa.',
  'Busca los restos de las termas romanas junto a la torre vigía.',
  'Sigue las huellas de la basílica paleocristiana.',
  'Donde la avenida se encuentra con los jardines del paseo.',
  'Contempla la costa desde el extremo este del paseo.',
  'Sigue las ondulaciones de la pasarela sobre el bulevar.',
  'Pasea por la plaza al pie del campanario.',
  'Una torre vigía al otro lado del río, en Estepona.',
  'Cruza el río y sigue la calle León hasta la costa.',
]
export function spotNote(index: number) {
  return tr(spots[index].note, directions[index] ?? spots[index].note)
}
