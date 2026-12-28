import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Mesh, Uint16BufferAttribute, Uint32BufferAttribute } from 'three'
import { orderHotelWorks } from '../src/heritage/hotelOrder.ts'

test('hotel work bands keep whole oriented triangles, ties and the waterfront in build order', () => {
  const points = [
    [-20, 5], // waterfront prefix
    [-20, -95],
    [-20, -44],
    [-20, -42],
    [-20, -77],
    [-5, -90], // reaches the east wing
    [-20, -40], // crosses the entrance
  ]
  const vertices = points.flatMap(([x, z]) => [x - 20, 0, z - 20, x, 1, z - 20, x - 10, 1, z])
  const face = (i: number) => [3 * i, 3 * i + 2, 3 * i + 1]
  for (const Attribute of [Uint16BufferAttribute, Uint32BufferAttribute]) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    const index = new Attribute(
      points.flatMap((_, i) => face(i)),
      1,
    )
    geometry.setIndex(index)
    const mesh = new Mesh(geometry)
    orderHotelWorks(mesh, -10)
    assert.equal(geometry.index, index)
    assert.deepEqual(Array.from(index.array), [0, 5, 6, 2, 3, 4, 1].flatMap(face))
    assert.deepEqual(Array.from(geometry.attributes.position.array), vertices)
  }
})
