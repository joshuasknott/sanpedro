import { formatTime, medal, medalName, metres, paints, spots } from '../game/events.ts'
import type { Session } from '../game/session.ts'
import { streetSearch, type MapPin } from './search.ts'
import type { Icon } from './icons.ts'
import { icon, escapeText } from './icons.ts'
import { canShare } from '../game/challenge.ts'
import { golfStars } from '../links/round.ts'
import { golfScreen, clubhouse } from '../links/panel.ts'
import { rounds } from '../game/courier.ts'
import { tr, locale, decimal } from '../i18n.ts'
import {
  cameraLabel,
  difficultyLabel,
  eventSummary,
  eventTitle,
  lightLabel,
  qualityLabel,
  rivalLabel,
  spotNote,
} from '../game/labels.ts'
import { assetURL } from '../files.ts'
import { tracks } from '../game/save.ts'
import { languageButton, tool } from './hud.ts'
import { replayScreen } from './replay.ts'
import { stoneScreen } from '../skim/panel.ts'

const button = (id: string, shape: Icon, text: string, primary = false, extra = '') =>
  `<button data-act="${id}" class="item ${primary ? 'primary' : ''}">${icon(shape)}<span>${text}</span>${extra || (primary ? icon('arrow', 25) : '')}</button>`
const back = () => '<button class="back" data-act="back">' + icon('back', 19) + tr('Back', 'Volver') + '</button>'
const opts = (g: Session) => {
  return `<div class="tools">
  ${tool('sound', g.options.muted ? 'muted' : 'sound', g.options.muted ? tr('Unmute', 'Activar sonido') : tr('Mute', 'Silenciar'), 'N')}
  ${tool('settings', 'cog', tr('Settings', 'Ajustes'))}
  ${tool('full', 'full', tr('Full screen', 'Pantalla completa'), 'F')}
  ${g.screen === 'start' ? languageButton() : ''}
</div>`
}
const logotype = `<header class="brand"><div class="brandline"><img src="${assetURL('sun.svg')}" width="52" height="44" alt="">Costa del Sol</div>
<h1>San Pedro</h1><div class="subtitle"><i></i>De Alcántara</div></header>`
const smallBrand = `<img class="crest" src="${assetURL('sun.svg')}" width="48" height="40" alt="San Pedro">`
const heading = (label: string, title: string) => '<p class="eyebrow">' + label + '</p><h2>' + title + '</h2>'

function start(g: Session) {
  return `<div class="homeShade"></div>${opts(g)}
  <div class="homePanel">${logotype}<nav class="homeMenu" aria-label="${tr('Play', 'Jugar')}">
    ${button('drive', 'wheel', tr('Free drive', 'Paseo libre'), true)}
    ${button('events', 'flag', tr('Race events', 'Carreras'))}
    ${button('courier', 'cargo', tr('Coastal courier', 'Repartos'))}
    ${button('golf', 'golf', tr('Guadalmina golf', 'Jugar al golf'))}
    ${button('map', 'map', tr('Explore map', 'Mapa'))}
  </nav></div>
  <div class="homeFoot">
    <div class="extras">
      <button class="how" data-act="garage">${icon('garage', 21)}${tr('Garage', 'Garaje')}</button>
      <button class="how" data-act="controls">${icon('controls', 21)}${tr('Controls', 'Controles')}</button>
    </div>
    <div class="now">${icon('pin', 19)}<span>Guadalmina Baja</span></div>
  </div>`
}

