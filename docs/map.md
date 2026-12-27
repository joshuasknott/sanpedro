# Compiling the map

The game and its normal build use the compiled map in `public/data`, `public/art` and local TypeScript modules. Only map changes require the Python tools. See `CREDITS.md` for attribution and licences.

## Production placements, relief and paving

Development calculates the trees, street furniture and pedestrian paths from the current map. After Vite, `npm run build` runs [the placement compiler](../scripts/map/placements.ts) on the same data and writes `dist/data/placements.bin`. This gzip stream contains ordered planting records, road markings, posts, street furniture, collision data and paths for walkers and cyclists. Travellers are spawned at runtime. It avoids rebuilding the layout on every page load. The generated file belongs with the derived geographic data. Distribute it alongside the rest of the build.

The [round-trip test](../tests/placements.test.ts) compares the live and compressed layouts on this map, including the road triangles after clipping. Use `npm run build` again after a change to a survey or generator. The in-game time-trial opponent recordings are a separate asset. Regenerate those with `node --experimental-strip-types scripts/qa/record-pace.ts` after changing route gates or vehicle physics.

The same build writes `dist/data/relief-1.bin`. Production loads this single gzip stream for terrain. Development reads `altitude.bin`, `region.bin` and `sierra.bin` directly. Both paths keep every town and regional height and select the same 46 rings of 450 samples used by the mountain mesh. The pack stores two rounds of 16-bit differences in that order. The [decoder](../src/world/relief.ts) reverses both rounds before interpreting town heights as signed centimetres. The [relief test](../tests/relief.test.ts) checks the samples and mountain vertices against the original grids.

The build also packs the paved mesh into `dist/data/surface-1.bin`. Its gzip stream starts with the SRF1 identifier, tile count and four 16-bit header values per tile. The [encoder](../scripts/map/surface-codec.ts) groups vertex kinds, grid-cell differences and exact local offsets into separate streams, then predicts triangle indices and writes literal exceptions. The [decoder](../src/world/surface-codec.ts) rebuilds the original signed values before any collision or visual sampling. The [surface test](../tests/surface-codec.test.ts) checks every value against `surface.bin`. Only the hosted copies of the four replaced input grids are removed after both outputs have been written. The originals stay in `public/data/` for development.

## Source coverage

The OpenStreetMap and IGN requests date from 26 December 2026. Image capture and survey dates vary. [source.py](../scripts/map/source.py) defines the requests and caches the inputs in `.cache/`. Bounds below use west, south, east, north in degrees. The PNOA WMS requests use latitude first.

