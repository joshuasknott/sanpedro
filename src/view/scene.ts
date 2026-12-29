import * as THREE from 'three'
import { clamp } from '../math.ts'
import { releaseBeads } from '../car/beads.ts'
import { Session } from '../game/session.ts'
import type { Quality } from '../game/save.ts'
import type { Assets } from '../world/assets.ts'
import { Ground } from '../world/ground.ts'
import { Buildings } from '../world/buildings.ts'
import { Horizon } from '../world/horizon.ts'
import { createTraffic } from '../traffic/index.ts'
import { createLandmarks } from '../landmarks/index.ts'
import { createPeople } from '../people/index.ts'
import { createCoast } from '../coast/index.ts'
import { createRoadwear } from '../roadwear/index.ts'
import { createRoads } from '../roads/index.ts'
import { createUrban } from '../urban/index.ts'
import { createTrees } from '../trees/index.ts'
import { createEstates } from '../estates/index.ts'
import { createHeritage } from '../heritage/index.ts'
import { createGolf } from '../golf/index.ts'
import { createPlaces } from '../places/index.ts'
import { createRain } from '../effects/rain.ts'
import { createEffects } from '../effects/index.ts'
import { AutoQuality } from './quality.ts'
import { Rig } from './rig.ts'
import { PaintReflections } from './paint.ts'
import { Guide } from './guide.ts'
import { Headlamps } from './headlamps.ts'
import { Lens } from './lens.ts'
import { prepareRoad } from './prepare.ts'
import { createCentro } from '../centro/index.ts'
import { createFabrica } from '../fabrica/index.ts'
import { createPueblo } from '../pueblo/index.ts'
import { createParque } from '../parque/index.ts'
import { createParking } from '../parque/parking.ts'
import { createParking as createPlayaParking } from '../playa/parking.ts'
import { createGrounds } from '../playa/grounds.ts'
import { createLane } from '../playa/lane.ts'
import { createPatio } from '../patio/index.ts'
import { createArcadaPaths } from '../arcada/paths.ts'
import { createAzotea } from '../azotea/index.ts'
import { createAzoteaPaving } from '../azotea/paving.ts'
import { createEnclosures } from '../azotea/enclosures.ts'
import { createArcada } from '../arcada/index.ts'
import { createRecent } from '../recent/index.ts'
import { createAzahar } from '../azahar/index.ts'
import { createPasaje } from '../pasaje/index.ts'
import { createBajada } from '../bajada/index.ts'
import { createSanLuis } from '../sanluis/index.ts'
import { createIngenio } from '../ingenio/index.ts'
import { createGroundcover } from '../groundcover/index.ts'
import { createLie, type Sample } from '../links/lie.ts'
import { GreenView } from '../links/view.ts'
import { createShoreView } from '../skim/view.ts'
import { createInvierno } from '../invierno/index.ts'
import { createSolana } from '../strand/solana.ts'
import { createStrand } from '../strand/index.ts'
import { createBeachfront } from '../beachfront/index.ts'
import { createLitoral } from '../litoral/index.ts'
import { addWater } from '../game/water.ts'
import { createMouth } from '../mouth/index.ts'
import { createClearing } from '../mouth/clearing.ts'

export interface District {
  root: THREE.Group
  update: (
    x: number,
    z: number,
    time: number,
    range: number,
    evening: boolean,
    detail: number,
    wet?: boolean,
  ) => void
  solids: { x: number; z: number; r: number }[]
}

const levels = [
  { distance: 265, detail: 54, height: 540, shadow: 0 },
  { distance: 348, detail: 77, height: 720, shadow: 1024 },
  { distance: 468, detail: 103, height: 900, shadow: 1536 },
  { distance: 594, detail: 135, height: 1152, shadow: 2048 },
  { distance: 760, detail: 176, height: 1650, shadow: 3072 },
]

