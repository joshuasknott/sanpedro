# Compiling the map

The game builds from the compiled assets in `public/data`, `public/art` and local TypeScript modules. No survey downloads are needed to play or build. See [credits](../CREDITS.md) for attribution and licences.

For the December 2026 [Guadalmina Baja update](#guadalmina-baja), skip the [base map refresh](#base-map). It overwrites the updated town and omits the district changes.

## Production placements, relief and paving

Development calculates the trees, street furniture and pedestrian paths from the current map. After Vite, `npm run build` runs [the placement compiler](../scripts/map/placements.ts) on the same data and writes `dist/data/placements.bin`. This gzip stream contains ordered planting records, road markings, posts, street furniture, collision data and paths for walkers and cyclists. Travellers are spawned at runtime. It avoids rebuilding the layout on every page load. The generated file belongs with the derived geographic data. Distribute it alongside the rest of the build.

The [round-trip test](../tests/placements.test.ts) compares the live and compressed layouts on this map, including the road triangles after clipping. Use `npm run build` again after a change to a survey or generator. The in-game time-trial opponent recordings are a separate asset. Regenerate those with `node --experimental-strip-types scripts/qa/record-pace.ts` after changing route gates or vehicle physics.

The same build writes `dist/data/relief-1.bin`. Production loads this single gzip stream for terrain. Development reads `altitude.bin`, `region.bin` and `sierra.bin` directly. Both paths keep every town and regional height and select the same 46 rings of 450 samples used by the mountain mesh. The pack stores two rounds of 16-bit differences in that order. The [decoder](../src/world/relief.ts) reverses both rounds before interpreting town heights as signed centimetres. The [relief test](../tests/relief.test.ts) checks the samples and mountain vertices against the original grids.

The build also packs the paved mesh into `dist/data/surface-1.bin`. Its gzip stream starts with the SRF1 identifier, tile count and four 16-bit header values per tile. The [encoder](../scripts/map/surface-codec.ts) groups vertex kinds, grid-cell differences and exact local offsets into separate streams, then predicts triangle indices and writes literal exceptions. The [decoder](../src/world/surface-codec.ts) rebuilds the original signed values before any collision or visual sampling. The [surface test](../tests/surface-codec.test.ts) checks every value against `surface.bin`. Only the hosted copies of the four replaced input grids are removed after both outputs have been written. The originals stay in `public/data/` for development.

## Source coverage

The base OpenStreetMap and IGN requests date from 26 December 2026. Image capture and survey dates vary. [source.py](../scripts/map/source.py) defines the requests and caches the inputs in `.cache/`. Bounds below use west, south, east, north in degrees. The PNOA WMS requests use latitude first.

| Source                                                                      | Cached input | Bounds                         |
| --------------------------------------------------------------------------- | ------------ | ------------------------------ |
| [OpenStreetMap API](https://api.openstreetmap.org/api/0.6/)                 | `map.json`   | −5.005, 36.466, −4.974, 36.497 |
| OpenStreetMap west                                                          | `west.json`  | −5.026, 36.441, −4.999, 36.495 |
| OpenStreetMap south                                                         | `south.json` | −5.003, 36.460, −4.992, 36.469 |
| [Overture buildings](https://stac.overturemaps.org/) release `2026-12-16.0` | `all.csv`    | −5.025, 36.451, −4.974, 36.497 |
| [IGN PNOA Máxima Actualidad](https://www.ign.es/wms-inspire/pnoa-ma) town   | `cover.jpg`  | −5.027, 36.457, −4.970, 36.496 |
| IGN PNOA region                                                             | `wide.jpg`   | −5.070, 36.433, −4.906, 36.556 |

The [IGN elevation service](https://servicios.idee.es/wcs-inspire/mdt) supplies two GeoTIFFs in ETRS89 / UTM zone 30N (EPSG:25830). The 5 m grid `dem-all.tif` covers eastings 318000–324000 and northings 4035500–4041200. The 25 m grid `sierra.tif` covers 304000–340000 and 4030000–4060000.

## Coordinates and limits

The game approximates longitude and latitude with a fixed local scale. X increases east, Z south and Y upwards, all in metres.

```text
x = (longitude + 4.988) × 89610
z = (36.480 − latitude) × 111100
```

[world.py](../scripts/map/world.py) clips road centrelines to X −3090…1230 and Z −1480…2660. Intersecting buildings can extend beyond this rectangle. [Collision limits](../src/game/collision.ts) use X −3064…1201 and a northern edge at Z −1451. The code declares Z 2580 as the maximum but tests the southern edge against the shoreline, with more clearance for cars than walkers.

## Rebuild order

Run the commands in a POSIX shell at the repository root. Use Python 3.12 for either workflow. The Guadalmina scripts also need Node.js 22.16 or later and the project dependencies (`npm ci`).

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/map/requirements.txt
```

### Base map

Run this sequence separately when refreshing the original regional layers. It overwrites compiled assets. Fetching requires network access for DuckDB’s `httpfs` extension, large Parquet reads and raster downloads. Texture conversion requires ImageMagick with WebP support (`magick` or `convert` on PATH).

```sh
python scripts/map/source.py
python scripts/map/world.py
python scripts/map/paving.py
python scripts/map/golf.py
python scripts/map/groundcover.py
python scripts/map/landscape.py
```

The fetcher reuses inputs by filename. For a fresh survey, run it in a clean checkout. If you already have all eight inputs, you can skip `source.py`. The Overture index (`.cache/stac.parquet`) is needed only to create `.cache/all.csv`.

The original `all.csv` has five columns (`wkb,height,num_floors,subtype,class`). A fresh regional query of the [16 December release](https://stac.overturemaps.org/2026-12-16.0/collections.parquet) reproduced all 8,143 rows, comparing all five fields with duplicates counted and row order ignored. Those records include 5,529 source references to IGN España, 2,568 to OpenStreetMap and 59 to Microsoft ML Buildings. A record can have more than one source. The original base map retained 6,514 outlines.

New exports add `provenance`, the Overture `sources` records encoded as JSON. The fetcher warns when reusing a CSV without that column. It cannot verify the release of an arbitrary cached CSV.

To refresh buildings alone, move both `.cache/all.csv` and `.cache/stac.parquet` aside if present, keep the other seven inputs and rerun `python scripts/map/source.py`. Keep the new CSV with its source records.

### Guadalmina Baja

Prepare the three baseline files once from commit `2afd024`. This requires Git history, which a source ZIP lacks. The commands export the original town and frontages and evaluate the walking routes from that revision. Keep these inputs unchanged on subsequent runs.

```sh
set -e
base=.cache/cadre-baseline
mkdir -p .cache
mkdir "$base"
git show 2afd024:public/data/town.json > "$base/town.json"
git show 2afd024:src/estates/fronts.ts > "$base/fronts.ts"
git archive 2afd024 package.json src | tar -xf - -C "$base"
node --experimental-strip-types --input-type=module - > "$base/paths.json" <<'JS'
import { coastalPaths } from './.cache/cadre-baseline/src/game/paths/index.ts'
console.log(JSON.stringify(coastalPaths))
JS
```

Check for 6,514 footprints, 406 pools, 1,338 road sections and 58 coastal paths. Using the current town as input would repeat the chapel parking edit and invalidate the footprint matches.

Follow the [survey input guide](guadalmina-inputs.md) to prepare `.cache/cadastre/guadalmina.json` with `cadastre.py` and 16 PNOA tiles in `.cache/corridor/` with `ortho.py`. Keep the GML, receipts, clip and JPEGs out of the repository and game distribution. The overlay uses the shipped `altitude.bin` and the reviewed [entrance positions](../scripts/map/entrances.json). It can run without the base OpenStreetMap downloads.

```sh
python scripts/map/baja.py
python scripts/map/gardens.py
python scripts/map/wing-survey.py
python scripts/map/paving.py
node --experimental-strip-types scripts/map/kerbs.ts
python scripts/map/wall-gardens.py
python scripts/map/field_cover.py
npm run build
```

1. [baja.py](../scripts/map/baja.py) fits residential footprints and writes `src/villas/levels.json`. It calls [frontages.py](../scripts/map/frontages.py) to write `src/estates/fronts.ts`, then [pools.py](../scripts/map/pools.py) to fit decks against the new fronts and write `src/estates/basins.ts`. It adds the chapel aisle, adjusts two paths, applies the more recent aerial survey around Calle 4 and writes `public/data/town.json`. On their own, the frontage and pool scripts only preview the fit or report statistics.
2. [gardens.py](../scripts/map/gardens.py) excludes the revised buildings and pools, then writes 1,650 planting candidates to `src/trees/canopies.json`. Colour and texture suggest crown shape and size but cannot establish species.
3. [wing-survey.py](../scripts/map/wing-survey.py) uses Node.js to read the same wall corners and floor plates as the game. It samples the exposed parts of lower roofs on the orthophoto and writes `src/villas/wings.json`. It also checks for an unobstructed metre-wide path between a gate and the villa on single-residence plots. It saves suggested changes of entrance wall in `src/villas/approaches.json`.
4. [paving.py](../scripts/map/paving.py) rebuilds `surface.bin` from the updated town, crossing profiles and beach widths. [kerbs.ts](../scripts/map/kerbs.ts) fits driveway transitions to the actual pavement and writes `src/world/kerbs.json`. Refit after changing either frontages or paving.
5. [wall-gardens.py](../scripts/map/wall-gardens.py) samples aerial colour along the garden side of each wall after the surface and tree bakes. It checks both ends of each bed against buildings, drives, pools and other planting. The game reads the resulting 504 lines from `src/estates/gardens.json` and fits shrubs inside their recorded depth. Run this after changes to the surrounding paving or planting.
6. [field_cover.py](../scripts/map/field_cover.py) builds the 512 × 1024 two-channel ground mask in `src/groundcover/field-data.ts`. It uses the current runtime pools, pitches, structures and paths. Run it again after editing a garden or forecourt. The final build refreshes production placements.

#### Window and water reflections

The checked-in WebP atlases are sufficient for normal builds. [rooms.py](../scripts/map/rooms.py) contains the optional Blender and ImageMagick commands for the interior stills. The commands below capture the game's scenery off screen in Chromium with WebGL 2. Run them one at a time on a machine with a display or virtual framebuffer, after rebuilding the map. Each writes a single image under `public/art`. The pool pass renders a separate view for every active estate pool and takes the longest.

```sh
node scripts/map/reflections.mjs street
node scripts/map/reflections.mjs
node scripts/map/reflections.mjs river
node scripts/map/reflections.mjs pools
```

If a survey update moves pools or changes their order, review the [probe layout test](../tests/pool-reflections.test.ts) against the new positions and regenerate the atlas in the same revision. Run `npm run build` to ship the refreshed images.

#### Evidence limits

The survey was accessed on 27 December 2026. The cadastral cutoff of 26 December filters version starts and retains undated features. It cannot recover deleted features or past versions. All parcel windows returned data and every building and pool lot has a parcel. Review the [three count discrepancies](guadalmina-inputs.md#survey-coverage-on-27-december-2026-utc) before allowing partial parcels.

A parcel edge alone establishes neither a wall nor public access. Gate locations combine reviewed openings and estimates from visible paving. The 20 cm tiles inform these estimates, roof colours and planting. Only the two wider base photographs appear as game textures.

## Compiled layers

- **Town** — `world.py` merges OpenStreetMap elements by type and ID, filters roads, estimates widths and orients one-way sections. It simplifies Overture footprints, clears asphalt margins and infers missing floor counts from height or seeded estimates. After the Guadalmina update, `town.json` contains 1,339 sections totalling 175.62 km, 6,527 footprints, 759 paths, 389 green areas, 553 pools, 23 fountains, 159 parking areas, 136 pitches and 152 coastline points. At load time [Streets](../src/world/town.ts) applies the landmark exclusions and aerial corrections, leaving 6,509 building outlines, 558 pool outlines and 137 pitches. The renderer combines or replaces some of those outlines.
- **Relief** — `world.py` transforms sample positions to UTM, smooths heights and blends the beach into the coast. `altitude.bin` stores 641 × 621 signed centimetre samples at 8 m spacing. `sierra.bin` stores 92 rings of 900 mountain heights in metres.
- **Streets** — `paving.py` resolves overlapping surfaces in priority order, triangulates 10 m cells and adds kerb walls. The gzip stream in `surface.bin` holds 784 tiles of 160 m and 940,441 triangles.
- **Golf and river** — `golf.py` clips course and river geometry to selected ground triangles, samples their heights and writes `fairways.bin` (47 tiles of 320 m, 120,979 triangles) and [golf placements](../src/golf/survey.ts). Run `groundcover.py` after every fairway mesh change to refresh the [2 m vegetation exclusion mask](../src/groundcover/survey.ts). This step alone can run from the shipped mesh.
- **Distant views** — `landscape.py` resamples the 25 m terrain to a 297 × 277 grid at 50 m spacing in `region.bin`. It converts the town and regional photographs to `ortho.webp` and `region.webp`. Both appear on terrain and in the map view. Keep [texture coordinates](../src/world/region.ts) aligned with the WMS bounds.

## Limits of a refresh

The repository contains compiled assets and only a partial record of the original inputs. Live services change, dependency versions can vary and the scripts rely on specific OpenStreetMap IDs. A new fetch can produce different geometry or require edits. The compiled layer counts describe the distributed files.

A separate 26 December [Guadalmina orthophoto](guadalmina.md) informed river widths, practice greens and roof estimates. The game does not load that reference image.

The compilers leave the separately prepared [road tags](../src/roads/survey.ts), [tree habitats](../src/trees/survey.ts), [canopy estimates](../src/trees/canopy.ts), [roof finishes](../src/villas/survey.ts), [street furniture sites](../src/urban/sites.ts) and landmark plans unchanged. Check their alignment and drive the routes after changing geometry. [Recorded pace runs](../scripts/qa/record-pace.ts) in `pace.bin` are also separate.