function paused(g: Session) {
  return `<div class="homeShade pauseShade"></div>${opts(g)}
    <section class="homePanel pause">${heading(g.trial ? eventTitle(g.trial.event) : g.job ? eventTitle(g.job.round) : g.streets.district(g.focus), tr('Paused', 'En pausa'))}
    <nav class="homeMenu" aria-label="${tr(tr('Pause', 'Pausa'), 'Pausa')}">
    ${button('resume', 'play', tr('Resume', 'Continuar'), true)}
    ${g.trial || g.job ? button('restart', 'reset', g.job ? tr('Restart round', 'Reiniciar reparto') : g.trial?.duel ? tr('Restart race', 'Reiniciar carrera') : tr('Restart trial', 'Reiniciar prueba')) : button('map', 'map', tr('Explore map', 'Mapa'))}
    ${button('events', 'flag', tr('Race events', 'Carreras'))}
    ${button('courier', 'cargo', tr('Coastal courier', 'Repartos'))}
    ${g.trial || g.job ? button('leave', 'wheel', tr('Free drive', 'Paseo libre')) : button('garage', 'garage', tr('Garage', 'Garaje'))}
    ${button('controls', 'controls', tr('Controls', 'Controles'))}
    ${button('home', 'home', tr('Main menu', 'Menú principal'))}
    </nav></section>`
}
const banner = (title: string, right: string) =>
  `<div class="panelHead">${back()}<span class="crumb">${title}</span><div class="crumbEnd">${right}</div></div>`

function races(g: Session) {
  const e = g.races[g.selection]
  const duel = g.headToHead
  const result = (id: string) => (duel ? g.save.wins[id] : g.save.records[id]?.time)
  const time = result(e.id)
  const challenge = !duel && g.challenge?.id === e.id ? g.challenge : undefined
  const count = g.races.filter((r) => !!result(r.id)).length
  return `<section class="panel racePane">
    <div class="panelHead">${back()}
      <div class="raceSwitch" role="group" aria-label="${tr('Race type', 'Tipo de carrera')}">
        <button data-act="raceType-0" aria-pressed="${!duel}">${tr('Time trial', 'Contrarreloj')}</button>
        <button data-act="raceType-1" aria-pressed="${duel}">${tr('Head-to-head', 'Duelo')}</button>
      </div>
      <div class="crumbEnd">${icon('trophy', 18)} ${count} / ${g.races.length}</div>
    </div>
    <div class="split">
      <nav class="courses" aria-label="${tr('Courses', 'Recorridos')}">${g.races
        .map((evt, i) => {
          const t = result(evt.id)
          return `<button data-act="event-${i}" class="course ${i === g.selection ? 'selected' : ''}">
          <b class="ordinal">0${i + 1}</b><span><strong>${eventTitle(evt)}</strong><small>${metres(evt.route.length)} · ${difficultyLabel(evt.difficulty)}</small></span>
          ${t ? '<i class="medal m' + (duel ? 3 : medal(evt, t)) + '">' + icon('trophy', 18) + '</i>' : icon('right', 17)}</button>`
        })
        .join('')}</nav>
      <div class="raceDetails"><div class="mapFrame"><canvas data-route></canvas><span class="mapTag">${e.region}</span></div>
        <div class="raceMeta"><div>${heading(difficultyLabel(e.difficulty) + ' · ' + e.gates.length + tr(' gates', ' controles'), eventTitle(e))}</div>
        <div class="best"><small>${challenge ? tr('Time to beat', 'Tiempo a batir') : duel ? tr('Best win', 'Mejor tiempo') : tr('Personal best', 'Mejor marca')}</small><strong>${challenge ? formatTime(challenge.time) : time ? formatTime(time) : '—'}</strong></div></div>
        <p class="description">${challenge ? tr('The ghost matches the shared checkpoint times. Beat it to the last gate.', 'El fantasma sigue los tiempos del reto en cada control. Llega antes a la meta.') : eventSummary(e)}</p>
        ${
          duel
            ? `<p class="jobHint">${icon('flag', 18)} ${tr('Lift off boost two to four car lengths behind your rival to recharge. Pass every gate and finish first.', 'Suelta el turbo a rebufo del rival, a unos 2–4 coches, para recargarlo. Pasa por todos los controles y llega primero.')}</p>
        <div class="raceActions">${button('race', 'flag', tr('Start race', 'Empezar duelo'), true)}</div>`
            : `<div class="targets">${e.targets.map((t, i) => `<span class="m${3 - i}">${icon('trophy', 17)}<small>${rivalLabel(medalName[3 - i])}</small>${formatTime(t, false)}</span>`).join('')}</div>
        <div class="raceActions">${button('race', 'flag', challenge ? tr('Start challenge', 'Empezar reto') : tr('Start trial', 'Empezar'), true)}
        ${
          challenge
            ? `<button class="paceButton" data-act="dismiss">${tr('Dismiss', 'Descartar')} ${icon('close', 15)}</button>`
            : `<button class="paceButton" data-act="ghost" title="${tr('Auto follows your personal best or the silver pace. Ghosts pass through you.', 'En Auto, el fantasma sigue tu mejor marca o el tiempo de la medalla de plata. Puedes atravesarlo.')}">
        <span>${tr('Ghost', 'Fantasma')}</span> ${g.options.rival === 'Auto' ? rivalLabel(g.save.loadGhost(e.id).length ? 'Best' : 'Silver') + ' · Auto' : rivalLabel(g.options.rival)} ${icon('right', 16)}</button>`
        }</div>`
        }
      </div>
    </div></section>`
}
function courier(g: Session) {
  const round = rounds[g.round],
    best = g.save.deliveries[round.id]
  const limit = formatTime(round.limit, false)
  const margin = formatTime(round.limit * 0.2, false)
  return `<section class="panel racePane courier">
    ${banner(tr('Coastal courier', 'Repartos'), icon('star', 18) + ' ' + g.save.deliveryStars + ' / ' + rounds.length * 3)}
    <div class="split">
      <nav class="courses" aria-label="${tr('Delivery rounds', 'Rutas de reparto')}">${rounds
        .map((item, i) => {
          const rec = g.save.deliveries[item.id]
          return `<button data-act="round-${i}" class="course ${i === g.round ? 'selected' : ''}">
          <b class="ordinal">0${i + 1}</b><span><strong>${eventTitle(item)}</strong>
          <small>${item.stops.length} ${tr('stops', 'paradas')} · ${difficultyLabel(item.difficulty)}</small></span>
          ${rec ? '<i class="rating">' + rec.rating + icon('star', 15) + '</i>' : icon('right', 17)}</button>`
        })
        .join('')}</nav>
      <div class="raceDetails"><div class="mapFrame"><canvas data-route></canvas><span class="mapTag">${round.region}</span></div>
      <div class="raceMeta"><div>${heading(metres(g.rounds[g.round].length) + ' · ' + tr(limit + ' limit', 'Límite ' + limit), eventTitle(round))}</div>
      <div class="best"><small>${tr('Best score', 'Récord')}</small><strong>${best ? best.score.toLocaleString(locale()) : '—'}</strong></div></div>
      <p class="description">${eventSummary(round)}</p>
      <p class="jobHint">${icon('cargo', 19)} ${tr('Stop at each drop. Keep the cargo intact and beat the clock.', 'Para en cada entrega. Cuida la carga y llega a tiempo.')}</p>
      <div class="raceActions">${button('deliver', 'cargo', tr('Start round', 'Repartir'), true)}
      <span class="jobRule">${icon('star', 14)} × 3 &nbsp; ${tr(`90% intact · ${margin} left`, `Carga al 90 % · ${margin} de margen`)}</span></div>
      </div>
    </div>
  </section>`
}

