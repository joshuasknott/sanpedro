# Filming San Pedro

[Watch both cuts](https://joshuasknott.github.io/sanpedro/trailer/) · [Download 16∶9](https://joshuasknott.github.io/sanpedro/media/san-pedro.mp4) · [Download 9∶16](https://joshuasknott.github.io/sanpedro/media/san-pedro-vertical.mp4)

The standalone player opens the vertical film on narrow portrait screens. Use [a widescreen link](https://joshuasknott.github.io/sanpedro/trailer/launch.html) or [a vertical link](https://joshuasknott.github.io/sanpedro/trailer/vertical.html) to share a specific edit. Run `npm run build:site` followed by `npm run test:trailer` to check layout, film selection, playback and replay in Chromium.

Both films use the game's WebGL scene. The longer edit follows the coast into town and returns to Guadalmina for sunset. The vertical edit puts the camera closer to the Riviera, follows a runner onto the beach and cuts from a head-to-head pass to a sunset drive.

| Edit | Picture | Length | Frames |
| --- | --- | --- | --- |
| Launch | 1920 × 1080 | 42 s | 1,260 |
| Portrait | 1080 × 1920 | 19 s | 570 |

## Camera and sound

[The edit](../scripts/film/edit.mjs) defines the cut times and camera poses. For a moving car, the first three values are the lens position in metres to the right, above and ahead of the car. The next three give its aim point. Field of view and roll are in degrees. World cameras use local east, height and south coordinates. Each edit has its own framing.

[The stage](../scripts/film/stage.mjs) runs the driving simulation at 120 Hz with the [course test driver](../scripts/qa/driver.ts). Four physics updates produce one frame. This allows a slow renderer to make a smooth film. Driver inputs, camera moves and the time of day are directed. The checkpoint, delivery and rival sequences include the playable display. The location captions, colour grade and end titles are added in the edit.

[Sound](../scripts/film/sound.ts) uses OfflineAudioContext to replay game sounds against each frame's engine speed, throttle, gear, braking, wheel slip, opponent position, footfalls and event cues. The two mixes use **Brisa** from the in-game stereo. The portrait version joins the track at 23 seconds.

## Make another cut

Use Node.js 24, the locked npm dependencies, a Chromium browser and FFmpeg with libx264, AAC and libwebp. The checks also use ffprobe. Run commands from the project root. Set `CHROMIUM_PATH` if the browser is outside the [usual locations](../scripts/qa/browser.mjs). Software WebGL works for offline capture. For normal hardware acceleration, set `CHROMIUM_GPU=system`. Allow a few gigabytes of scratch space under `.cache/`.

Start by checking the opening, middle and closing frames of selected shots.

```sh
npm ci
npm run trailer:render -- --board tide avenue pueblo
npm run trailer:render -- --portrait --board arena sol
```

Full renders and postcards use Ultra graphics. The quick shot boards use Auto. Set `Q` to override either quality preset.

```sh
npm run trailer:render
npm run trailer:master
npm run trailer:render -- --portrait
npm run trailer:master -- --portrait
node scripts/film/check.mjs
```

The renderer writes a JPEG and a telemetry file for each frame under `.cache/rushes/` or `.cache/portrait/`. It can resume an interrupted render. To re-shoot a changed scene, move its existing shot folder aside and pass the shot name to the same command. Keep each cut in a separate folder when using the `OUT` override. Clear the corresponding sequence and title cache if you change the total duration.

The master draws titles with the game's fonts, mixes the audio in two passes, and writes fast-start H.264 and stereo AAC files into `media/`. The web version caps video at 9 Mb/s. Add `--archive` for the 15 Mb/s master and set `MOVIE` to choose a different output path. By default it uses the included MP3. Set `TRACK` to a 42-second stereo WAV of the same score to use the uncompressed source, as in the release. The `--reuse-graphics` and `--reuse-effects` switches are for remastering with unchanged titles and telemetry. The checker verifies stream formats, lengths and frame counts, decodes the files, and looks for freezes, black intervals and audio peaks. Set `FILM_DIR` to check a second delivery folder, keeping the same two filenames.

## Stills

After mastering both films, refresh the two player posters, social image and README gallery.

```sh
node scripts/qa/capture.mjs follow-run
npm run trailer:art
```

The [postcard camera](../scripts/film/postcards.mjs) is separate. Run `node scripts/film/postcards.mjs` to produce the twelve collectible views. See [credits and licences](../CREDITS.md) for the geographic data, music, textures and type.
