# Credits and licences

San Pedro de Alcántara is an independent game. There is no affiliation with the municipalities, hotel, golf club or mapping organisations. The Riviera is a fictional coupé. The routes, driving rules, medal targets and golf challenges are game designs.

## Geographic data

- [Dirección General del Catastro, Spain](https://www.catastro.hacienda.gob.es/webinspire/), INSPIRE Cadastral Parcels and Buildings, accessed 27 December 2026. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The game clips, reprojects and simplifies parcels, above-ground building parts and pools in Guadalmina Baja, adjusts outlines for paths and infers architectural details. This adaptation is unofficial.

- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Road lines, place names, paths, shoreline, land use, structures, water and golf features were clipped, projected, edited and simplified. The data is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- [Overture Maps Foundation](https://overturemaps.org/), Buildings release `2026-12-16.0`, retrieved on 26 December 2026. The [building theme](https://docs.overturemaps.org/attribution/#buildings) is distributed under ODbL 1.0. The release draws on sources including OpenStreetMap, [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) (ODbL 1.0) and the Instituto Geográfico Nacional. Obra derivada de BTN 2024 CC BY 4.0 [ign.es](https://www.ign.es/). Footprints were simplified and trimmed. Some heights were estimated. The game stores the combined outlines without feature-level provider metadata.
- [IGN and CNIG](https://www.ign.es/) and the [Sistema Cartográfico Nacional de España](https://www.scne.es/). Obra derivada de PNOA Máxima Actualidad (consultas 26 y 27-12-2026) CC BY 4.0 scne.es. Obra derivada de MDT05 y MDT25 (consulta 26-12-2026) CC BY 4.0 ign.es. The project crops and resamples [aerial imagery](https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad), extracts vegetation and finish estimates, and smooths and resamples elevations. The access date differs from individual flight and acquisition dates. See the [IGN conditions](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The [derived geographic database](public/data/) is available in machine-readable form. The combined database of streets and footprints in `town.json`, OpenStreetMap-derived surface and course data and derived vector surveys are offered under ODbL 1.0. The separate IGN elevation grids and the aerial imagery derivatives [ortho.webp](public/art/ortho.webp) and [region.webp](public/art/region.webp) retain the attribution above. The [compiler notes](docs/map.md) describe transformations, coverage and placement files. Rendered images and the film use these layers.

Place references are documented in [Guadalmina](docs/guadalmina.md), [the strand](docs/strand.md), [postcards](docs/postcards.md), [winter lights](docs/invierno.md) and [the town](docs/san-pedro.md). Reference photographs used for visual study are not bundled.

## Surface textures and skies

The following [Poly Haven](https://polyhaven.com/license) assets are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The WebP images in [public/art](public/art/) are reduced-resolution derivatives.

| Game texture   | Original                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `asphalt.webp` | [clean_asphalt](https://polyhaven.com/a/clean_asphalt)                                                     |
| `worn.webp`    | [asphalt_02](https://polyhaven.com/a/asphalt_02)                                                           |
| `stone.webp`   | [concrete_pavement](https://polyhaven.com/a/concrete_pavement)                                             |
| `soil.webp`    | [grass_ground](https://polyhaven.com/a/grass_ground)                                                       |
| `lawn.webp`    | [leafy_grass](https://polyhaven.com/a/leafy_grass)                                                         |
| `palm.webp`    | [palm_tree_bark](https://polyhaven.com/a/palm_tree_bark)                                                   |
| `bark.webp`    | [bark_brown_02](https://polyhaven.com/a/bark_brown_02)                                                     |
| `tile.webp`    | [roof_tiles_14](https://polyhaven.com/a/roof_tiles_14)                                                     |
| `plaster.webp` | [white_plaster_02](https://polyhaven.com/a/white_plaster_02)                                               |
| `sand.webp`    | [coast_sand_01](https://polyhaven.com/a/coast_sand_01)                                                     |
| `paseo.webp`   | [terracotta_floor_tiles](https://polyhaven.com/a/terracotta_floor_tiles)                                   |
| `sky.webp`     | [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)       |
| `showers.webp` | [overcast_soil_puresky](https://polyhaven.com/a/overcast_soil_puresky) by Sergej Majboroda and Jarod Guest |
| `evening.webp` | [table_mountain_1_puresky](https://polyhaven.com/a/table_mountain_1_puresky)                               |

[Sisters.seamless](https://commons.wikimedia.org/wiki/File:Outdoor_green_healthy_vegetation_leaves_foliage_dense_hedge_seamless_texture.jpg) photographed the hedge texture used in Guadalmina Baja. It is included as `public/art/privet.webp` at 896 × 896 under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

[Foam001](https://ambientcg.com/view?id=Foam001) from ambientCG supplies the wave foam opacity sample. [CC0 1.0](https://docs.ambientcg.com/license/). The ironwork atlas, signs, instrument graphics, window layouts and other generated materials are project work.

## Artwork and sound

The car, architecture, courses, props, foliage meshes, people, signs and lighting use authored geometry and procedural materials. The room images in `public/art/rooms.webp` are fictional scenes rendered with [Blender](https://www.blender.org/) from [the room modelling script](scripts/map/rooms.py). The window and water [reflection maps](scripts/map/reflections.mjs) show the game's own scenery. Published exterior photographs were used as [visual references](docs/guadalmina.md#the-villa-garden) only.

The foliage cutout atlas in `public/art/foliage.webp` was generated with OpenAI image generation and converted to WebP.

<details>
<summary>Foliage generation prompt</summary>

An original game-ready botanical foliage texture atlas, one square transparent PNG. Four separate isolated photogrammetry-quality cutouts in an exact 2 by 2 grid. Each item is centered in its own quadrant and does not cross the quadrant border. Leave a narrow fully transparent gutter between, around and through the leaves. Top left: a single full dome of a Mediterranean evergreen carob tree canopy with dense dark jade leaves, irregular branch clusters, bottom foliage and a few glimpses of inner branches, no visible trunk. Top right: one entire wide irregular canopy of a mature Mediterranean umbrella pine with intricate layered rounded crowns of textured needles, sage and olive, no trunk. Bottom left: a natural low rounded shrub of glossy warm green oleander leaves. Bottom right: a sprawling rounded bougainvillea shrub with vivid hot pink magenta flowers and rich foliage. All four viewed in elevation from the side with neutral diffuse daylight, realistic detailed shadows inside, natural individual leaf silhouettes, same soft light direction. Each organic cluster fills about 92 percent of its quadrant. Only these four plant cutouts without text, labels, lines, borders, trunks, ground, pots, people or cast shadows. True transparent background. As sharp and high resolution as possible.

</details>

The three instrumental tracks, **Paseo**, **Levante** and **Brisa**, were made for this game with OpenAI audio generation. **Brisa** scores the launch trailer. The engine, road noise, gulls, surf and game cues are synthesised with Web Audio. The launch footage and collectible views come from the game renderer.

## Software and type

| Component                                                           | Licence                                                           |
| ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [Three.js](https://threejs.org/)                                    | [MIT](public/licenses/three.txt)                                  |
| [fflate](https://github.com/101arrowz/fflate) bundled with Three.js | [MIT](public/licenses/fflate.txt)                                 |
| [Barlow Condensed](https://github.com/jpt/barlow)                   | [SIL Open Font License 1.1](public/licenses/barlow-condensed.txt) |
| [Manrope](https://github.com/googlefonts/manrope)                   | [SIL Open Font License 1.1](public/licenses/manrope.txt)          |

Third-party terms apply to the respective materials. No general licence is granted here for the game's original source, models, sound or branding.
