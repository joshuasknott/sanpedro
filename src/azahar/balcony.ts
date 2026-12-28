import { bar, frame, type Frame, type Site } from '../heritage/site.ts'
import type { Batch, V } from '../world/batch.ts'
import { emitContact } from './shade.ts'

// Local metres. The break in the west parapet spans about 6.4 m when
// scaled against the terrace in plan. The low sill and rail heights are
// inferred from the garden view, as are the depth and rake of the chairs.
export const railLeft = -29.88
const railRight = -23.46
const white = 0xf5f3f0
const iron = 0x343e44

function chair(site: Site, p: Frame) {
  const m = site.fine
  emitContact(site, p, 1.08, 1.08, 0.32)
  for (const u of [-0.326, 0.326]) {
    // The back stiles continue down to the deck. Each arm joins the
    // inclined stile to the front leg, leaving both sides open below.
    bar(m, p(u, 0, -0.175), p(u, 0.904, -0.354), 0.024, iron)
    bar(m, p(u, 0, 0.284), p(u, 0.607, 0.237), 0.023, iron)
    bar(m, p(u, 0.598, 0.248), p(u, 0.604, -0.302), 0.025, iron)
  }
  for (const [h, d] of [
    [0.9, -0.353],
    [0.34, 0.255],
  ])
    bar(m, p(-0.337, h, d), p(0.337, h, d), 0.025, iron)
  // Pale canvas with a cool shadow along the welt. Share the concealed
  // edge of the two cushions instead of closing two intersecting boxes.
  const fabric = 0xc4ced7
  const seat = (x: number, h: number, d: number) => p(x * 0.321, h, d)
  const section = [
    [0.343, 0.309],
    [0.429, 0.306],
    [0.4, -0.174],
    [0.85, -0.266],
    [0.856, -0.337],
    [0.319, -0.232],
  ]
  for (let i = 0; i < section.length; i++) {
    const [h, d] = section[i],
      [t, z] = section[(i + 1) % section.length]
    m.quad(
      seat(-1, h, d),
      seat(1, h, d),
      seat(1, t, z),
      seat(-1, t, z),
      fabric,
      1,
      1,
      0,
      0,
      i === 3 ? 1 : 0.71,
      i === 5 ? 0.55 : 1,
    )
  }
  for (const side of [-1, 1]) {
    const points = section.map(([h, d]) => seat(side, h, d))
    m.quad(points[0], points[1], points[2], points[5], 0xa1aeb9)
    m.quad(points[2], points[3], points[4], points[5], 0xa1aeb9)
  }
}

export function balcony(site: Site, y: number, glass: Batch) {
  const deck = y + 3.55
  const m = site.lime
  const curb = deck + 0.372,
    top = deck + 0.954
  const centre = (railLeft + railRight) / 2
  const width = railRight - railLeft
  // Set the shoe into the low coping. The five clear leaves share the
  // east terrace material, independent of the bedroom's single slider.
  m.box(centre, deck + 0.16, 10.83, width, 0.32, 0.24, white)
  m.box(centre, curb - 0.026, 10.83, width, 0.052, 0.284, 0xeeeae2, 1, 0, true)
  const post = (u: number, h: number): V => [u, h, 10.83]
  for (let i = 0; i < 5; i++) {
    const a = railLeft + (i * width) / 5,
      b = railLeft + ((i + 1) * width) / 5
    glass.quad(post(a + 0.005, curb), post(b - 0.005, curb), post(b - 0.005, top), post(a + 0.005, top), 0xa2ceca)
    if (i)
      site.fine.quad(
        post(a - 0.005, curb),
        post(a + 0.005, curb),
        post(a + 0.005, top),
        post(a - 0.005, top),
        0x8caaab,
      )
  }
  bar(site.main, post(railLeft, curb + 0.012), post(railRight, curb + 0.012), 0.035, 0xa4aba9)
  bar(site.main, post(railLeft, top), post(railRight, top), 0.016, 0xd2dedc)

  // Return the solid end against the bedroom at the side of the gable.
  const end = -21.27
  m.box((end + railRight) / 2, deck + 0.445, 10.83, end - railRight, 0.89, 0.24, white)
  m.box(end - 0.12, deck + 0.445, 9.785, 0.24, 0.89, 1.85, white)
  m.box((end + railRight) / 2, deck + 0.92, 10.83, end - railRight + 0.044, 0.06, 0.284, 0xeeeae2, 1, 0, true)
  m.box(end - 0.12, deck + 0.92, 9.774, 0.284, 0.06, 1.828, 0xeeeae2, 1, 0, true)

  const place = (x: number, z: number, angle: number): Frame => {
    const at = frame(x, z, angle)
    return (u, h, d) => at(u, deck + h, d)
  }
  chair(site, place(-26.58, 9.57, -0.54))
  chair(site, place(-24.48, 9.55, 0.61))
  // The small metal table sits just below the arms of the chairs.
  const p = place(-25.54, 9.84, 0)
  const h = 0.588
  emitContact(site, p, 0.89, 0.83, 0.26)
  for (const x of [-0.277, 0.277])
    for (const d of [-0.242, 0.242]) bar(site.fine, p(x, 0, d), p(x, h - 0.015, d), 0.019, iron)
  site.fine.box(-25.54, deck + h - 0.017, 9.84, 0.584, 0.028, 0.52, iron, 1, 0, true)
  site.fine.quad(p(-0.267, h, 0.233), p(0.267, h, 0.233), p(0.267, h, -0.233), p(-0.267, h, -0.233), 0x718181)
}
