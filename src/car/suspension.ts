import { contactHeight, settLift, tyreSettLift } from '../azahar/floor.ts'
import { clamp, damp, type Pose } from '../math.ts'
import { kerbDrop } from '../world/kerbs.ts'
import type { Streets } from '../world/town.ts'
import { axles } from './body.ts'

// Keep the original four point samples for the camera, ghosts and rivals.
const front = 1.3,
  rear = -1.31,
  side = 0.76
const pitchSpan = 2 * (front - rear),
  rollSpan = 4 * side
export function contact(streets: Streets, p: Pose) {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw)
  const at = (ahead: number, right: number) =>
    contactHeight(streets, p.x - s * ahead + c * right, p.z - c * ahead - s * right)
  const fl = at(front, -side),
    fr = at(front, side),
    bl = at(rear, -side),
    br = at(rear, side)
  return {
    fl,
    fr,
    bl,
    br,
    height: (fl + fr + bl + br) * 0.25,
    pitch: Math.atan((fl + fr - bl - br) / pitchSpan),
    roll: Math.atan((fr + br - fl - bl) / rollSpan),
  }
}

// Render-only suspension. Hold the wheel centres clear of both the ground
// and the wheel wells, allowing more downward extension than compression.
const compression = 0.02
export class Suspension {
  pitch = 0
  roll = 0
  lift = 0
  readonly travel = [0, 0, 0, 0]

  update(
    streets: Streets,
    p: Pose & { steer: number },
    road: ReturnType<typeof contact>,
    pitch: number,
    lean: number,
    dt: number,
    reset: boolean,
  ) {
    const s = Math.sin(p.yaw),
      c = Math.cos(p.yaw)
    const h = this.travel
    h[0] = road.fl
    h[1] = road.fr
    h[2] = road.bl
    h[3] = road.br
    for (let i = 0; i < 4; i++) {
      const axle = axles[i >> 1],
        sign = i % 2 ? 1 : -1
      const right = sign * axle.halfTrack,
        steer = i < 2 ? p.steer : 0
      const x = p.x + s * axle.z + c * right,
        z = p.z + c * axle.z - s * right
      const yaw = p.yaw + steer,
        halfTread = axle.width * 0.34
      const raise = tyreSettLift(x, z, yaw, axle.radius, halfTread)
      if (raise !== undefined) {
        const along = i < 2 ? front : rear
        h[i] += raise - settLift(p.x - s * along + c * side * sign, p.z - c * along - s * side * sign)
      }
      // On uneven paving take the higher support under the two shoulders.
      const drop = kerbDrop(x, z)
      if (drop > 0 || raise !== undefined || settLift(x, z) > 0) {
        const sin = Math.sin(yaw),
          cos = Math.cos(yaw)
        const dx = cos * halfTread,
          dz = -sin * halfTread
        const dy = halfTread * ((road.pitch + pitch) * Math.sin(steer) + (road.roll + lean) * Math.cos(steer))
        // Near the kerb lip, check two tread segments either side of
        // bottom dead centre. Deduct their rise on the rolling circle.
        const step = (2 * Math.PI * axle.radius) / 48
        const slope = (road.pitch + pitch) * Math.cos(steer) - (road.roll + lean) * Math.sin(steer)
        const limit = drop > 0.08 ? 2 : 0
        for (let j = -limit; j <= limit; j++) {
          const ahead = j * step
          const u = x - ahead * sin,
            v = z - ahead * cos
          const arc = ahead * (slope + ahead / (2 * axle.radius))
          h[i] = Math.max(
            h[i],
            contactHeight(streets, u + dx, v + dz) - dy - arc,
            contactHeight(streets, u - dx, v - dz) + dy - arc,
          )
        }
      } else {
        // On ordinary roads estimate the higher shoulder from axle
        // crossfall and body lean without any extra terrain queries.
        const camber = (i < 2 ? road.fr - road.fl : road.br - road.bl) / (2 * side)
        h[i] += halfTread * Math.abs(camber - road.roll - lean)
      }
    }
    this.pitch = Math.atan((h[0] + h[1] - h[2] - h[3]) / pitchSpan)
    const roll = Math.atan((h[1] + h[3] - h[0] - h[2]) / rollSpan)
    this.roll = reset ? roll : clamp(damp(this.roll, roll, 22, dt), roll - 0.015, roll + 0.015)
    // Convert the sampled heights into offsets in the leaning body's frame.
    // Let the body take up excess compression before clamping wheel travel.
    let lift = (h[0] + h[1] + h[2] + h[3]) * 0.25 - road.height
    for (let i = 0; i < 4; i++) {
      const axle = axles[i >> 1],
        right = i % 2 ? axle.halfTrack : -axle.halfTrack
      h[i] -= road.height - axle.z * (this.pitch + pitch) + right * (this.roll + lean)
      lift = Math.max(lift, h[i] - compression)
    }
    lift = clamp(lift, -0.024, 0.024)
    // Cancel the 12 mm camera clearance of the rig on the visible model only.
    // Seat the loaded tread 2 mm into the road without consuming travel.
    this.lift = lift - 0.012 - 0.002
    for (let i = 0; i < 4; i++) h[i] = clamp(h[i] - lift, -0.047, compression)
  }
}
