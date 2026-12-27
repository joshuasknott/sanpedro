// Web fonts improve the in-game graphics but a slow font CDN must not keep
// the player behind the loader. CSS can swap the faces in after startup.
export async function gameFonts() {
  let timer: number | undefined
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('italic 900 80px "Barlow Condensed"'),
        document.fonts.load('700 14px Manrope'),
      ]),
      new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, 1100)
      }),
    ])
  } catch {
    // System and canvas fallbacks remain available.
  } finally {
    window.clearTimeout(timer)
  }
}
