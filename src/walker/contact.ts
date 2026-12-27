import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Sphere, Vector3 } from 'three'
import { tau } from '../car/geometry.ts'

// Feathered contact below each shoe. Both ellipses share a transparent
// draw. Tilt with the sampled ground and fade as the foot comes off it.
export function contact() {
  const geometry = new BufferGeometry(),
    indices: number[] = [],
    discs: number[] = []
  const n = 16
  for (let i = 0; i < 2; i++)
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < n; j++) {
        discs.push(
          (Math.cos((tau * j) / n) * (k + 1)) / 3,
          (Math.sin((tau * j) / n) * (k + 1)) / 3,
          [1, 0.42, 0][k],
        )
        const a = i * 3 * n + k * n + j,
          b = i * 3 * n + k * n + ((j + 1) % n)
        if (k) indices.push(a - n, b, a, b - n, b, a - n)
        else if (j > 0 && j < n - 1) indices.push(i * 3 * n, b, a)
      }
  const p = new Float32BufferAttribute(new Float32Array(6 * n * 3), 3)
  const color = new Float32BufferAttribute(new Float32Array(6 * n * 4), 4)
  geometry.setAttribute('position', p)
  geometry.setAttribute('color', color)
  geometry.setIndex(indices)
  geometry.boundingSphere = new Sphere(new Vector3(), 1.35)
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.name = 'Shoe contact'
  function place(
    i: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    roll: number,
    lift: number,
  ) {
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw),
      opacity = 0.38 * Math.exp(-lift * 11)
    for (let j = i * n * 3; j < (i + 1) * n * 3; j++) {
      const dx = 0.116 * discs[j * 3],
        dz = 0.238 * discs[j * 3 + 1] - 0.061
      p.setXYZ(j, x + cs * dx + sn * dz, y + 0.006 + roll * dx - pitch * dz, z + cs * dz - sn * dx)
      color.setXYZW(j, 0.016, 0.009, 0.008, opacity * discs[j * 3 + 2])
    }
    color.needsUpdate = p.needsUpdate = true
  }
  return { mesh, place }
}
