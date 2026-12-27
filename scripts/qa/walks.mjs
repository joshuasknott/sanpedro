// Run real steering inputs against the complete scenery collision model.
// Time is simulated at the normal physics rate. Traffic is held still and
// the renderer does not run between ticks, so this is not a frame-rate test.
import { launch } from './browser.mjs'

const { page, harness, close } = await launch({ width: 480, height: 270 })
try {
  await harness()
  await page.evaluate(async () => {
    const [{ loadAssets }, { WorldView }, { searchPlaces }, { spots }, { followTrail }] = await Promise.all([
      import('/src/world/assets.ts'),
      import('/src/view/scene.ts'),
      import('/src/game/places.ts'),
      import('/src/game/events.ts'),
      import('/scripts/qa/baja-walk.ts'),
    ])
    const data = await loadAssets(() => {})
    const { game } = new WorldView(document.querySelector('canvas'), data)
    const targets = searchPlaces(game.streets, 'Guadalmina Baja', Infinity)
    if (targets.length < 35) throw Error('Missing Guadalmina destinations')
    const failures = []
    let count = 0
    let metres = 0
    // Calle 8, the beach car park, Las Bóvedas and across the river.
    for (const start of [undefined, 0, 4, 11]) {
      const from = start === undefined ? 'Start' : spots[start].name
      for (const place of targets) {
        try {
          game.title()
          game.roam(start)
          game.exitOrEnter()
          game.navigate(place.spot, place.spot === undefined ? place : undefined)
          metres += followTrail(game).metres
          game.navigate(undefined, game.parkedPin)
          metres += followTrail(game).metres
          if (!game.carInReach) throw Error('Finish outside the door radius')
          game.exitOrEnter()
          if (game.walking || game.destination) throw Error('Could not return to driving')
          count++
        } catch (e) {
          failures.push([from, place.name, e.message])
        }
      }
      console.log(from, count, 'round trips so far')
    }
    if (failures.length) throw Error('Unfinished walks ' + JSON.stringify(failures))
    console.log(count, 'round trips across', targets.length, 'destinations,', Math.round(metres / 1000), 'km')
  })
} finally {
  await close()
}
