"""Build src/groundcover/survey.ts from the exact fairways.bin shipped with the game.

From the repository root with scripts/map/requirements.txt installed:
    python3 scripts/map/groundcover.py
    python3 scripts/map/groundcover.py --input public/data/fairways.bin --output .cache/ground-rerun/survey.ts

Run after golf.py whenever the mesh changes. That compiler uses world.py and
paving.py outputs, OpenStreetMap map.json and west.json (26 Dec 2026, ODbL 1.0)
and estimates from IGN PNOA Máxima Actualidad (CC BY 4.0 scne.es). See golf.py
for source bounds and attribution. This step reads only the compiled mesh.

The 320 m tile and 2 m cell are fixed by golf.py and groundcover/sites.ts.
Each tile occupies 25,600 bits. The corner test in golfExclusion assumes
clumps narrower than one cell. The mask conservatively reserves entire
triangle bounding boxes, including some ground outside the actual mesh.
"""
import argparse
from base64 import b64encode
from pathlib import Path
import struct
import zlib

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FRAME = struct.Struct("<hhHI")  # x, z (metres), vertex count, compressed byte count
TILE = 320
CELL_CM = 200
SIDE = TILE * 100 // CELL_CM

HEADER = """// Derived from public/data/fairways.bin (scripts/map/golf.py).
// Geometry © OpenStreetMap contributors, ODbL 1.0. PNOA Máxima Actualidad,
// CC BY 4.0 scne.es. Source details and attribution in the golf compiler.
// For each 320 m frame in file order mark the inclusive bounding rectangle
// of every indexed triangle on a 160 × 160 grid (floor local cm / 200,
// clamp to 159). Pack rows MSB first, concatenate, zlib level 9, base64.
// Includes rough, tees, bunkers, ponds and both banks of the river.
// Check each frame's trailing zlib checksum before trusting its tile order.
export const checksums = [
"""


def words(data):
    """Undo the low/high byte planes in golf.py's encode()."""
    low, high = data.reshape(2, -1).astype(np.uint16)
    return low | (high << 8)


def tile_mask(payload, count):
    # Three delta-coded uint16 planes (x, z, height), then three byte
    # attributes per vertex. Only the first two coordinates affect coverage.
    data = np.frombuffer(payload, dtype=np.uint8)
    index_bytes = len(data) - 9 * count
    if not count or index_bytes <= 0 or index_bytes % 6:
        raise ValueError("Invalid fairway vertex or triangle count")
    deltas = words(data[:6 * count]).reshape(3, count)
    positions = np.cumsum(deltas[:2], axis=1, dtype=np.uint16)

    # Zero introduces the next vertex. Other values count back from it.
    gaps = words(data[9 * count:])
    new = gaps == 0
    seen = np.cumsum(new, dtype=np.int64)
    indices = seen - new - gaps
    if seen[-1] != count or np.any(indices < 0):
        raise ValueError("Invalid fairway vertex references")

    # Clamp the far edge (32,000 cm) into the final cell of this tile.
    cells = np.minimum(positions // CELL_CM, SIDE - 1)
    triangles = cells[:, indices.reshape(-1, 3)]
    starts = triangles.min(axis=2).T.tolist()
    ends = triangles.max(axis=2).T.tolist()
    mask = np.zeros((SIDE, SIDE), dtype=bool)
    for (x0, z0), (x1, z1) in zip(starts, ends):
        mask[z0:z1 + 1, x0:x1 + 1] = True
    return np.packbits(mask, bitorder="big").tobytes()


def survey(source):
    checksums = []
    masks = bytearray()
    tiles = set()
    offset = 0
    while offset < len(source):
        if len(source) - offset < FRAME.size:
            raise ValueError(f"Truncated fairway header at byte {offset}")
        x, z, count, length = FRAME.unpack_from(source, offset)
        offset += FRAME.size
        if x % TILE or z % TILE or (x, z) in tiles:
            raise ValueError(f"Misaligned or duplicate fairway tile at {(x, z)}")
        tiles.add((x, z))
        frame = source[offset:offset + length]
        offset += length
        stream = zlib.decompressobj()
        payload = stream.decompress(frame)
        if len(frame) != length or not stream.eof or stream.unused_data:
            raise ValueError(f"Invalid fairway frame length at {(x, z)}")
        masks.extend(tile_mask(payload, count))
        # sites.ts reads the big-endian Adler-32 trailer in the same order.
        checksums.append(int.from_bytes(frame[-4:], "big"))
    if not checksums:
        raise ValueError("Empty fairway survey")

    packed = b64encode(zlib.compress(masks, 9)).decode("ascii")
    rows = ["  " + ", ".join(map(str, checksums[i:i + 8])) + ",\n" for i in range(0, len(checksums), 8)]
    chunks = [f"  '{packed[i:i + 112]}'" for i in range(0, len(packed), 112)]
    return HEADER + "".join(rows) + "]\nexport const packed =\n" + " +\n".join(chunks) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", type=Path, default=ROOT / "public/data/fairways.bin", help="Compiled golf mesh")
    parser.add_argument("--output", type=Path, default=ROOT / "src/groundcover/survey.ts", help="Generated TypeScript")
    args = parser.parse_args()
    if args.input.resolve() == args.output.resolve():
        parser.error("Input and output must be different files")
    result = survey(args.input.read_bytes())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(result.encode("utf-8"))
