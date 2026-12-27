import { tr } from '../i18n.ts'

function story(area: string, english: string, spanish: string) {
  return {
    area,
    get line() {
      return tr(english, spanish)
    },
  }
}

// Keep in discovery order with spots in events.ts.
export const stories: { line: string; area: string }[] = [
  story(
    'Guadalmina Baja',
    'At the western end of the beach, the Guadalmina meets the sea. Otters live along the protected river upstream.',
    'En el extremo oeste de la playa, el Guadalmina desemboca en el mar. Río arriba, en el tramo protegido, viven nutrias.',
  ),
  story(
    'Guadalmina Baja',
    'In 1959 golfers played the same nine holes twice at Guadalmina. That meant two cracks at Tipperary, a rare par six.',
    'En 1959, los golfistas de Guadalmina recorrían dos veces los mismos nueve hoyos. Así jugaban dos veces Tipperary, un insólito par seis.',
  ),
  story(
    'Guadalmina Baja',
    'The chapel’s bell tower stands alone like a lighthouse, close to the site of an old ice factory.',
    'El campanario de la capilla se alza solitario como un faro, cerca de donde hubo una fábrica de hielo.',
  ),
  story(
    'Guadalmina Baja',
    'The asphalt of Calle 12 gives way to a narrow path. It meets a sandy trail that runs along Guadalmina beach.',
    'Donde acaba el asfalto de la calle 12 nace una senda estrecha que enlaza con un camino de arena junto a la playa de Guadalmina.',
  ),
  story(
    'Guadalmina Baja',
    'Seven vaulted rooms fan out from an eight-sided hall at these Roman baths. Daylight fell through a round opening overhead.',
    'En estas termas romanas, siete salas abovedadas se abren en abanico desde una sala octogonal. La luz entraba por un óculo en el techo.',
  ),
  story(
    'Linda Vista Playa',
    'Seen from above, one baptismal pool at Vega del Mar takes the shape of both a fish and a Greek cross.',
    'Vista desde arriba, una de las pilas bautismales de Vega del Mar dibuja a la vez un pez y una cruz griega.',
  ),
  story(
    'San Pedro Alcántara',
    'Among the palms and eucalyptus trees of San Pedro’s seafront, a life-size elephant sculpture became a favourite for beach photos.',
    'Entre palmeras y eucaliptos del paseo de San Pedro, un elefante esculpido a tamaño natural se ganó un sitio de honor en las fotos de playa.',
  ),
  story(
    'Cortijo Blanco',
    'The Guadaiza once cut the seafront walk short. In 2010 a bridge just 15 metres long linked Cortijo Blanco with La Pepina.',
    'Antes, el paseo marítimo acababa en el Guadaiza. En 2010, un puente de apenas 15 metros unió Cortijo Blanco con La Pepina.',
  ),
  story(
    'Bulevar de San Pedro',
    'Over the gardens, 150 tonnes of steel rise and dip like a wave. The old N-340 used to run through here at street level.',
    'Sobre los jardines, 150 toneladas de acero suben y bajan como una ola. Por aquí pasaba la antigua N-340 a ras de calle.',
  ),
  story(
    'Casco antiguo de San Pedro',
    'Three arches frame the church entrance. Nearby, Villa de San Luis once housed the telephone switchboard.',
    'Tres arcos enmarcan la entrada de la iglesia. A unos pasos, la Villa de San Luis albergó en su día la centralita telefónica.',
  ),
  story(
    'Casasola, Estepona',
    'The doorway sits seven metres up this watchtower. From above, its curved walls and flat northern face trace a horseshoe.',
    'La puerta de esta torre vigía está a siete metros de altura. Desde arriba, sus muros curvos y su cara norte plana dibujan una herradura.',
  ),
  story(
    'Punta de Baños, Estepona',
    'The Guadalmina winds just over 22 kilometres from the mountains to this delta. Here the river divides Estepona from Marbella.',
    'El Guadalmina serpentea algo más de 22 kilómetros desde la sierra hasta este delta. Aquí el río separa Estepona de Marbella.',
  ),
]
