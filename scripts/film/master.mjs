// node scripts/film/master.mjs [--portrait] [--archive]
// A complete pass reads only the rendered shots, local sound sources, and fonts.
// --reuse-graphics and --reuse-effects speed up a subsequent grade or remix.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import { format, fps } from './edit.mjs'
import { link, makeGraphics } from './graphics.mjs'
import { effects, masterMix, ffmpeg } from './mix.mjs'

const args = process.argv.slice(2)
const take = format(args.includes('--portrait'))
const archive = args.includes('--archive')
const { edit, duration, portrait, width, height } = take
const takes = process.env.OUT || take.folder
const prefix = portrait ? '.cache/vertical-' : '.cache/'
const graphics = prefix + 'graphics',
  sequence = prefix + 'sequence',
  stem = prefix + 'effects.f32'
const mix = prefix + 'master.wav',
  file = process.env.MOVIE || (portrait ? 'media/san-pedro-vertical.mp4' : 'media/san-pedro.mp4')
const pad = (i) => String(i).padStart(4, '0')
const audio = []
mkdirSync(sequence, { recursive: true })
for (const shot of edit) {
  for (let i = 0; i < shot.count; i++) {
    const p = takes + '/' + shot.id + '/' + pad(i)
    const frame = JSON.parse(readFileSync(p + '.json', 'utf8'))
    if (
      frame.dimensions[0] !== width ||
      frame.dimensions[1] !== height ||
      !existsSync(p + '.jpg') ||
      frame.audio.cut !== (i === 0) ||
      audio.length !== shot.first + i
    )
      throw Error('Check ' + p)
    audio.push(frame.audio)
    link(p + '.jpg', sequence + '/' + pad(shot.first + i) + '.jpg')
  }
}
if (audio.length !== fps * duration) throw Error('Incomplete edit')
if (!args.includes('--reuse-graphics')) await makeGraphics(graphics, take)
if (!args.includes('--reuse-effects')) await effects(audio, stem)
masterMix(stem, mix, duration)
mkdirSync(dirname(file), { recursive: true })
const input = (pattern) => ['-threads', '2', '-framerate', String(fps), '-start_number', '0', '-i', pattern]
const night = edit.filter((s) => s.sky === 'night')
const nightStart = night[0].first
const nightEnd = night.at(-1).first + night.at(-1).count - 1
const picture =
  '[0:v]scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv444p,' +
  "eq=gamma=1.12:saturation=1.05:enable='between(n," +
  nightStart +
  ',' +
  nightEnd +
  ")'," +
  'eq=contrast=1.022:saturation=1.028,' +
  'scale=in_color_matrix=bt709:in_range=tv,format=rgb24[game];' +
  '[game][1:v]overlay=shortest=1:format=rgb,fade=in:0:9,fade=out:' +
  (fps * duration - 12) +
  ':11,' +
  'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[out]'
ffmpeg([
  ...input(sequence + '/%04d.jpg'),
  ...input(graphics + '/%04d.png'),
  '-i',
  mix,
  '-filter_complex',
  picture,
  '-map',
  '[out]',
  '-map',
  '2:a',
  '-t',
  String(duration),
  '-metadata',
  'title=San Pedro de Alcántara | ' + (portrait ? 'Guadalmina Baja' : 'Launch Trailer'),
  '-metadata',
  'artist=San Pedro de Alcántara',
  '-metadata',
  'comment=Game footage • joshuasknott.github.io/sanpedro/',
  '-c:v',
  'libx264',
  '-threads',
  '3',
  '-profile:v',
  'high',
  '-level:v',
  '4.1',
  '-preset',
  'slow',
  '-crf',
  archive ? '16' : '17',
  '-maxrate',
  archive ? '15M' : '9M',
  '-bufsize',
  archive ? '22M' : '13M',
  '-g',
  '60',
  '-colorspace',
  'bt709',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-c:a',
  'aac',
  '-b:a',
  '256k',
  '-ar',
  '48000',
  '-movflags',
  '+faststart',
  file,
])
console.log(file, Math.round(statSync(file).size / 1e5) / 10 + ' MB')
