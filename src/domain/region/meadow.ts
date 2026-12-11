/** The field south of the city. It knows nothing about the city, so both the city plan and the region can build on it. */
export const FIELD_EDGE_Z = -63;
export const MEADOW_BOUNDS = { minX: -85, maxX: 200, minZ: -290, maxZ: FIELD_EDGE_Z } as const;
export const MEADOW_SITES = {
  signal: { x: 0, z: -118 }, ridge: { x: 105, z: -85 }, cove: { x: -65, z: -180 }, watch: { x: 50, z: -250 },
} as const;

/** Where the roads leave the meadow: west over the ridge's shoulder, south between the hills. */
export const MEADOW_PASSES = { west: { x: MEADOW_BOUNDS.maxX, z: -190 }, south: { x: -10, z: MEADOW_BOUNDS.minZ } } as const;

const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const hill = (x: number, z: number, cx: number, cz: number, width: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (width * width));
function relief(x: number, z: number): number {
  const east = -x;
  const inland = 14 * hill(x, z, 110, -95, 47) + 10 * hill(x, z, 55, -257, 49);
  const roll = .6 * Math.sin(east * .045 + z * .022) * Math.sin(z * .05);
  const shore = 2 * smooth((east - 38) / 40) + 5 * smooth((east - 76) / 9);
  // Two passes cut the rim, where the roads leave for the desert (west) and the fairy forest (south).
  const westPass = Math.exp(-(((z - MEADOW_PASSES.west.z) / 20) ** 2)), southPass = Math.exp(-(((x - MEADOW_PASSES.south.x) / 20) ** 2));
  // The south rim fades out toward the shore, so the beach runs on south into the forest's coast.
  const rim = 12 * smooth((x - 116) / 14) * (1 - westPass) + 13 * smooth((-z - 274) / 16) * (1 - southPass) * (1 - smooth((east - 20) / 30));
  // At the city edge the ground is level, and its coast falls away exactly as the city's does.
  const inside = smooth((FIELD_EDGE_Z - z) / 24);
  return (inland + roll - shore + rim) * inside - 8 * smooth((east - 66) / 16) * (1 - inside);
}
/** Ground height, level at the city edge and flattened around each site. */
export function meadowHeight(x: number, z: number): number {
  let y = relief(x, z);
  for (const site of Object.values(MEADOW_SITES)) {
    const distance = Math.hypot(x - site.x, z - site.z);
    if (distance < 9) y += (relief(site.x, site.z) - y) * (1 - smooth((distance - 3) / 6));
  }
  return y;
}