const exitButtons = () =>
  `${button('leave', 'wheel', tr('Free drive', 'Paseo libre'))}${button('home', 'home', tr('Main menu', 'Menú principal'))}`

function unlocked(name: string) {
  return tr(name + ' unlocked in the garage', 'Nuevo color en el garaje · ' + name)
}

function receipt(g: Session) {
  const j = g.job!,
    prize = g.reward
  const target = formatTime(j.round.limit * 0.8, false)
  const aim = prize
    ? unlocked(prize.name)
    : j.rating === 3
      ? tr('Three-star delivery', 'Reparto de tres estrellas')
      : !j.rating
        ? tr(
            'Reach all stops before time runs out.',
            'Completa todas las entregas antes de que se acabe el tiempo.',
          )
        : j.condition < 75
          ? tr(
              'Protect 75% of the cargo for two stars.',
              'Para ganar dos estrellas, conserva al menos el 75 % de la carga.',
            )
          : tr(
              `Finish by ${target} with 90% intact for three stars.`,
              `Para ganar tres estrellas, termina en ${target} o menos con la carga al 90 % o más.`,
            )
  return `<div class="homeShade pauseShade"></div><section class="homePanel results">
    <div class="award m${j.rating}">${j.rating ? icon('star', 25).repeat(j.rating) + (g.bestDelivery ? tr('Personal best', 'Mejor marca') : tr('Delivered', 'Reparto completado')) : tr('Time’s up', 'Se acabó el tiempo')}</div>
    ${heading(eventTitle(j.round), j.score.toLocaleString(locale()) + ' pts')}
    <p class="raceStats">${j.delivered} / ${j.round.stops.length} ${tr('stops', 'paradas')} &nbsp; · &nbsp; ${tr(`${j.condition}% intact`, `Carga al ${j.condition} %`)} &nbsp; · &nbsp; ${formatTime(j.round.limit - j.remaining, false)}</p>
    <div class="aim">${aim}</div>
    <nav class="homeMenu">${button('another', 'cargo', !j.rating ? tr('Try again', 'Reintentar') : g.currentRound === rounds.length - 1 ? tr('All rounds', 'Ver repartos') : tr('Next round', 'Siguiente reparto'), true)}
      ${j.rating ? button('restart', 'reset', tr('Run again', 'Repetir reparto')) : button('courier', 'cargo', tr('All rounds', 'Ver repartos'))}${exitButtons()}</nav>
  </section>`
}