| Source | Cached input | Bounds |
| --- | --- | --- |
| [OpenStreetMap API](https://api.openstreetmap.org/api/0.6/) | `map.json` | −5.005, 36.466, −4.974, 36.497 |
| OpenStreetMap west | `west.json` | −5.026, 36.441, −4.999, 36.495 |
| OpenStreetMap south | `south.json` | −5.003, 36.460, −4.992, 36.469 |
| [Overture buildings](https://stac.overturemaps.org/) release `2026-12-16.0` | `all.csv` | −5.025, 36.451, −4.974, 36.497 |
| [IGN PNOA Máxima Actualidad](https://www.ign.es/wms-inspire/pnoa-ma) town | `cover.jpg` | −5.027, 36.457, −4.970, 36.496 |
| IGN PNOA region | `wide.jpg` | −5.070, 36.433, −4.906, 36.556 |

The [IGN elevation service](https://servicios.idee.es/wcs-inspire/mdt) supplies two GeoTIFFs in ETRS89 / UTM zone 30N (EPSG:25830). The 5 m grid `dem-all.tif` covers eastings 318000–324000 and northings 4035500–4041200. The 25 m grid `sierra.tif` covers 304000–340000 and 4030000–4060000.

## Coordinates and limits

The game approximates longitude and latitude with a fixed local scale. X increases east, Z south and Y upwards, all in metres.

```text
x = (longitude + 4.988) × 89610
z = (36.480 − latitude) × 111100
```

[world.py](../scripts/map/world.py) clips road centrelines to X −3090…1230 and Z −1480…2660. Intersecting buildings can extend beyond this rectangle. [Collision limits](../src/game/collision.ts) use X −3064…1201 and a northern edge at Z −1451. The code declares Z 2580 as the maximum but tests the southern edge against the shoreline, with more clearance for cars than walkers.

## Rebuild order

The following commands use a POSIX shell at the repository root. Use Python 3.12, an isolated environment and ImageMagick with WebP support (`magick` or `convert` on PATH). Fetching requires network access, including DuckDB’s `httpfs` extension. Allow for large remote Parquet reads, raster downloads and local mesh processing.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/map/requirements.txt
python scripts/map/source.py
python scripts/map/world.py
python scripts/map/paving.py
python scripts/map/golf.py
python scripts/map/groundcover.py
python scripts/map/landscape.py
```

The fetcher reuses inputs by filename. For a fresh survey, run it in a clean checkout. If you already have all eight inputs, you can skip `source.py`. The Overture index (`.cache/stac.parquet`) is needed only to create `.cache/all.csv`.

The original `all.csv` has five columns (`wkb,height,num_floors,subtype,class`). A fresh regional query of the [16 December release](https://stac.overturemaps.org/2026-12-16.0/collections.parquet) reproduced all 8,143 rows, comparing all five fields with duplicates counted and row order ignored. Those records include 5,529 source references to IGN España, 2,568 to OpenStreetMap and 59 to Microsoft ML Buildings. A record can have more than one source. The compiler retains 6,514 building outlines.

New exports add `provenance`, the Overture `sources` records encoded as JSON. The fetcher warns when reusing a CSV without that column. It cannot verify the release of an arbitrary cached CSV.

To refresh buildings alone, move both `.cache/all.csv` and `.cache/stac.parquet` aside if present, keep the other seven inputs and rerun `python scripts/map/source.py`. Keep the new CSV with its source records.

The remaining commands overwrite compiled assets. Even `paving.py` and `landscape.py` load the three OpenStreetMap extracts through `world.py`.

## Compiled layers

- **Town** — `world.py` merges OpenStreetMap elements by type and ID, filters roads, estimates widths and orients one-way sections. It simplifies Overture footprints, clears asphalt margins and infers missing floor counts from height or seeded estimates. The shipped `town.json` contains 1,338 sections totalling 175.57 km, 6,514 footprints, 759 paths, 389 green areas, 406 pools, 23 fountains, 159 parking areas, 137 pitches and 152 coastline points. Landmark models replace some footprints at load time.
- **Relief** — `world.py` transforms sample positions to UTM, smooths heights and blends the beach into the coast. `altitude.bin` stores 641 × 621 signed centimetre samples at 8 m spacing. `sierra.bin` stores 92 rings of 900 mountain heights in metres.
- **Streets** — `paving.py` resolves overlapping surfaces in priority order, triangulates 10 m cells and adds kerb walls. The gzip stream in `surface.bin` holds 784 tiles of 160 m and 939,814 triangles.
- **Golf and river** — `golf.py` clips course and river geometry to selected ground triangles, samples their heights and writes `fairways.bin` (47 tiles of 320 m, 120,979 triangles) and [golf placements](../src/golf/survey.ts). Run `groundcover.py` after every mesh change to refresh the [2 m vegetation exclusion mask](../src/groundcover/survey.ts). This step alone can run from the shipped mesh.
- **Distant views** — `landscape.py` resamples the 25 m terrain to a 297 × 277 grid at 50 m spacing in `region.bin`. It converts the town and regional photographs to `ortho.webp` and `region.webp`. Both appear on terrain and in the map view. Keep [texture coordinates](../src/world/region.ts) aligned with the WMS bounds.

## Limits of a refresh

The repository contains compiled assets and only a partial record of the original inputs. Live services change, dependency versions can vary and the scripts rely on specific OpenStreetMap IDs. A new fetch can produce different geometry or require edits. The counts above describe the distributed files.

A separate [Guadalmina orthophoto](guadalmina.md) informed river widths, practice greens and roof estimates. The game does not load that reference image.

The map commands leave the separately prepared [road tags](../src/roads/survey.ts), [tree habitats](../src/trees/survey.ts), [canopy estimates](../src/trees/canopy.ts), [roof finishes](../src/villas/survey.ts), [street furniture sites](../src/urban/sites.ts) and landmark plans unchanged. Check their alignment and drive the routes after changing geometry. [Recorded pace runs](../scripts/qa/record-pace.ts) in `pace.bin` are also separate.
