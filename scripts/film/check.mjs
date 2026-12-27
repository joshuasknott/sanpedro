// Inspect both delivery files, including a complete A/V decode.
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { openSync, readSync, closeSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'
import { format, fps } from './edit.mjs'

for (const portrait of [false, true]) {
  if ((process.argv.includes('--portrait') && !portrait) || (process.argv.includes('--landscape') && portrait))
    continue
  const { width, height, duration } = format(portrait)
  const file = join(process.env.FILM_DIR || 'media', portrait ? 'san-pedro-vertical.mp4' : 'san-pedro.mp4')
  const bytes = statSync(file).size
  const header = Buffer.alloc(1024)
  const handle = openSync(file, 'r')
  try {
    readSync(handle, header)
  } finally {
    closeSync(handle)
  }
  assert.ok(header.indexOf('moov') > 0, 'Movie index must precede media data')
  const { streams } = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', file], { encoding: 'utf8' }),
  )
  const video = streams.find((s) => s.codec_type === 'video')
  const sound = streams.find((s) => s.codec_type === 'audio')
  assert.deepEqual(
    [video.width, video.height, video.codec_name, video.pix_fmt, video.color_space, video.avg_frame_rate],
    [width, height, 'h264', 'yuv420p', 'bt709', fps + '/1'],
  )
  assert.deepEqual([sound.codec_name, sound.channels, sound.sample_rate], ['aac', 2, '48000'])
  assert.equal(Number(video.nb_frames), fps * duration)
  for (const stream of [video, sound]) {
    assert.ok(Math.abs(Number(stream.start_time)) < 0.01)
    assert.ok(Math.abs(Number(stream.duration) - duration) < 0.024)
  }
  const report = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-nostdin',
      '-nostats',
      '-xerror',
      '-threads',
      '2',
      '-filter_threads',
      '2',
      '-i',
      file,
      '-vf',
      'blackdetect=d=0.45:pix_th=0.02,freezedetect=n=-65dB:d=0.8',
      '-af',
      'loudnorm=I=-14:TP=-1.6:LRA=8:print_format=json',
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  if (report.error) throw report.error
  assert.equal(report.status, 0, report.stderr)
  const log = report.stderr
  assert.doesNotMatch(log, /black_start:|freeze_start:/)
  const levels = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1))
  console.log(levels.input_i, 'LUFS', levels.input_tp, 'dBTP')
  assert.ok(Math.abs(Number(levels.input_i) + 14) < 1.6 && Number(levels.input_tp) < 0, 'Check final mix')
  console.log(file, video.nb_frames + ' frames', duration + ' s', (bytes / 1e6).toFixed(1) + ' MB')
}
