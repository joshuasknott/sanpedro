import '@fontsource/barlow-condensed/latin-900-italic.css'
import './screen.css'
import scope from './launch.webp'
import reel from './vertical.webp'

const video = document.querySelector('video')!
const watch = document.querySelector<HTMLButtonElement>('#watch')!
const wide = document.querySelector<HTMLButtonElement>('#wide')!
const vertical = document.querySelector<HTMLButtonElement>('#vertical')!
const error = document.querySelector<HTMLElement>('#problem')!
const download = document.querySelector<HTMLAnchorElement>('#download')!
const share = document.querySelector<HTMLButtonElement>('#share')!
const message = document.querySelector<HTMLElement>('#messages')!
const manual = document.querySelector<HTMLInputElement>('#manual')!
function filmURL(tall: boolean) {
  if (import.meta.env.PROD) return new URL(tall ? 'vertical.html' : 'launch.html', location.href)
  return new URL(tall ? '?cut=vertical' : '?cut=wide', location.href)
}
let hide: number | undefined
let portrait = false

function choose(tall: boolean) {
  portrait = tall
  document.documentElement.classList.toggle('portrait', tall)
  wide.setAttribute('aria-pressed', String(!tall))
  vertical.setAttribute('aria-pressed', String(tall))
  const title = tall ? 'Vertical cut' : 'Launch trailer'
  const file = tall ? 'san-pedro-vertical.mp4' : 'san-pedro.mp4'
  document.title = 'San Pedro de Alcántara · ' + title
  const selected = filmURL(tall)
  if (location.href !== selected.href) history.replaceState(null, '', selected)
  document.querySelector('#heading')!.textContent = title
  watch.setAttribute('aria-label', 'Play ' + title.toLowerCase())
  video.setAttribute('aria-label', 'San Pedro de Alcántara · ' + title)
  video.pause()
  video.controls = false
  video.poster = tall ? reel : scope
  video.src = download.href = '../media/' + file
  error.querySelector('a')!.href = download.href
  watch.hidden = false
  manual.hidden = message.hidden = error.hidden = true
}

function switchFilm(tall: boolean) {
  if (portrait === tall) return
  choose(tall)
}
wide.addEventListener('click', () => switchFilm(false))
vertical.addEventListener('click', () => switchFilm(true))
watch.addEventListener('click', async () => {
  if (watch.disabled) return
  watch.disabled = true
  video.controls = true
  try {
    await video.play()
    watch.hidden = true
    video.focus({ preventScroll: true })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    watch.hidden = true
    error.hidden = false
  } finally {
    watch.disabled = false
  }
})
video.addEventListener('error', () => {
  watch.hidden = true
  error.hidden = false
})
video.addEventListener('ended', () => {
  const focused = document.activeElement === video
  video.controls = false
  video.load()
  watch.hidden = false
  if (focused) watch.focus({ preventScroll: true })
})

share.addEventListener('click', async () => {
  const url = filmURL(portrait)
  if (navigator.share) {
    try {
      await navigator.share({ title: video.getAttribute('aria-label')!, url: url.href })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url.href)
    clearTimeout(hide)
    message.textContent = 'Film link copied'
    message.hidden = false
    hide = window.setTimeout(() => {
      message.hidden = true
    }, 2600)
  } catch {
    manual.hidden = false
    manual.value = url.href
    manual.focus()
    manual.select()
  }
})
manual.addEventListener('blur', () => {
  manual.hidden = true
})
manual.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') share.focus()
})
const requested =
  new URL(location.href).searchParams.get('cut') ??
  (location.pathname.endsWith('/vertical.html')
    ? 'vertical'
    : location.pathname.endsWith('/launch.html')
      ? 'wide'
      : null)
choose(
  requested === 'vertical' ||
    (requested !== 'wide' && matchMedia('(orientation: portrait) and (max-width: 720px)').matches),
)
