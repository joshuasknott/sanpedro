import { searchPlaces, type MapPlace } from '../game/places.ts'
import { tr } from '../i18n.ts'
import type { Streets } from '../world/town.ts'
import { escapeText, icon } from './icons.ts'

export type MapPin = Pick<MapPlace, 'x' | 'z'> & Partial<Pick<MapPlace, 'name' | 'area'>>

export function streetSearch() {
  return `<div class="streetSearch" role="search">
  ${icon('search', 18)}
  <input type="search" role="combobox" aria-label="${tr('Search streets or places', 'Buscar calles o lugares')}"
    placeholder="${tr('Streets or places', 'Calles o lugares')}"
    aria-autocomplete="list" aria-expanded="false" aria-controls="placeMatches"
    autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="search" maxlength="70">
  <div id="placeMatches" role="listbox" aria-label="${tr('Matching places', 'Lugares encontrados')}" hidden></div>
</div>`
}

// Keep focus in the native text field until a destination is chosen. Typing,
// paging through matches and cancelling should never operate the car or its map.
export function bindSearch(root: HTMLElement, streets: Streets, pick: (place: MapPlace) => void) {
  const input = root.querySelector<HTMLInputElement>('.streetSearch input')!
  const list = root.querySelector<HTMLElement>('#placeMatches')!
  let places: MapPlace[] = []
  let selected = 0
  function close() {
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
  }
  function highlight(index: number) {
    if (!places.length) return
    selected = (index + places.length) % places.length
    for (let i = 0; i < places.length; i++) list.children[i].setAttribute('aria-selected', String(i === selected))
    const active = list.children[selected]
    input.setAttribute('aria-activedescendant', active.id)
    active.scrollIntoView({ block: 'nearest' })
  }
  function find() {
    const text = input.value.trim()
    if (!text) return close()
    places = searchPlaces(streets, text)
    list.innerHTML =
      places
        .map(
          (p, i) =>
            `<div role="option" id="place-${i}" data-place="${i}">${icon(p.spot === undefined ? 'pin' : 'album', 17)}
      <span>${escapeText(p.name)}<small>${escapeText(p.area)}</small></span></div>`,
        )
        .join('') ||
      `<div role="option" aria-disabled="true">${tr('No matching streets or places', 'No se han encontrado calles ni lugares')}</div>`
    list.hidden = false
    input.setAttribute('aria-expanded', 'true')
    input.removeAttribute('aria-activedescendant')
    list.scrollTop = 0
    highlight(0)
  }
  input.addEventListener('input', find)
  input.addEventListener('focus', find)
  input.addEventListener('blur', close)
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') {
      input.value = ''
      input.blur()
    } else if (!list.hidden && places.length) {
      if (e.key === 'Enter') pick(places[selected])
      else highlight(selected + (e.key === 'ArrowDown' ? 1 : -1))
    }
  })
  // Mousedown precedes blur on a mouse and follows a completed tap on touch.
  // Preserve native touch scrolling while the dropdown is open.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  list.addEventListener('click', (e) => {
    const row = (e.target as Element).closest<HTMLElement>('[data-place]')
    if (row) pick(places[Number(row.dataset.place)])
  })
}
