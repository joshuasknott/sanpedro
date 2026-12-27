// Only presentation changes with language. Course identifiers, challenge
// links, physics and stored results are shared across both languages.
export type Language = 'en' | 'es'
export let language: Language = 'en'
const key = 'alcantara.riviera.language'

export function tr(english: string, spanish: string) {
  return language === 'es' ? spanish : english
}
export function decimal(value: number, places: number) {
  const text = value.toFixed(places)
  return language === 'es' ? text.replace('.', ',') : text
}
export function locale() {
  return tr('en-GB', 'es-ES')
}

export function setLanguage(next: Language, remember = false) {
  language = next
  if (typeof document !== 'undefined') document.documentElement.lang = next
  if (!remember || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, next)
  } catch {
    // The current session still works in private or embedded browsers.
  }
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next)
      history.replaceState(history.state, '', url)
    }
  } catch {
    // Some embedded browsers restrict history edits. Keep the active selection.
  }
}

export function initialLanguage(search: string, saved: string | null, browser: string): Language {
  const forced = new URLSearchParams(search).get('lang')
  if (forced === 'en' || forced === 'es') return forced
  if (saved === 'en' || saved === 'es') return saved
  return /^es(?:-|$)/i.test(browser) ? 'es' : 'en'
}
export function initLanguage() {
  let saved = null
  try {
    saved = window.localStorage.getItem(key)
  } catch {
    // Storage is optional. Language can always be selected on the title screen.
  }
  setLanguage(initialLanguage(window.location.search, saved, navigator.language))
}
