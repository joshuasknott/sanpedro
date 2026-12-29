import * as THREE from 'three'
import { clamp, Grid } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { treeAtlas } from './atlas.ts'
import { species } from './crowns.ts'
import type { Species } from './crowns.ts'
import { trimCrowns } from './draw.ts'
import { hedgeSprays } from './hedge.ts'
import { addFlex, geometry } from './geometry.ts'
import type { Level } from './geometry.ts'
import { plantings } from './planting.ts'
import type { Planting } from './planting.ts'
import { wellBuilder } from './wells.ts'
import { adelfasBeds, adelfasHedges } from './adelfas.ts'
import { wallPlants, type WallPlant } from './wall-plants.ts'

interface Tree extends Planting, Partial<Pick<WallPlant, 'depth' | 'lift' | 'bloom'>> {
  layer?: Layer
  slot: number
  y?: number
  grounded?: boolean
}

interface Cell {
  items: Tree[]
  wells?: THREE.Mesh | null
  far: boolean
  stamp: number
}

const matrix = new THREE.Matrix4()
const tone = new THREE.Color()

/** Pack visible instances by species, keeping each draw independent of the
 * number of streamed blocks. A level change only touches the two moved slots. */
class Layer {
  mesh: THREE.InstancedMesh
  private rows: Tree[] = []
  private first = Infinity
  private end = 0
  private pack?: ReturnType<typeof trimCrowns>

  constructor(root: THREE.Group, material: THREE.Material, kind: Species, level: Level) {
    const g = geometry(kind, level)
    this.mesh = this.allocate(g, material, [32, 128, 512][level], level !== 2)
    root.add(this.mesh)
  }

  private allocate(g: THREE.BufferGeometry, material: THREE.Material, capacity: number, shadows: boolean) {
    const mesh = new THREE.InstancedMesh(g, material, capacity)
    mesh.name = g.name
    // Let the opaque houses fill depth before shading leaf cutouts behind them.
    mesh.renderOrder = 1
    mesh.castShadow = shadows
    mesh.receiveShadow = shadows
    // The active slots change on moves and teleports. Only the two tiers
    // with fixed geometry can use per-pass bounds. Far cards turn to face the eye.
    mesh.frustumCulled = false
    if (shadows) this.pack = trimCrowns(mesh)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    mesh.visible = false
    mesh.count = 0
    return mesh
  }

  private write(tree: Tree) {
    const { slot, x, z, y, yaw, width, height, tone: t } = tree
    const c = Math.cos(yaw) * width,
      s = Math.sin(yaw) * width
    // Shrubs against a wall keep their full spread along the coping.
    // Normal scale never exceeds the radius used for frustum culling.
    const depth = tree.depth ? tree.depth / width : 1
    matrix.set(c, 0, s * depth, x, 0, height, 0, y! + (tree.lift ?? 0), -s, 0, c * depth, z, 0, 0, 0, 1)
    this.mesh.setMatrixAt(slot, matrix)
    // Preserve olive and blue-green notes, including on the lee side of a row.
    if (tree.kind === 'gum') tone.setRGB(0.74 + 0.33 * t, 1.01 + 0.16 * t, 1.62 - 0.33 * t)
    else if (low(tree.kind)) tone.setRGB(0.79 + 0.38 * t, 0.86 + 0.21 * t, 1.01 - 0.25 * t)
    else tone.setRGB(0.69 + 0.62 * t, 0.89 + 0.24 * t, 1.25 - 0.54 * t)
    if (tree.kind === 'bougainvillea') {
      if (tree.bloom === 4) tone.setRGB(1.12, 0.9, 0.35)
      if (tree.bloom === 5) tone.setRGB(0.72, 0.85, 1.38)
    }
    this.mesh.setColorAt(slot, tone)
    this.first = Math.min(this.first, slot)
    this.end = Math.max(this.end, slot + 1)
  }

  add(tree: Tree) {
    if (this.rows.length === this.mesh.instanceMatrix.count) {
      const old = this.mesh
      this.mesh = this.allocate(old.geometry, old.material as THREE.Material, this.rows.length * 2, old.castShadow)
      this.mesh.customDepthMaterial = old.customDepthMaterial
      old.parent!.add(this.mesh)
      old.removeFromParent()
      old.dispose()
      for (const item of this.rows) this.write(item)
    }
    tree.slot = this.rows.length
    tree.layer = this
    this.rows.push(tree)
    this.write(tree)
  }

