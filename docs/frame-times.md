# Gameplay frame times

Run from the checkout you want to measure. This PowerShell example runs all eight cases serially in one hidden Chromium session.

```powershell
$env:CHROMIUM_GPU = 'native'
$env:WIDTH = '1920'
$env:HEIGHT = '1080'
$env:LEVEL = 'High'
$env:WARMUP_MS = '2000'
$env:DURATION_MS = '20000'
$env:CASES = 'calle16-walk,calle16-drive,walk,drive,beach,calle9-drive,calle3-walk,calle8-drive'
$env:REPORT = 'high-1080p'
node scripts/qa/frame-times.mjs
```

Defaults are `walk,drive`, 1280 × 720, High, 2,000 ms warm-up and 10,000 ms per case. Use a fixed `LEVEL` of Eco, High or Ultra. Set `CHROMIUM_PATH` to select a browser executable. Unset `CHROMIUM_GPU` uses SwiftShader. For Mesa under Linux use `CHROMIUM_GPU=mesa` with an X display.

| Case            | Route                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------- |
| `calle16-walk`  | South-east from the western end of Calle 16                                                       |
| `calle16-drive` | Drive the first stretch of Calle 16 towards the villas                                            |
| `walk`          | Continue along the north pavement of Calle 16                                                     |
| `drive`         | Drive the middle stretch of Calle 16 towards Calle 8                                              |
| `beach`         | Walk east along the sand near the groyne                                                          |
| `calle9-drive`  | Drive south-west past the hotel towards the Calle 9A beach access                                 |
| `calle3-walk`   | Walk south-east on the right pavement from the Calle 6 junction towards the bend near Las Bóvedas |
| `calle8-drive`  | Drive south on Calle 8 towards the bend before the Pueblo approach                                |

After shader setup and stationary warm-up, sampling starts 0.4 simulated seconds into motion. Walks hold W. Drives press and release W at 8 and 11 m/s on Calle 16, 3.5 and 5.5 m/s on Calle 9, and 5 and 7 m/s on Calle 8. The shorter approaches use lower speeds to stay on their straight sections for 20 seconds. Check end poses if extending a run.

Results go to `.cache/<REPORT>.json` (default `.cache/frame-times.json`). Use a different name for each run. Compare valid cases with matching renderer, drawing size, quality, simulation time and distance. Check `software` before interpreting results. FPS is rendered animation-frame intervals divided by elapsed seconds. `frameMs` summarises those intervals. `callbackMs` measures time inside the game callback, including driver waits. Display presentation and GPU completion are unmeasured.
