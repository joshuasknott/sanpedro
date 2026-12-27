// At full resolution the lettering and the emblems stay crisp over the moving 3D scene.
// The location cuts use the same warm white, orange and faces as the game.
import { copyFileSync, linkSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { format, fps } from './edit.mjs'
import { launch } from '../qa/browser.mjs'

export function link(source, destination) {
  rmSync(destination, { force: true })
  try {
    linkSync(source, destination)
  } catch {
    copyFileSync(source, destination)
  }
}

export async function makeGraphics(folder, take = format(false)) {
  const { width, height, portrait, duration, edit } = take
  mkdirSync(folder, { recursive: true })
  const { page, harness, close } = await launch({ width, height })
  try {
    await harness()
    await page.evaluate(
      async ({ width, height, portrait }) => {
        await import('/src/ui/theme.ts')
        const { exportCredit, mapCredit } = await import('/src/ui/credits.ts')
        const emblem = new Image()
        emblem.src = '/sun.svg'
        await Promise.all([
          emblem.decode(),
          document.fonts.load('italic 900 190px "Barlow Condensed"'),
          document.fonts.load('800 48px Manrope'),
          document.fonts.load('600 20px Manrope'),
        ])
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const c = canvas.getContext('2d', { willReadFrequently: true })
        const clamp = (t) => Math.min(1, Math.max(0, t)),
          smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
        const ease = (t) => 1 - (1 - clamp(t)) ** 4
        const hot = '#ff5b2e',
          light = '#fffaf0'
        function text(value, x, y, font, spacing = 0, max = 1800, color = light) {
          c.fillStyle = color
          c.font = font
          c.letterSpacing = spacing + 'px'
          c.fillText(value, x, y, max)
        }
        function slash(x, y, w, h) {
          c.save()
          c.translate(x, y)
          c.transform(1, 0, -0.3, 1, 0, 0)
          c.fillStyle = hot
          c.fillRect(0, 0, w, h)
          c.restore()
        }
        function shade(x, y, x2, y2, alpha) {
          const gradient = c.createLinearGradient(x, y, x2, y2)
          gradient.addColorStop(0, 'rgba(4,13,21,' + alpha + ')')
          gradient.addColorStop(1, 'rgba(4,13,21,0)')
          c.fillStyle = gradient
          c.fillRect(0, 0, width, height)
        }
        function city(t, left, caption, subtitle, inset) {
          c.globalAlpha = smooth(t / 0.18) * smooth(left / 0.24)
          shade(0, 1090, 0, 580, 0.65)
          const p = ease((t - 0.03) / 0.46),
            q = ease((t - 0.12) / 0.46)
          c.save()
          if (inset) c.translate(1050, 0)
          c.beginPath()
          c.rect(107, 760, 1010, 227)
          c.clip()
          c.save()
          c.globalAlpha *= p
          text(caption, 111 - 75 * (1 - p), 901, 'italic 900 89px "Barlow Condensed"', -2.5, 850)
          c.restore()
          slash(117, 939, 70 * ease(t / 0.5), 8)
          c.globalAlpha *= q
          text(subtitle, 212 - 47 * (1 - q), 953, '800 27px Manrope', 5.3, 670)
          c.restore()
        }
        function identity(t) {
          const p = ease(t / 0.49),
            q = ease((t - 0.11) / 0.58),
            r = ease((t - 0.17) / 0.65),
            s = ease((t - 0.42) / 0.44)
          c.globalAlpha = 0.65 + 0.35 * p
          shade(0, 0, 1100, 166, 0.85)
          shade(0, 1080, 0, 885, 0.68)
          c.globalAlpha = p
          c.drawImage(emblem, 119, 274 + 25 * (1 - p), 78, 65)
          text('COSTA DEL SOL', 229 + 44 * (1 - p), 321, '800 27px Manrope', 8.2, 460)
          c.save()
          c.beginPath()
          c.rect(96, 344, 870, 178)
          c.clip()
          c.globalAlpha = q
          text(
            'SAN PEDRO',
            109 - 106 * (1 - q),
            503 + 122 * (1 - q),
            'italic 900 207px "Barlow Condensed"',
            -2.8,
            785,
          )
          c.restore()
          c.globalAlpha = r
          slash(122, 559, 98 * r, 10)
          text('DE ALCÁNTARA', 250 + 23 * (1 - r), 580, '800 44px Manrope', 14.5, 644)
          c.globalAlpha = s
          text('PLAY FREE IN YOUR BROWSER', 118, 735 + 26 * (1 - s), '800 24px Manrope', 3.4, 767, '#ffb397')
          text('joshuasknott.github.io/sanpedro/', 115, 793 + 26 * (1 - s), '800 44px Manrope', -1.2, 822)
          c.globalAlpha = p
          c.textAlign = 'center'
          text(exportCredit[0], 960, 1008, '600 21px Manrope', 0.2, 1710)
          text(exportCredit[1], 960, 1039, '600 21px Manrope', 0.2, 1710)
          c.textAlign = 'left'
        }
        function verticalTitle(t) {
          const p = ease(t / 0.49),
            q = ease((t - 0.08) / 0.45),
            r = ease((t - 0.21) / 0.56),
            s = ease((t - 0.4) / 0.46)
          shade(0, 0, 0, 920, 0.87)
          shade(0, 1920, 0, 1215, 0.9)
          c.textAlign = 'center'
          c.globalAlpha = p
          c.drawImage(emblem, 490, 169 + 21 * (1 - p), 100, 83)
          text('COSTA DEL SOL', 544, 318 + 24 * (1 - p), '800 29px Manrope', 8.4, 650)
          c.globalAlpha = q
          c.save()
          c.beginPath()
          c.rect(54, 335, 970, 207)
          c.clip()
          text('SAN PEDRO', 535, 515 + 159 * (1 - q), 'italic 900 218px "Barlow Condensed"', -3.5, 855)
          c.restore()
          c.globalAlpha = r
          text('DE ALCÁNTARA', 548, 604 + 30 * (1 - r), '800 47px Manrope', 15, 835)
          slash(540 - 58 * r, 665, 116 * r, 10)
          c.globalAlpha = s
          text('PLAY FREE IN YOUR BROWSER', 540, 1398 + 24 * (1 - s), '800 29px Manrope', 3.8, 828, '#ffb397')
          text('joshuasknott.github.io/sanpedro/', 540, 1470 + 24 * (1 - s), '800 47px Manrope', -1.1, 875)
          c.globalAlpha = p
          mapCredit.forEach((line, i) => text(line, 540, 1586 + i * 33, '600 23px Manrope', 0.1, 878))
        }
        function verticalPlace(t, left) {
          c.globalAlpha = smooth(t / 0.17) * smooth(left / 0.2)
          shade(0, 0, 0, 575, 0.81)
          c.textAlign = 'center'
          const p = ease(t / 0.37),
            q = ease((t - 0.13) / 0.41)
          c.globalAlpha *= p
          text('GUADALMINA BAJA', 535, 318 + 54 * (1 - p), 'italic 900 115px "Barlow Condensed"', -2.4, 861)
          c.globalAlpha *= q
          text('MARBELLA, SPAIN', 544, 390 + 19 * (1 - q), '800 31px Manrope', 6, 810)
        }
        window.frame = ({ id, t, left }) => {
          c.clearRect(0, 0, width, height)
          c.save()
          if (portrait) {
            if (id === 'sol') verticalTitle(t)
            if (id === 'avenue') verticalPlace(t, left)
          } else
            switch (id) {
              case 'tide':
                city(t - 0.19, left, 'GUADALMINA BAJA', 'MARBELLA, SPAIN')
                break
              case 'eleven':
                city(t, left, 'HOYO 11', 'GUADALMINA SUR', true)
                break
              case 'duero':
                city(t, left, 'MARQUÉS DEL DUERO', 'SAN PEDRO DE ALCÁNTARA')
                break
              case 'sol':
                identity(t)
                break
            }
          c.restore()
          return canvas.toDataURL('image/png').split(',')[1]
        }
      },
      { width, height, portrait },
    )
    const reusable = new Map()
    const places = portrait ? ['avenue'] : ['tide', 'eleven', 'duero']
    for (const shot of edit) {
      const { id, first, count } = shot
      for (let i = 0; i < count; i++) {
        const t = i / fps,
          left = (count - i - 1) / fps
        let key = 'blank'
        if (places.includes(id)) key = id + (t > 1 && left > 0.28 ? 'hold' : i)
        else if (id === 'sol') key = id + (t > 1 ? 'hold' : i)
        const file = folder + '/' + String(first + i).padStart(4, '0') + '.png'
        if (!reusable.has(key)) {
          const png = await page.evaluate((opt) => window.frame(opt), { id, t, left })
          rmSync(file, { force: true })
          writeFileSync(file, Buffer.from(png, 'base64'))
          reusable.set(key, file)
        } else link(reusable.get(key), file)
      }
    }
    console.log('Composited', duration * fps, 'title frames from', reusable.size, 'draws')
  } finally {
    await close()
  }
}