function results(g: Session) {
  const t = g.trial!,
    e = t.event,
    prize = g.reward
  const replay = t.replay?.available ? button('replay', 'play', tr('Watch finish', 'Ver llegada')) : ''
  if (t.duel) {
    const gap = t.victory
      ? Math.max(0, Math.round(e.route.length - t.duel.progress)) + tr(' m ahead', ' m de ventaja')
      : decimal(t.time - t.duel.finish, 2) + tr(' s behind', ' s de desventaja')
    const cleared = g.champion
    return `<div class="homeShade pauseShade"></div><section class="homePanel results">
      <div class="award ${t.victory ? 'm3' : 'm2'}">${icon('trophy', 30)}
        ${t.victory ? tr('1st place', 'Primer puesto') : tr('2nd place', 'Segundo puesto')}${t.best ? tr(' · Personal best', ' · Mejor marca') : ''}</div>
      ${heading(eventTitle(e), formatTime(t.time))}
      <p class="raceStats">${gap} &nbsp; · &nbsp; ${e.gates.length} ${tr('gates', 'controles')} &nbsp; · &nbsp; ${t.perfect ? tr('Clean run', 'Sin choques') : t.hits === 1 ? tr('1 impact', '1 choque') : t.hits + tr(' impacts', ' choques')}</p>
      <div class="aim${cleared ? ' unlock' : ''}">${cleared ? tr('All six races won · Racing stripes unlocked', 'Has ganado los seis duelos · Franjas desbloqueadas') : g.wins + ' / ' + g.races.length + tr(' head-to-head races won', ' duelos ganados')}</div>
      <nav class="homeMenu">${t.victory ? button('next', 'flag', g.currentRace === g.races.length - 1 ? tr('All races', 'Ver carreras') : tr('Next race', 'Siguiente carrera'), true) : button('restart', 'reset', tr('Try again', 'Reintentar'), true)}
        ${t.victory ? button('restart', 'reset', tr('Race again', 'Volver a correr')) : button('events', 'flag', tr('All races', 'Ver carreras'))}${replay}${exitButtons()}</nav>
    </section>`
  }
  let aim = ''
  if (t.challenge) {
    const gap = t.time - t.challenge.time
    const outcome =
      Math.abs(gap) < 0.0001
        ? tr('Matched the shared time', 'Has igualado el tiempo del reto')
        : (gap < 0 ? tr('Challenge won by ', 'Has ganado el reto por ') : tr('Behind by ', 'Te han faltado ')) +
          decimal(Math.abs(gap), 2) +
          ' s'
    const reward = prize ? ' · ' + tr(prize.name + ' unlocked', 'Nuevo color · ' + prize.name) : ''
    aim = `<div class="aim unlock">${outcome}${reward}</div>`
  } else if (prize) {
    aim = `<div class="aim">${unlocked(prize.name)}</div>`
  } else if (t.medal < 3) {
    const next = rivalLabel(medalName[t.medal + 1]).toLowerCase()
    const seconds = decimal(t.time - e.targets[2 - t.medal], 2)
    aim = `<div class="aim">${tr(`For ${next} cut ${seconds} s`, `Recorta ${seconds} s para conseguir ${next}`)}</div>`
  }
  return `<div class="homeShade pauseShade"></div><section class="homePanel results timed">
    <div class="award m${t.medal}">${icon('trophy', 32)} ${rivalLabel(medalName[t.medal])}${t.best ? tr(' · Personal best', ' · Mejor marca') : ''}</div>
    ${heading(eventTitle(e), formatTime(t.time))}
    <p class="raceStats">${metres(e.route.length)} &nbsp; · &nbsp; ${e.gates.length} ${tr('gates', 'controles')} &nbsp; · &nbsp; ${t.perfect ? tr('Clean run', 'Sin choques') : t.hits + tr(' impacts', t.hits === 1 ? ' choque' : ' choques')}</p>
    ${aim}
    <nav class="homeMenu">${button('next', 'flag', g.currentRace === g.races.length - 1 ? tr('All trials', 'Ver pruebas') : tr('Next trial', 'Siguiente prueba'), true)}
      ${button('restart', 'reset', tr('Race again', 'Volver a correr'))}
      ${
        canShare(e, t.splits)
          ? `<button data-act="share" class="item">${icon('link')}<span aria-live="polite">${tr('Copy challenge link', 'Copiar enlace del reto')}</span></button>
      <input class="challengeField" data-challenge-url readonly hidden aria-label="${tr('Select and copy this challenge link', 'Selecciona y copia el enlace del reto')}">`
          : ''
      }
      ${replay}${exitButtons()}</nav>
    </section>`
}

