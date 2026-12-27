# Guadalmina Baja survey inputs

[baja.py](../scripts/map/baja.py) reads a local cadastral clip and sixteen orthophotos. These are compiler inputs. Keep the GML, receipts, clip and JPEGs in ignored storage. Never commit them or copy them into the distributable game. See [credits](../CREDITS.md) for attribution and [map compilation](map.md) for the separate base map and rebuild steps.

Run from the repository root with Python 3.12 and the [map dependencies](../scripts/map/requirements.txt). The importers use NumPy, Shapely, pyproj and Pillow. Neither needs a service key.

## Acquire or check the inputs

Use an empty cache for a new survey. The following commands make live requests and reuse any tiles already present.

```sh
python scripts/map/cadastre.py --fetch
python scripts/map/ortho.py --fetch
```

Both tools run offline without `--fetch`. Each accepts `--cache DIRECTORY` for a separate survey. The map compiler expects the default directories below. Keep surveys from different dates separate and review all derived placements when refreshing.

- [cadastre.py](../scripts/map/cadastre.py) stores GML and a `requests.ndjson` manifest in `.cache/cadastre/`. Each receipt records the file, query URL, UTC receipt time and byte count. New receipts also carry a SHA-256 checksum. The importer checks these on replay and refuses to overwrite `guadalmina.json`.
- [ortho.py](../scripts/map/ortho.py) checks the request URL and decodes every JPEG in `.cache/corridor/`. Each matching `.txt` has the URL on line one. New receipts add the UTC access time on line two.

To check this survey offline, including the parcel count discrepancies, run

```sh
python scripts/map/cadastre.py --check --allow-partial-parcels
python scripts/map/ortho.py
```

The first command needs the raw tiles and manifest. It rebuilds the clip in memory. Omit `--check` to write a new clip once the gaps have been reviewed. Missing requests and discrepancies between reported and delivered counts normally stop the export. The override accepts such gaps only in the parcel layer. Review every warning before using it. Explicit DGC empty-window replies are counted as successful requests with zero features.

## Survey coverage on 27 December 2026 UTC

The [Dirección General del Catastro INSPIRE](https://www.catastro.hacienda.gob.es/webinspire/) WFS requests covered a 3 × 3 grid of 720 m squares starting at easting 319620, northing 4036670 in EPSG:25830. The north-centre parcel request was split into two 360 m strips. All 37 requests returned data or an explicit empty response. Three parcel responses contained fewer features than the service reported.

| Parcel window in EPSG:25830 | Observation |
| --- | --- |
| Easting 320700–321060, northing 4038110–4038830 | Eastern strip delivered 43 of 45 reported features. |
| Easting 320340–320700, northing 4038110–4038830 | Western strip delivered 116 of 118 reported features. |
| Easting 319620–320340, northing 4038110–4038830 | Northwest square delivered 371 of 373 reported features. |

The clip contains 1,408 parcel polygons on 1,402 lots, 1,580 building polygons, 6,800 parts with positive storeys and 736 open-air pool polygons. The eastern strip contributed 13 additional parcels after deduplication. Eight smaller requests covering that strip gave the same additions. Every retained building and pool has a matching parcel by lot. These checks cannot establish whether the service omitted any vacant lots. A mapped boundary alone establishes neither a wall nor public access.

The default `--cutoff 2026-12-26` excludes features whose version started later. Undated features remain eligible. The latest recorded start in the original clip was 14 December 2026. The live service cannot reconstruct earlier versions or removals. A new request may return different geometry even with the same cutoff.

## Local coordinates and joins

The importer converts EPSG:25830 to longitude and latitude, then applies the [game projection](map.md#coordinates-and-limits). The clip spans X −2190 to −180 and Z 260 to 2350 metres. Each row has an open, flat exterior `p` in X,Z pairs, interior rings in `holes`, and a `clipped` flag for potentially artificial edges. Millimetre rounding controls topology. It represents no claim of survey accuracy.

The four arrays are `parcels`, `buildings`, `parts` and `pools`. Buildings also carry use and construction year for residential selection and frontage styling. Only parts with positive, unambiguous above-ground floor counts are retained. Pools must have construction nature `openAirPool`. Overlapping requests can renumber part suffixes, so parts and pools are deduplicated by lot and source geometry.

The importer sorts the union of retained lot keys once and replaces them with consecutive integers starting at one. Use `lot` only within one export. Multiple disconnected polygons can share a lot. No national references, property links, addresses, ownership fields or subsurface attributes are exported. The geometry is still geographically precise. Keep the clip private.

## Imagery

The [IGN PNOA Máxima Actualidad WMS](https://www.ign.es/wms-inspire/pnoa-ma) requests used `OI.OrthoimageCoverage` on 27 December 2026. Access date and flight date differ. WMS 1.3.0 with EPSG:4326 takes latitude first. The 4 × 4 grid spans X −2160 to −160 and Z 390 to 2390. Each `X_Z_500_2500.jpg` starts at its northwest corner and covers 500 × 500 local metres at 2500 × 2500 pixels. The requested spacing is 20 cm per pixel.

## Offline regression tests

The tests use synthetic features and mocked downloads. They need no survey files.

```sh
PYTHONPATH=scripts/map python tests/test_guadalmina_inputs.py
```
