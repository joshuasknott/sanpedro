import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { launch } from '../qa/browser.mjs'
import { fps, duration } from './edit.mjs'

export function ffmpeg(args, probe = false) {
  const run = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-nostdin',
      '-y',
      '-loglevel',
      probe ? 'info' : 'warning',
      '-filter_complex_threads',
      '2',
      ...args,
    ],
    { encoding: 'utf8', stdio: probe ? 'pipe' : 'inherit' },
  )
  if (run.error) throw run.error
  if (run.status !== 0) throw Error(run.stderr?.slice(-1600) || 'FFmpeg exited with ' + run.status)
  return run.stderr
}

// Run the actual engine, surf, tyre and event synthesizers on the fixed-step
// telemetry. Isolate the music so that the mix can change without a 3D render.
export async function effects(frames, out) {
  const { page, harness, close } = await launch()
  try {
    await harness()
    const b64 = await page.evaluate(
      async ({ frames, fps }) => {
        const { renderSound } = await import('/scripts/film/sound.ts')
        const samples = await renderSound(frames, fps)
        const pcm = new Float32Array(samples.length * 2)
        for (let c = 0; c < 2; c++) {
          const channel = samples.getChannelData(c)
          for (let n = 0; n < channel.length; n++) pcm[n * 2 + c] = channel[n]
        }
        const raw = new Uint8Array(pcm.buffer)
        let encoded = ''
        for (let k = 0; k < raw.length; k += 24576)
          encoded += btoa(String.fromCharCode(...raw.subarray(k, k + 24576)))
        return encoded
      },
      { frames, fps },
    )
    const bytes = Buffer.from(b64, 'base64')
    if (bytes.length !== Math.round((frames.length * 48000) / fps) * 8) throw Error('Audio length mismatch')
    writeFileSync(out, bytes)
  } finally {
    await close()
  }
}

export function masterMix(stem, mix, seconds = duration) {
  const song = process.env.TRACK || 'public/audio/brisa.mp3'
  const args = [
    '-ss',
    String(duration - seconds),
    '-i',
    song,
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-i',
    stem,
  ]
  const useWav = song.endsWith('.wav')
  const graph =
    '[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=' +
    (useWav ? '-3.4dB' : '0dB') +
    `,afade=t=out:st=${seconds - 0.48}:d=0.48[music];[1:a]highpass=f=37,volume=1.20,afade=t=out:st=${seconds - 0.94}:d=0.90[engine];` +
    '[music][engine]amix=inputs=2:normalize=0:duration=shortest,loudnorm=I=-14:TP=-1.6:LRA=8'
  // Two passes avoid gain pumping on quiet cuts.
  const report = ffmpeg([...args, '-filter_complex', graph + ':print_format=json', '-f', 'null', '-'], true)
  const levels = JSON.parse(report.slice(report.lastIndexOf('{'), report.lastIndexOf('}') + 1))
  console.log('Input', levels.input_i, 'LUFS', levels.input_tp, 'dBTP')
  const measured =
    ':linear=true:measured_I=' +
    levels.input_i +
    ':measured_TP=' +
    levels.input_tp +
    ':measured_LRA=' +
    levels.input_lra +
    ':measured_thresh=' +
    levels.input_thresh +
    ':offset=' +
    levels.target_offset
  ffmpeg([...args, '-filter_complex', graph + measured, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', mix])
}