function map(g: Session, pin?: MapPin) {
  const index = g.selectedSpot,
    s = spots[index]
  const label =
    icon('album', 19) +
    ' ' +
    g.save.found.size +
    ' / ' +
    spots.length +
    `<span class="cardUnit"> ${tr('postcards', 'postales')}</span>`
  const collection = g.save.found.size
    ? `<button class="openAlbum" data-act="album" aria-label="${tr('Open postcard album', 'Abrir el álbum de postales')}">${label}</button>`
    : label
  const custom = tr('Custom route', 'Ruta personalizada')
  const wholeMap = tr('Show the whole map', 'Ver el mapa completo')
  const locate = tr('My location', 'Mi ubicación')
  const found = g.save.found.has(index)
  const title = pin?.name
    ? `<p class="eyebrow">${escapeText(pin.area ?? custom)}</p><h2 class="streetName">${escapeText(pin.name)}</h2>`
    : heading(
        pin ? custom : found ? tr('Discovered', 'Descubierta') : tr('Postcard ', 'Postal ') + (index + 1),
        pin ? tr('Map pin', 'Punto del mapa') : s.name,
      )
  const detail =
    !pin && found
      ? `<button data-act="album" class="openAlbum">${icon('album', 17)}${tr('View postcard', 'Ver postal')}</button>`
      : `<p class="description">${pin?.parking ? tr('Walk back to the Riviera.', 'Vuelve a pie al Riviera.') : pin ? tr('Follow the route to this point.', 'Sigue la ruta hasta este punto.') : spotNote(index)}</p>`
  return `<section class="panel mapPane">
    <div class="panelHead">${back()}<span class="crumb">${tr('Explore', 'Mapa')}</span>${streetSearch()}<div class="crumbEnd">${collection}</div></div>
    <div class="split"><div class="locationList">
      <div class="mapFrame"><canvas data-atlas role="img" aria-label="${g.walking ? tr('Tap to mark a walking destination or choose P to find the car.', 'Toca un destino para ir a pie o pulsa P para buscar el coche.') : tr('Map of San Pedro and Guadalmina. Tap a road to set a destination.', 'Mapa de San Pedro y Guadalmina. Toca una calle para elegir tu destino.')}"></canvas>
        <div class="atlasTools"><button data-act="aerial">${tr('Aerial', 'Vista aérea')}</button>
        <button data-act="all" aria-label="${wholeMap}" title="${wholeMap}">${icon('full', 15)}</button>
        ${g.started ? `<button type="button" data-act="locate" aria-label="${locate}" title="${locate}">${icon('locate', 19)}</button>` : ''}</div>
        <div class="atlasScale"><button data-act="enlarge" aria-label="${tr('Zoom in', 'Acercar')}">+</button><button data-act="reduce" aria-label="${tr('Zoom out', 'Alejar')}">−</button></div>
        <div class="north">${icon('marker', 14)} N</div>
      </div>
      <div class="mapInfo">
      <div>${title}${detail}</div>
      <div class="mapChoose">${button('navigate', 'arrow', tr('Set route', 'Marcar ruta'), true)}${!pin ? button('travel', 'pin', tr('Travel here', 'Viajar aquí')) : ''}</div>
      </div>
    </div>
    <nav class="locations" aria-label="${tr('Locations', 'Lugares')}">${g.walking ? `<button data-act="parked" class="spot ${pin?.parking ? 'selected' : ''}"><b>P</b><span>${g.parkedPin.name}</span></button>` : ''}${spots
      .map(
        (spot, i) => `
      <button data-act="spot-${i}" class="spot ${!pin && i === index ? 'selected' : ''}"><b>${i + 1}</b>
      <span>${spot.name}</span>${g.save.found.has(i) ? icon('check', 16) : ''}</button>`,
      )
      .join('')}</nav>
    </div>${g.trial || g.job ? `<p class="annotation">${tr('Setting a new route ends your current run.', 'Si marcas otra ruta, se cancelará la prueba en curso.')}</p>` : ''}
  </section>`
}