  remove(tree: Tree) {
    const last = this.rows.pop()!
    if (last !== tree) {
      last.slot = tree.slot
      this.rows[last.slot] = last
      this.write(last)
    }
    tree.layer = undefined
  }

  private swap = (i: number, j: number) => {
    const a = this.rows[i],
      b = this.rows[j]
    this.rows[i] = b
    this.rows[j] = a
    a.slot = j
    b.slot = i
    this.write(a)
    this.write(b)
  }

  flush(view?: THREE.Frustum) {
    this.mesh.count = this.rows.length
    if (view) this.pack?.(view, this.swap)
    this.mesh.visible = this.rows.length > 0
    const count = Math.min(this.rows.length, this.end) - this.first
    if (count > 0) {
      for (const attr of [this.mesh.instanceMatrix, this.mesh.instanceColor!]) {
        attr.addUpdateRange(this.first * attr.itemSize, count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
    this.first = Infinity
    this.end = 0
  }
}

const CELL = 44
const HALF_DIAGONAL = CELL / Math.SQRT2
const low = (kind: Species) => kind === 'oleander' || kind === 'bougainvillea' || kind === 'hedge'

// Transmit part of the incident light through thin leaves. Keep it inside
// the existing Lambert light loop so buildings and other leaves can still
// shadow it, and it fades with the sun. Wood has zero transmission.
const leafLighting = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  `float incidence = dot(geometryNormal, directLight.direction);
   float front = saturate(incidence);
   float through = 0.32 * (1.0 - front) + 0.63 * max(-incidence, 0.0);
   float dotNL = front + abs(leafTransmission) * through;`,
)

function canopyPasses(source: THREE.MeshLambertMaterial, wind: boolean) {
  const material = wind ? source.clone() : source
  const depth = new THREE.MeshDepthMaterial({ map: source.map, alphaTest: source.alphaTest, side: source.side })
  const time = { value: 0 }
  for (const pass of [material, depth]) {
    pass.onBeforeCompile = (shader) => {
      const color = pass === material
      const varying = 'varying float leafTransmission, sprayCoverage;\n'
      if (color) {
        shader.fragmentShader =
          varying +
          shader.fragmentShader
            .replace('#include <lights_lambert_pars_fragment>', leafLighting)
            .replace(
              '#include <normal_fragment_begin>',
              '#include <normal_fragment_begin>\nif (leafTransmission < 0.0) normal *= faceDirection;',
            )
            .replace(
              '#include <alphatest_fragment>',
              'diffuseColor.a *= sprayCoverage;\n#include <alphatest_fragment>',
            )
        // A spray viewed edge-on collapses to a single dark stripe in
        // the coarse mips. Thin that stripe with the existing alpha test.
        // Do this only in the camera pass so shadows don't follow the eye.
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          `
          #include <project_vertex>
          sprayCoverage = 1.0;
          if (dot(treePlane, treePlane) > 0.5) {
            // A broadleaf normal describes the whole tuft, even from the
            // back of its card. Flag it in the sign of the transmission.
            // Hedges have zero transmission and palms have no spray plane.
            leafTransmission = -leafTransmission;
            mat3 axes = mat3(instanceMatrix);
            vec3 scale2 = vec3(dot(axes[0], axes[0]), dot(axes[1], axes[1]), dot(axes[2], axes[2]));
            vec3 plane = normalMatrix * (axes * (treePlane / scale2));
            float facing = abs(dot(normalize(plane), normalize(mvPosition.xyz)));
            sprayCoverage = smoothstep(0.04, 0.34, facing);
          }
          `,
        )
      }
      if (wind) shader.uniforms.treeTime = time
      shader.vertexShader =
        'attribute vec4 treeShape;\n' +
        (color ? 'attribute vec3 treePlane;\n' + varying : '') +
        (wind ? 'uniform float treeTime; attribute float treeFlex;\n' : '') +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float variation = fract(dot(instanceMatrix[3].xz, vec2(0.317, 0.741)));
          transformed += treeShape.xyz * (2.0 * variation - 1.0);
          ${color ? 'leafTransmission = treeShape.w;' : ''}
          ` +
            (wind
              ? `
          if (treeFlex > 0.0) {
            // A broad front travels inland. Shorter ripples lag across the crown.
            vec2 inland = vec2(-0.35, -0.936);
            vec2 base = instanceMatrix[3].xz;
            float along = dot(base, inland);
            float gust = 0.7 + 0.3 * sin(treeTime * 0.79 - along * 0.16);
            float phase = dot(position, vec3(0.43, -0.29, 0.37));
            float bend = sin(treeTime * 2.13 - along * 0.47 + phase * 0.52);
            float ripple = sin(treeTime * 3.71 + dot(base, vec2(0.12, 0.81)) + phase);
            // Invert the yaw and XZ scales so every tip moves at most
            // a few centimetres in world space, independent of size or view.
            vec2 shift = inland * (0.006 + 0.022 * bend) + vec2(0.005, -0.003) * ripple;
            vec2 axis = instanceMatrix[0].xz, depth = instanceMatrix[2].xz;
            float strength = treeFlex * gust;
            transformed.xz += vec2(dot(axis, shift), dot(depth, shift))
                * (strength / vec2(dot(axis, axis),dot(depth,depth)));
            transformed.y += 0.005 * strength * ripple / instanceMatrix[1].y;
          }
        `
              : ''),
        )
    }
    pass.customProgramCacheKey = () => (wind ? 'sanpedro-tree-breeze' : 'sanpedro-tree-static')
  }
  return { material, depth, time }
}

function distantMaterial(source: THREE.MeshLambertMaterial) {
  const material = source.clone()
  material.defines = { ...material.defines, DISTANT_CROWNS: 1 }
  material.onBeforeCompile = (shader) => {
    const varyings = 'varying vec2 overheadUv; varying float overheadAmount;\n'
    shader.vertexShader =
      varyings +
      'attribute vec2 treeAxis; attribute vec2 treeOverhead;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        vec3 pivot = vec3(treeAxis, 0.0);
        mat4 treeModel = modelMatrix * instanceMatrix;
        vec3 toEye = cameraPosition - (treeModel * vec4(pivot, 1.0)).xyz;
        vec3 facing = normalize(vec3(dot(normalize(treeModel[0].xyz), toEye),
            dot(normalize(treeModel[1].xyz), toEye), dot(normalize(treeModel[2].xyz), toEye)));
        vec3 right = normalize(vec3(facing.z, 0.0, -facing.x) + vec3(0.00001, 0.0, 0.0));
        vec3 transformed = pivot + right * (position.x - pivot.x)
            + cross(facing, right) * (position.y - pivot.y);
        overheadAmount = smoothstep(0.36, 0.82, abs(facing.y));
        overheadUv = treeOverhead;
      `,
      )
    shader.fragmentShader =
      varyings +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      if (overheadAmount > 0.0) {
        diffuseColor = mix(diffuseColor, vec4(diffuse, opacity) * texture2D(map, overheadUv), overheadAmount);
      }
    `,
      )
  }
  return material
}

export function createTrees({ streets, textures, placements }: Assets, camera?: THREE.PerspectiveCamera) {
  const root = new THREE.Group()
  root.name = 'San Pedro · jardines y arbolado'
  const { plants, solids } = import.meta.env.PROD ? placements!.trees : plantings(streets)
  const buildWells = wellBuilder(streets)
  const material = new THREE.MeshLambertMaterial({
    map: treeAtlas(textures),
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.29,
    shadowSide: THREE.DoubleSide,
  })
  const distant = distantMaterial(material)
  const still = canopyPasses(material, false)
  const layers: Layer[] = []
  const groups = {} as Record<Species, Layer[]>
  for (const kind of species) {
    const levels: Level[] = low(kind) ? [0, 1] : [0, 1, 2]
    groups[kind] = levels.map((level) => new Layer(root, level === 2 ? distant : material, kind, level))
    for (const layer of groups[kind]) if (layer.mesh.castShadow) layer.mesh.customDepthMaterial = still.depth
    layers.push(...groups[kind])
  }
  const grid = new Grid<Cell>(CELL)
  function insert(p: Planting) {
    let cell = grid.at(p.x, p.z)[0]
    if (!cell) {
      cell = { items: [], far: false, stamp: 0 }
      grid.add(p.x, p.z, cell, 0)
    }
    cell.items.push({ ...p, slot: -1 })
  }
  for (const p of plants) hedgeSprays(p, insert)
  for (const shrub of wallPlants()) insert(shrub)
  for (const shrub of adelfasHedges()) insert(shrub)
  for (const shrub of adelfasBeds()) insert(shrub)

  function move(tree: Tree, layer?: Layer) {
    if (tree.layer === layer) return
    tree.layer?.remove(tree)
    if (layer) {
      // Never prepare a distant terrain tile's triangle lookup for a
      // silhouette. Cache the rendered surface once as the player approaches.
      if (!tree.grounded && layer.mesh.castShadow && streets.index) {
        tree.y = streets.surface(tree.x, tree.z)
        tree.grounded = true
      }
      tree.y ??= streets.height(tree.x, tree.z) + 0.135
      layer.add(tree)
    }
  }

  let lastX = Infinity,
    lastZ = Infinity,
    lastRange = 0,
    lastDetail = 0,
    stamp = 0
  // Repacks piggyback on the tree streamer. When turning in place we can
  // keep the current cells and just bring the new view to the front.
  const view = new THREE.Frustum()
  const projection = new THREE.Matrix4()
  const heading = new THREE.Quaternion()
  const active = new Set<Cell>()
  function flush() {
    if (camera) {
      camera.updateWorldMatrix(true, false)
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth)
      heading.copy(camera.quaternion)
    }
    for (const layer of layers) layer.flush(camera ? view : undefined)
  }
  let wind: ReturnType<typeof canopyPasses> | undefined
  function update(x: number, z: number, time: number, range: number, _evening?: boolean, detail = 110) {
    // Keep Eco and low Auto on the original static path. Change only the
    // nine near batches on a quality transition, never individual instances.
    const moving = detail >= 103 ? (wind ??= canopyPasses(material, true)) : undefined
    if (!!moving !== lastDetail >= 103) {
      for (const kind of species) {
        const mesh = groups[kind][0].mesh
        if (moving) addFlex(mesh.geometry, kind)
        mesh.material = moving?.material ?? material
        mesh.customDepthMaterial = moving?.depth ?? still.depth
      }
    }
    if (moving) moving.time.value = time
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < 3.24 && range === lastRange && detail === lastDetail) {
      if (camera && Math.abs(heading.dot(camera.quaternion)) < 0.998) flush()
      return
    }
    lastX = x
    lastZ = z
    lastDetail = detail
    lastRange = range
    stamp++
    const near = clamp(detail * 0.29, 19, 46)
    const mid = clamp(detail * 0.87, 62, 146)
    const wellRange = (Math.min(mid, 72) + HALF_DIAGONAL) ** 2
    const shrubs = Math.min(range, mid * 1.83)
    const outer = (range + HALF_DIAGONAL) ** 2
    const farOnly = (shrubs + HALF_DIAGONAL) ** 2
    const ix = Math.floor(x / CELL),
      iz = Math.floor(z / CELL)
    const radius = Math.ceil(range / CELL) + 1
    for (let i = ix - radius; i <= ix + radius; i++) {
      const dx = (i + 0.5) * CELL - x
      for (let j = iz - radius; j <= iz + radius; j++) {
        const d2 = dx * dx + ((j + 0.5) * CELL - z) ** 2
        if (d2 > outer) continue
        const cell = grid.cells.get(i * 65536 + j)?.[0]
        if (!cell) continue
        if (!cell.stamp) active.add(cell)
        cell.stamp = stamp
        if (d2 <= wellRange && cell.wells === undefined) {
          cell.wells = buildWells(cell.items)
          if (cell.wells) root.add(cell.wells)
        }
        if (cell.wells) cell.wells.visible = d2 <= wellRange
        const far = d2 > farOnly
        if (far && cell.far) continue
        cell.far = far
        for (const tree of cell.items) {
          const tiers = groups[tree.kind]
          if (far) {
            move(tree, tiers[2])
            continue
          }
          const d = (tree.x - x) ** 2 + (tree.z - z) ** 2
          move(tree, tiers[d < near * near ? 0 : d < (tiers.length === 2 ? shrubs * shrubs : mid * mid) ? 1 : 2])
        }
      }
    }
    for (const cell of active) {
      if (cell.stamp === stamp) continue
      for (const tree of cell.items) move(tree)
      if (cell.wells) {
        cell.wells.removeFromParent()
        cell.wells.geometry.dispose()
        cell.wells = undefined
      }
      cell.far = false
      cell.stamp = 0
      active.delete(cell)
    }
    flush()
  }
  return { root, solids, update, plants }
}
