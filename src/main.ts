import './ui/theme.ts'
import { gameFonts } from './ui/fonts.ts'
import { assetURL } from './files.ts'
import { initLanguage, tr } from './i18n.ts'
import { loadAssets } from './world/assets.ts'
import { GameApp } from './app.ts'
import { startFromSearch } from './start.ts'
import { prepareDriveAudio } from './sound/index.ts'

initLanguage()
const loader = document.querySelector<HTMLElement>('#loader')!
const phase = document.querySelector<HTMLElement>('#phase')!
const progress = document.querySelector('progress')!
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const root = document.querySelector<HTMLElement>('#ui')!
loader.querySelector('a')!.href = assetURL('credits.html')
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const retry = document.querySelector<HTMLButtonElement>('#reload')!
retry.textContent = tr('Reload game', 'Volver a cargar')
progress.setAttribute('aria-label', tr('Loading the coast', 'Cargando la costa'))
canvas.setAttribute(
  'aria-label',
  tr('Game view of San Pedro de Alcántara', 'Vista del juego de San Pedro de Alcántara'),
)
if (document.documentElement.lang === 'es')
  loader.querySelector('a')!.textContent = '© OpenStreetMap contributors · IGN · Overture · Créditos'
const graphicsMessage = tr(
  'WebGL 2 is unavailable. Enable hardware acceleration in your browser and reload.',
  'WebGL 2 no está disponible. Activa la aceleración por hardware en el navegador y vuelve a cargar la página.',
)

function recovery(message: string) {
  loader.hidden = false
  progress.hidden = true
  phase.textContent = message
  retry.hidden = false
}

async function launch() {
  if (!document.createElement('canvas').getContext('webgl2')) {
    throw Error(graphicsMessage)
  }
  const fonts = gameFonts()
  const pendingAssets = loadAssets((v) => {
    progress.value = v * 0.76
    phase.textContent =
      v < 0.5
        ? tr('Loading the coast', 'Cargando la costa')
        : tr('Loading Guadalmina Baja', 'Cargando Guadalmina Baja')
  })
  prepareDriveAudio()
  const assets = await pendingAssets
  phase.textContent = tr('Setting up the car', 'Preparando el coche')
  await Promise.all([nextFrame(), fonts])
  // Only a runnable game may dismiss the loader. A loss can arrive on
  // either side of the first frame.
  const game = new GameApp(canvas, root, assets, (state) => {
    if (state === 'ready') {
      loader.hidden = true
      retry.hidden = true
    } else
      recovery(
        state === 'lost'
          ? tr('Restoring graphics…', 'Restaurando gráficos…')
          : tr('Could not restore graphics.', 'No se han podido restaurar los gráficos.'),
      )
  })
  if (startFromSearch(game.game, location.search)) game.ui.show()
  progress.value = 0.93
  phase.textContent = tr('Preparing the first view', 'Preparando la vista inicial')
  await nextFrame()
  game.render(0, 0)
  progress.value = 1
  await nextFrame()
  game.start()
}
launch().catch((error: unknown) => {
  console.error(error)
  recovery(
    error instanceof Error && error.message === graphicsMessage
      ? error.message
      : tr(
          'Could not load the game. Check your connection and try again.',
          'No se ha podido cargar el juego. Comprueba tu conexión e inténtalo de nuevo.',
        ),
  )
})