function garage(g: Session) {
  const pts = g.points,
    p = paints[g.options.paint]
  const trialStars = g.races.reduce((n, r) => n + medal(r, g.save.records[r.id]?.time ?? 0), 0)
  const stars: [Icon, string, number, number][] = [
    ['pin', tr('Postcards', 'Postales'), g.save.found.size, spots.length],
    ['stopwatch', tr('Time trials', 'Contrarreloj'), trialStars, g.races.length * 3],
    ['cargo', tr('Courier', 'Repartos'), g.save.deliveryStars, rounds.length * 3],
    ['golf', 'Golf', golfStars(g.save.golf), 3],
  ]
  return `<div class="homeShade garageShade"></div>${back()}
    <section class="homePanel garage">
      ${heading(tr('1992 · Flat six', '1992 · Motor bóxer de 6 cilindros'), 'Riviera')}
      <div class="carName"><i style="background:#${p.color.toString(16).padStart(6, '0')}"></i>${p.name}</div>
      <div class="paints" aria-label="${tr('Paint', 'Pintura')}">${paints
        .map(
          (v, i) => `
        <button data-act="paint-${i}" style="--paint:#${v.color.toString(16).padStart(6, '0')}" class="${i === g.options.paint ? 'chosen' : ''} ${v.stripes ? 'striped' : ''}"
          title="${v.name}${v.need > pts ? ' · ' + v.need + tr(' stars', ' estrellas') : ''}" aria-label="${v.name}${v.need > pts ? tr(', locked', ', bloqueado') : ''}" aria-pressed="${i === g.options.paint}">
          ${v.need > pts ? icon('lock', 17) : i === g.options.paint ? icon('check', 22) : ''}
        </button>`,
        )
        .join('')}</div>
      <p class="description" id="paintNote" aria-live="polite" aria-atomic="true">
        ${pts} / 42 ${tr('stars', 'estrellas')}${g.save.bestSlide ? tr(' · Best drift ', ' · Mejor derrape ') + g.save.bestSlide.toLocaleString(locale()) : pts === 42 ? tr(' · All finishes unlocked', ' · Todos los acabados desbloqueados') : ''}
        <span class="starSources">${stars.map(([shape, label, n, max]) => `<span title="${label}" aria-label="${label}, ${n} ${tr('of', 'de')} ${max} ${tr('stars', 'estrellas')}" role="img">${icon(shape, 15)}${n}/${max}</span>`).join('')}</span>
      </p>
      <div class="garageActions">
        <button class="back inline" data-act="back">${icon('check', 19)}${tr('Done', 'Listo')}</button>
        <button class="back inline" data-act="stripes" aria-pressed="${g.livery}" aria-label="${tr('Racing stripes', 'Franjas deportivas')}">
          ${icon(g.livery ? 'check' : g.champion ? 'flag' : 'trophy', 17)}
          ${g.livery ? tr('Stripes on', 'Con franjas') : g.champion ? tr('Stripes off', 'Sin franjas') : tr('Stripes · ', 'Franjas · ') + g.wins + '/' + g.races.length}
        </button>
      </div></section>
    <div class="photoTip">${tr('Drag to rotate', 'Arrastra para girar')}</div>`
}