export class WorldView {
  readonly scene = new THREE.Scene()
  readonly renderer: THREE.WebGLRenderer
  readonly game: Session
  readonly photos: { town: HTMLImageElement; region: HTMLImageElement }
  readonly rig: Rig
  readonly guide: Guide
  readonly lens: Lens
  readonly paint: PaintReflections
  readonly lamps = new Headlamps()
  postProcessing = true
  showGuide = true
  readonly effects: ReturnType<typeof createEffects>
  readonly ground: Ground
  readonly buildings: Buildings
  readonly sky: Horizon
  readonly winter: District
  private readonly terrace: ReturnType<typeof createAzahar>['mirror']
  private fairways: ArrayBuffer
  private lie?: Sample
  private green?: GreenView
  private rain?: ReturnType<typeof createRain>
  private stones?: ReturnType<typeof createShoreView>
  readonly systems: District[] = []
  private readonly urban?: ReturnType<typeof createUrban>
  private readonly roadMaterials: THREE.Object3D[] = []
  private readonly roadResources = new Set<THREE.Texture | THREE.MeshDepthMaterial>()
  private prepared = false
  readonly landmarks: THREE.Group
  readonly traffic: ReturnType<typeof createTraffic>
  private previousRelocation = -1
  private option?: Quality
  private clock = 0
  private auto = new AutoQuality(
    window.matchMedia('(pointer:coarse)').matches,
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  )
  private width = 0
  private height = 0
  private density = 1
  level = -1
  get camera() {
    return this.rig.camera
  }
  get preset() {
    return levels[this.level]
  }

  constructor(canvas: HTMLCanvasElement, assets: Assets) {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    // Start the counters once per displayed frame. Include cockpit mirrors,
    // shadows and full-screen passes in the same sample.
    renderer.info.autoReset = false
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.96
    renderer.setClearColor(0xb3c6d1)
    this.fairways = assets.fairways
    this.photos = {
      town: assets.textures.ortho.image as HTMLImageElement,
      region: assets.textures.region.image as HTMLImageElement,
    }
    this.renderer = renderer
    this.lens = new Lens(renderer)
    const game = (this.game = new Session(assets.streets, assets.pace))
    this.rig = new Rig(game)
    this.guide = new Guide(game)
    this.scene.add(this.guide.root)
    this.effects = createEffects(assets.streets)
    this.scene.add(this.effects.root, this.lamps.root)
    this.sky = new Horizon(this.scene, assets)
    const trees = createTrees(assets, this.camera)
    const beachfront = createBeachfront(assets)
    const litoral = createLitoral(assets)
    const grounds = createGrounds(assets)
    const plants = [...trees.plants, ...beachfront.plants, ...litoral.plants, ...grounds.plants]
    this.paint = new PaintReflections(this.rig, game.streets, plants)
    this.ground = new Ground(assets, this.sky.air, plants, renderer.capabilities.maxTextureSize)
    this.buildings = new Buildings(assets)
    this.landmarks = createLandmarks(assets.streets.height)
    this.traffic = createTraffic(assets)
    // The first step onto sand needs a mapped, vertex-alpha Lambert shader.
    // Prime the real track mesh without loading the third-person body.
    const { walker } = this.rig
    walker.prepareTracks()
    this.roadMaterials.push(this.rig.root, this.effects.root, this.traffic.root, walker.tracks)
    this.scene.add(
      this.rig.camera,
      this.rig.root,
      walker.root,
      walker.tracks,
      this.ground.root,
      this.buildings.root,
      this.landmarks,
      this.traffic.root,
    )
    this.winter = createInvierno(assets)
    this.scene.add(this.winter.root)
    game.physics.add(this.traffic.solids)
    const azahar = createAzahar(assets, game.garden, this.buildings.wallLight)
    this.terrace = azahar.mirror
    const pedestrians = () => createPeople(assets, game)
    for (const module of [
      () => createRoads(assets, this.ground.lights, this.sky.air.rain),
      createRoadwear,
      createCoast,
      createStrand,
      createSolana,
      createUrban,
      () => trees,
      pedestrians,
      () => createEstates(assets, this.buildings.wallLight),
      () => {
        const golf = createGolf(assets, this.sky.air, () =>
          this.rig.cockpit.root.visible ? undefined : this.camera.position,
        )
        // Only the cart glass adds a program on the approach along Calle 8.
        this.roadMaterials.push(golf.carts)
        return golf
      },
      createHeritage,
      createPlaces,
      createCentro,
      createIngenio,
      createFabrica,
      createSanLuis,
      createPueblo,
      createParque,
      createParking,
      createPlayaParking,
      createLane,
      () => grounds,
      createPatio,
      () => createArcada(assets, this.buildings.arcadaMaterials),
      () => createRecent(assets, this.buildings.arcadaMaterials),
      createArcadaPaths,
      () => createAzotea(assets, this.buildings.arcadaMaterials),
      createEnclosures,
      createAzoteaPaving,
      () => azahar,
      createPasaje,
      createBajada,
      createGroundcover,
      () => beachfront,
      () => litoral,
      createMouth,
      createClearing,
    ]) {
      const system = module === createUrban ? (this.urban = createUrban(assets)) : module(assets)
      if (
        module === pedestrians ||
        module === createPueblo ||
        module === createUrban ||
        module === createBajada ||
        module === createGroundcover ||
        module === createHeritage ||
        module === createMouth ||
        module === createSolana ||
        module === createClearing
      )
        this.roadMaterials.push(system.root)
      game.physics.add(system.solids)
      this.scene.add(system.root)
      this.systems.push(system)
    }
    addWater(game.physics, assets.fairways)
    game.physics.moving = this.traffic.moving
    game.title()
    this.resize()
  }

