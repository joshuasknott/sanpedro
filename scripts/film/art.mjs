// Reuse full-size in-engine frames for the social cover and repository stills.
import { existsSync, mkdirSync } from 'node:fs'
import { ffmpeg } from './mix.mjs'
import { edit } from './edit.mjs'

const pad = (n) => String(n).padStart(4, '0')
const rushes = process.env.OUT || '.cache/rushes'
const still = (id, frame) => rushes + '/' + id + '/' + pad(frame) + '.jpg'
const sol = edit.find((shot) => shot.id === 'sol')
const frame = 90
const logo = '.cache/graphics/' + pad(sol.first + frame) + '.png'

ffmpeg([
  '-v',
  'error',
  '-i',
  still(sol.id, frame),
  '-i',
  logo,
  '-filter_complex',
  '[0:v][1:v]overlay=format=rgb,crop=1920:1008:0:55,scale=1200:630:flags=lanczos',
  '-frames:v',
  '1',
  '-q:v',
  '2',
  'public/share.jpg',
])

if (!process.argv.includes('--cover-only')) {
  const portrait = '.cache/portrait/avenue/0020.jpg'
  const posters = [[still(sol.id, frame), '1600:900', 'launch']]
  if (existsSync(portrait)) posters.push([portrait, '900:1600', 'vertical'])
  for (const [input, size, name] of posters) {
    ffmpeg([
      '-v',
      'error',
      '-i',
      input,
      '-vf',
      'scale=' + size + ':flags=lanczos',
      '-frames:v',
      '1',
      '-quality',
      '91',
      '-compression_level',
      '6',
      'trailer/' + name + '.webp',
    ])
  }

  mkdirSync('docs/images', { recursive: true })
  const images = [
    ['calle-4', still('gates', 42)],
    ['hoyo-11', still('eleven', 13)],
    ['guadalmina', '.cache/qa/1280/follow-run.jpg'],
    ['duero', still('duero', 29)],
  ]
  for (const [name, input] of images) {
    ffmpeg([
      '-v',
      'error',
      '-i',
      input,
      '-vf',
      'scale=960:540:flags=lanczos',
      '-frames:v',
      '1',
      '-quality',
      '88',
      '-compression_level',
      '6',
      'docs/images/' + name + '.webp',
    ])
  }
}