function settings(g: Session) {
  const o = g.options
  const toggle = (enabled: boolean) => (enabled ? tr('On', 'Sí') : tr('Off', 'No'))
  const option = (id: string, label: string, value: string) =>
    `<button class="setting" data-act="${id}">${label}<b>${value}${icon('right', 16)}</b></button>`
  return `<section class="panel simple">${banner(tr('Settings', 'Ajustes'), smallBrand)}
    <div class="grid">
    ${option('quality', tr('Graphics', 'Gráficos'), qualityLabel(o.quality))}
    ${option('lights', tr('Time of day', 'Hora del día'), lightLabel(o.lighting))}
    ${option('weather', tr('Weather', 'Tiempo'), o.rain ? tr('Rain', 'Lluvia') : tr('Clear', 'Despejado'))}
    ${option('camera', tr('Driving camera', 'Cámara'), cameraLabel(o.camera))}
    ${option('motionBlur', tr('Motion blur', 'Desenfoque de movimiento'), toggle(o.motionBlur))}
    ${option('units', tr('Speed units', 'Velocidad'), o.units)}
    ${option('steer', tr('Steering assist', 'Ayuda al giro'), toggle(o.steering))}
    ${option('line', tr('Route arrows', 'Flechas de ruta'), toggle(o.guidance))}
    ${option('ghost', tr('Time trial ghost', 'Fantasma en contrarreloj'), rivalLabel(o.rival))}
    ${option('haptics', tr('Controller vibration', 'Vibración del mando'), toggle(o.haptics))}
    ${option('sound', tr('Game audio', 'Sonido'), toggle(!o.muted))}
    ${option('music', tr('Car stereo', 'Radio'), o.music ? tracks[o.track] : tr('Off', 'Apagada'))}
    ${option('language', tr('Language', 'Idioma'), tr('English', 'Español'))}
    </div><p class="annotation">${g.save.saved ? tr('Auto adjusts detail as you drive. Progress is saved on this device.', 'En Auto, el nivel de detalle se ajusta en marcha. Tu progreso se guarda en este dispositivo.') : tr('Storage unavailable. Progress lasts until you close this page.', 'No se puede guardar la partida. Perderás el progreso al cerrar la página.')}</p>
    </section>`
}