  prepareRoad() {
    if (this.prepared) return
    prepareRoad(
      this.renderer,
      this.camera,
      this.scene,
      this.lens.worldTarget,
      this.roadMaterials,
      this.sky.sun.shadow.map,
      this.roadResources,
    )
    this.prepared = true
  }

  releaseGraphics() {
    this.prepared = false
    // Release the extra depth program references and detach upload
    // listeners even if warm-up stopped partway through. Texture.dispose()
    // preserves the source for restore.
    for (const resource of this.roadResources) resource.dispose()
    this.roadResources.clear()
    // Invalidate the throttled rear view and discard the old shadow targets
    // while their dispose listeners still belong to the lost context.
    this.rig.cockpit.mirrors.dispose()
    this.terrace.release()
    releaseBeads()
    for (const light of [this.sky.sun, ...this.lamps.root.children]) {
      if (light instanceof THREE.DirectionalLight || light instanceof THREE.SpotLight) {
        light.shadow.dispose()
        light.shadow.map = null
      }
    }
    this.paint.release()
    this.sky.releaseGraphics()
    this.lens.release()
    // Three creates fresh GL caches after restoration. Detach the old upload
    // listeners now, including on hidden tiles. Otherwise an eviction later
    // asks the new context to delete buffers and VAOs from the lost one.
    // dispose() leaves the vertex data and scene graph intact for re-upload.
    const buffers = new Set<THREE.BufferGeometry>()
    this.scene.traverse((node) => {
      if (node instanceof THREE.InstancedMesh) node.dispose()
      if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
        buffers.add(node.geometry)
      }
    })
    for (const geometry of buffers) geometry.dispose()
  }

  restoreGraphics() {
    // Three r188 replaces its GL caches on restore. The next draw uploads
    // retained image/data textures and repopulates Lens color, depth and AO.
    const r = this.renderer
    r.resetState()
    r.setRenderTarget(null)
    this.lens.detectFormats()
    r.setClearColor(0xb3c6d1)
    r.outputColorSpace = THREE.SRGBColorSpace
    r.shadowMap.needsUpdate = true
    this.auto.reset()
    this.resize()
  }

  resize(width = innerWidth, height = innerHeight, pixelRatio = devicePixelRatio) {
    if (this.width === width && this.height === height && this.density === pixelRatio) return
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.density = pixelRatio
    this.camera.aspect = this.width / this.height
    this.camera.updateProjectionMatrix()
    this.applyQuality(true)
  }
  private applyQuality(force = false) {
    const option = this.game.options.quality
    const level = option === 'Auto' ? this.auto.level : option === 'Ultra' ? 4 : option === 'High' ? 3 : 0
    if (!force && this.level === level && this.option === option) return
    // Auto resets its sample whenever it changes levels. Keep sampling
    // through minor resizes, such as a phone hiding its browser toolbar.
    if (this.option !== option) this.auto.reset()
    this.level = level
    this.option = option
    const preset = this.preset
    const scale = Math.min(
      this.density,
      2,
      this.renderer.capabilities.maxTextureSize / Math.max(this.width, this.height),
      preset.height / Math.min(this.width, this.height),
      Math.sqrt((preset.height * preset.height * 1.88) / (this.height * this.width)),
    )
    const w = Math.max(1, Math.round(this.width * scale)),
      h = Math.max(1, Math.round(this.height * scale))
    if (this.renderer.domElement.width !== w || this.renderer.domElement.height !== h) {
      this.renderer.setSize(w, h, false)
    }
    const lights = this.sky.sun.shadow
    const shadowSize = Math.min(preset.shadow || 512, this.renderer.capabilities.maxTextureSize)
    const enabled = preset.shadow > 0
    if (lights.mapSize.x !== shadowSize || this.renderer.shadowMap.enabled !== enabled) {
      if (lights.map) {
        lights.map.dispose()
        lights.map = null
      }
      lights.mapSize.setScalar(shadowSize)
      // Also change the light count used by Three's shader cache so
      // materials switch their shadow lookups when crossing the Eco level.
      this.sky.sun.castShadow = enabled
      this.renderer.shadowMap.enabled = enabled
      this.renderer.shadowMap.needsUpdate = true
    }
  }

  teeOff() {
    if (!this.lie) this.lie = createLie(this.fairways, this.game.streets)
    if (!this.green) {
      this.green = new GreenView()
      this.scene.add(this.green.root)
    }
    this.game.teeOff(this.lie)
  }

  adapt(elapsed: number) {
    if (this.option === 'Auto' && this.game.playing) this.auto.update(elapsed)
  }

  prepare(dt: number, motion: number, backward = false) {
    this.clock += dt
    this.applyQuality()
    const g = this.game,
      sky = this.sky
    const skyMode =
      g.golf && g.options.lighting === 'night'
        ? 'day'
        : !g.started && g.screen !== 'garage'
          ? 'evening'
          : g.options.lighting
    const wet = g.options.rain
    if (sky.light !== skyMode || sky.wet !== wet) {
      sky.setLight(skyMode, wet)
      this.renderer.toneMappingExposure = skyMode === 'night' ? 1.16 : skyMode === 'evening' ? 1.01 : 0.96
    }
    this.buildings.wallLight.value = sky.light === 'evening' ? 0.32 : +(sky.light === 'night')
    this.rig.update(dt, motion, backward)
    this.rig.wetFinish(wet && this.level >= 3)
    if (this.green) {
      this.green.root.visible = !!g.golf
      if (g.golf) {
        this.rig.root.visible = false
        this.green.update(g.golf, this.camera, motion)
      }
    }
    if (g.skim && !this.stones) {
      this.stones = createShoreView(g.streets)
      this.scene.add(this.stones.root)
    }
    if (this.stones) {
      this.stones.root.visible = !!g.skim
      if (g.skim) {
        // Players can park on the sand, directly behind the throwing shoulder.
        this.rig.root.visible = false
        this.stones.update(g.skim, this.camera, g.time, sky.light === 'night')
      }
    }
    // Freeze the shower, the moving blades and the contact rings together
    // in photo mode. Menus before the first drive have their own clock.
    const cockpit = this.rig.cockpit.root.visible
    const time = g.started ? g.sceneTime : this.clock
    const car = g.replay?.car ?? g.car
    if (cockpit) this.rig.cockpit.weather(wet, time, car.speed, skyMode === 'night', this.level)
    if (wet && !this.rain) {
      this.rain = createRain(g.streets)
      this.scene.add(this.rain.root)
    }
    if (this.rain) {
      this.rain.root.visible = wet
      if (wet) {
        const parked = !g.started || g.golf || g.skim || g.screen === 'garage'
        const w = g.walker
        const vx = parked ? 0 : g.walking ? -Math.sin(w.yaw) * w.speed : car.vx
        const vz = parked ? 0 : g.walking ? -Math.cos(w.yaw) * w.speed : car.vz
        this.rain.update(this.camera, time, vx, vz, skyMode === 'night', this.level, cockpit)
      }
    }
    this.lamps.update(this.rig.root, sky.light, g.walking, this.level)
    const lit = sky.light !== 'day' || wet
    const rival = this.rig.opponentBody
    this.ground.lights.driver.set(
      this.rig.root,
      g.walking || !g.started || g.screen === 'garage' ? undefined : car,
      lit,
    )
    this.ground.lights.rival.set(rival?.visible ? rival : undefined, g.replay?.rival ?? g.trial?.duel?.rival, lit)
    this.guide.update(this.showGuide && !backward && !g.skim && !g.replay)
    this.effects.update(car, motion, sky.light !== 'day', g.relocation, g.walking, wet, sky.light === 'night')
  }

  draw(motion: number, view = this.game.focus, range = this.preset.distance, detail = this.preset.detail) {
    const { x, z } = this.game.screen === 'garage' ? this.rig.root.position : view
    const g = this.game,
      evening = this.sky.light !== 'day'
    const now = g.started ? g.sceneTime : this.clock
    this.ground.update(x, z, range)
    this.buildings.update(x, z, range, detail)
    this.landmarks.visible = x > -range - 235 && x < range + 77 && z > -range - 875 && z < range - 96
    this.winter.update(x, z, now, range, this.sky.light === 'night', detail)
    for (const a of this.systems) a.update(x, z, now, range, evening, detail, this.sky.wet)
    const parked = g.walking && !g.golf && !g.skim ? g.car : undefined
    const relocated = g.relocation !== this.previousRelocation
    if (relocated) {
      this.previousRelocation = g.relocation
      this.traffic.reset(x, z, parked)
      this.auto.reset()
    }
    const clearance = g.walking && g.deck !== undefined ? g.deck - g.streets.surface(x, z) : 0
    const dt = clamp(motion, 0, 0.25)
    // A parked, off-axis panorama, a live mirror or a stereo pair needs
    // all streamed instances for the additional eyes in the same frame.
    const singleView =
      motion > 0 && !this.rig.cockpit.root.visible && !this.lamps.root.visible && !this.renderer.xr?.isPresenting
        ? this.camera
        : undefined
    this.traffic.update(
      x,
      z,
      dt,
      range,
      evening || this.sky.wet,
      detail,
      now,
      !!g.trial,
      clearance,
      parked,
      singleView,
    )
    const pond = this.terrace.prepare(this.renderer, this.camera, this.level)
    // Three filters environment probes into a half-float render target.
    this.sky.update(
      this.camera,
      now,
      range,
      this.lens.supported || this.renderer.extensions.has('EXT_color_buffer_half_float'),
      this.rig.cockpit.root.visible || !!pond,
    )
    this.urban?.select(singleView, this.sky.sun)
    const car = this.rig.root.position
    this.paint.update(
      car.x,
      car.z,
      this.level >= 2 && !!this.scene.environment && !g.golf,
      this.buildings.wallLight.value,
      this.sky.air.tideSun.value,
      this.sky.wet,
    )
    this.renderer.info.reset()
    this.rig.cockpit.mirrors.render(
      this.renderer,
      this.scene,
      this.rig.root,
      this.guide.root,
      this.level,
      this.clock,
      relocated,
    )
    if (pond) this.terrace.render(this.renderer, this.camera, this.sky.sun, this.sky.hemi, this.level, pond)
    const subject = g.replay?.car ?? g.car
    this.lens.render(
      this.scene,
      this.camera,
      this.sky.sun,
      this.postProcessing ? this.level : 0,
      evening,
      subject.boosting,
      motion,
      relocated,
      this.sky.wet,
      subject,
      g.options.motionBlur && (g.active || g.replay) && !g.walking ? this.rig.car.root : undefined,
      this.rig.opponentBody,
      this.rig.wheelTravel,
    )
  }
}