function controls() {
  const rows = [
    [tr('Drive / walk', 'Conducir / andar'), 'W A S D', tr('Triggers + stick', 'Gatillos + stick')],
    [tr('Brake / reverse', 'Freno / marcha atrás'), 'S', 'LT'],
    [tr('Handbrake', 'Freno de mano'), tr('Space', 'Espacio'), 'A'],
    [tr('Boost / run', 'Turbo / correr'), tr('Shift', 'Mayús'), 'RB'],
    [tr('Step out / in', 'Bajar / subir'), 'E', 'X'],
    [tr('Change camera', 'Cambiar cámara'), 'C', 'Y'],
    [tr('Look around', 'Mirar alrededor'), tr('Drag', 'Arrastrar'), tr('Right stick', 'Stick derecho')],
    [tr('Look behind', 'Mirar atrás'), 'Q', tr('Press RS', 'Pulsar RS')],
    [tr('Horn', 'Claxon'), 'H', 'LB'],
    [tr('Skim stones at the beach', 'Rebotar piedras en la playa'), 'K', 'LB'],
    [tr('Return to car or road', 'Volver al coche o la carretera'), 'R', tr('Press LS', 'Pulsar LS')],
    [tr('Explore map', 'Mapa'), 'M', tr('View', 'Vista')],
    [tr('Pause', 'Pausa'), 'Esc', tr('Menu', 'Menú')],
    [tr('Race events', 'Carreras'), 'G', tr('Menu → Events', 'Menú → Carreras')],
    [tr('Restart run', 'Reiniciar prueba'), 'Y', tr('Menu → Restart', 'Menú → Reiniciar')],
    [tr('Photo mode', 'Modo foto'), 'V', ''],
    [tr('Light', 'Luz'), 'T', ''],
    [tr('Weather', 'Tiempo'), 'J', ''],
    [tr('Hide display', 'Ocultar interfaz'), 'U', ''],
    [tr('Stereo', 'Radio'), 'B', ''],
    [tr('Mute', 'Silenciar'), 'N', ''],
  ]
  return `<section class="panel simple controls">${banner(tr('Controls', 'Controles'), smallBrand)}
    <div class="grid">${rows.map(([text, k, pad]) => `<div class="keyrow"><span>${text}</span><kbd>${k}</kbd><small>${pad}</small></div>`).join('')}</div>
    <p class="annotation">${tr('D-pad to move between menu items · A to select · B to go back.', 'Muévete con la cruceta · A para elegir · B para volver.')}</p>
    <p class="annotation">${tr('On touch screens, steer with the arrows and drag to look. Hold the brake at a stop to reverse.', 'En pantalla táctil, gira con las flechas y arrastra para mirar. Con el coche parado, mantén el freno para dar marcha atrás.')}</p>
    <p class="annotation">${tr('On foot, hold the orange pedal to move. Tap the bolt to switch between walking and running. In the car, hold it to boost.', 'A pie, mantén pulsado el pedal naranja para avanzar. Toca el rayo para alternar entre andar y correr. En el coche, mantenlo pulsado para usar el turbo.')}</p>
    <p class="annotation">${tr('Chain handbrake slides to recharge boost. Cross the flags in order to set a time.', 'Encadena derrapes con el freno de mano para recargar el turbo. Pasa por los controles en orden para marcar un tiempo.')}</p>
    </section>`
}

function photo(g: Session, aperture?: boolean) {
  const label = tr('Depth of field (C)', 'Profundidad de campo (C)')
  const focus =
    aperture === undefined
      ? ''
      : `<button type="button" class="tool" data-act="aperture" aria-label="${label}" title="${label}" aria-pressed="${aperture}">${icon('aperture')}</button>`
  const tip = aperture
    ? tr('Tap or click to focus', 'Toca o haz clic para enfocar')
    : tr(
        'Drag to look around · Pinch or scroll to zoom',
        'Arrastra para mirar · Pellizca o usa la rueda para hacer zoom',
      )
  return `<div class="photoTools">${back()}
    <span>${escapeText(g.streets.district(g.focus))}</span>
    <div class="tools">${tool('lights', g.options.lighting === 'night' ? 'moon' : g.options.lighting === 'evening' ? 'dusk' : 'sun', tr('Change time of day', 'Cambiar la hora del día'), 'T')}${tool('weather', 'rain', g.options.rain ? tr('Clear skies', 'Despejar el cielo') : tr('Turn on rain', 'Activar la lluvia'), 'J')}${focus}${tool('hide', 'eye', tr('Hide controls', 'Ocultar controles'), 'U')}
    <button data-act="capture" class="item primary" aria-label="${tr('Save photo', 'Guardar foto')}">${icon('save')}<span>${tr('Save photo', 'Guardar foto')}</span></button></div>
    </div><div class="photoTip">${tip}</div>`
}

export function screen(g: Session, pin?: MapPin, aperture?: boolean) {
  switch (g.screen) {
    case 'skim':
    case 'skimPause':
      return stoneScreen(g)
    case 'clubhouse':
    case 'golfPause':
    case 'scorecard':
      return clubhouse(g)
    case 'golf':
      return golfScreen()
    case 'start':
      return start(g)
    case 'pause':
      return paused(g)
    case 'events':
      return races(g)
    case 'courier':
      return courier(g)
    case 'receipt':
      return receipt(g)
    case 'replay':
      return replayScreen(g)
    case 'result':
      return results(g)
    case 'garage':
      return garage(g)
    case 'map':
      return map(g, pin)
    case 'controls':
      return controls()
    case 'settings':
      return settings(g)
    case 'photo':
      return photo(g, aperture)
    default:
      return ''
  }
}
