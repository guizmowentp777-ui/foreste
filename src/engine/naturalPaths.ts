import { HALF_H, HALF_W, gridToWorld } from './isoMath';

export interface NaturalPathSpec {
  id: string;
  /** Exact number of isometric tiles wide (1 or 2) */
  tileWidth: 1 | 2;
  /** Strict orthogonal grid waypoints: every segment moves purely along X or purely along Y! */
  points: [number, number][];
  isMain?: boolean;
}

/**
 * Hand-crafted asymmetric village roads & footpaths that STRICTLY follow the 100×100 tile grid!
 * Every single path step is orthogonal (horizontal along gx OR vertical along gy) so buildings,
 * benches, lamps, hedges, and fences align 100% flush with every single path tile.
 */
export const NATURAL_INNER_PATHS: NaturalPathSpec[] = [
  // 1. Main asymmetric 2-tile-wide village road (West pass -> stepped curves -> East pass)
  {
    id: 'valley_main',
    tileWidth: 2,
    isMain: true,
    points: [
      [0, 64],
      [14, 64],
      [14, 56],
      [28, 56],
      [28, 48],
      [46, 48],
      [46, 51],
      [62, 51],
      [62, 38],
      [80, 38],
      [80, 28],
      [99, 28],
    ],
  },
  // 2. Main asymmetric 2-tile-wide North-South trail crossing the central square
  {
    id: 'alpine_cross',
    tileWidth: 2,
    isMain: true,
    points: [
      [26, 0],
      [26, 16],
      [35, 16],
      [35, 34],
      [46, 34],
      [46, 68],
      [58, 68],
      [58, 84],
      [56, 84],
      [56, 99],
    ],
  },
  // 3. Cozy 1-tile-wide western hillside footpath loop
  {
    id: 'west_loop',
    tileWidth: 1,
    points: [
      [14, 56],
      [14, 34],
      [20, 34],
      [20, 16],
      [26, 16],
    ],
  },
  // 4. Southern meadow 1-tile-wide lane toward SW pass
  {
    id: 'south_branch',
    tileWidth: 1,
    points: [
      [46, 68],
      [32, 68],
      [32, 82],
      [18, 82],
      [18, 99],
    ],
  },
  // 5. Eastern woodland 1-tile-wide footpath loop
  {
    id: 'east_loop',
    tileWidth: 1,
    points: [
      [62, 46],
      [78, 46],
      [78, 64],
      [70, 64],
      [70, 76],
      [58, 76],
    ],
  },
];

/**
 * Seamless outer trail extensions continuing strictly along the grid axes out through the mountain passes!
 */
export const NATURAL_OUTER_TRAILS: NaturalPathSpec[] = [
  {
    id: 'ext_west',
    tileWidth: 2,
    isMain: true,
    points: [
      [-18, 64],
      [-1, 64],
    ],
  },
  {
    id: 'ext_east',
    tileWidth: 2,
    isMain: true,
    points: [
      [100, 28],
      [117, 28],
    ],
  },
  {
    id: 'ext_north',
    tileWidth: 2,
    isMain: true,
    points: [
      [26, -16],
      [26, -1],
    ],
  },
  {
    id: 'ext_south',
    tileWidth: 2,
    isMain: true,
    points: [
      [56, 100],
      [56, 117],
    ],
  },
  {
    id: 'ext_sw',
    tileWidth: 1,
    points: [
      [18, 100],
      [18, 109],
    ],
  },
];

interface PathTileInfo {
  gx: number;
  gy: number;
  isMain: boolean;
  isPlaza: boolean;
}

function tileId(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

function tileRand(gx: number, gy: number, salt = 0): number {
  const s = Math.sin(gx * 127.1 + gy * 311.7 + salt * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Expands orthogonal grid waypoints into exact integer tile coordinates (zero diagonal half-tile cuts!).
 */
function rasterizeGridPaths(
  paths: NaturalPathSpec[],
  includeCentralPlaza: boolean,
  clampInner: boolean
): Map<string, PathTileInfo> {
  const map = new Map<string, PathTileInfo>();

  const put = (gx: number, gy: number, isMain: boolean, isPlaza = false) => {
    if (clampInner && (gx < 0 || gx > 99 || gy < 0 || gy > 99)) return;
    const key = tileId(gx, gy);
    const existing = map.get(key);
    if (existing) {
      if (isMain) existing.isMain = true;
      if (isPlaza) existing.isPlaza = true;
    } else {
      map.set(key, { gx, gy, isMain, isPlaza });
    }
  };

  for (const path of paths) {
    const pts = path.points;
    const main = Boolean(path.isMain);
    const w = path.tileWidth;

    for (let i = 0; i < pts.length - 1; i++) {
      let [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];

      // Strictly step tile-by-tile along X first, then along Y (guaranteed Manhattan grid alignment!)
      const stepX = x1 > x0 ? 1 : x1 < x0 ? -1 : 0;
      const stepY = y1 > y0 ? 1 : y1 < y0 ? -1 : 0;

      const stamp = (tx: number, ty: number) => {
        put(tx, ty, main);
        if (w === 2) {
          put(tx + 1, ty, main);
          put(tx, ty + 1, main);
          put(tx + 1, ty + 1, main);
        }
      };

      stamp(x0, y0);
      while (x0 !== x1) {
        x0 += stepX;
        stamp(x0, y0);
      }
      while (y0 !== y1) {
        y0 += stepY;
        stamp(x0, y0);
      }
    }
  }

  // Exact 4×4 tile-aligned central village flagstone square where the two main roads meet (45..48, 50..53)
  if (includeCentralPlaza) {
    for (let gx = 45; gx <= 48; gx++) {
      for (let gy = 50; gy <= 53; gy++) {
        put(gx, gy, true, true);
      }
    }
  }

  return map;
}

const INNER_PATH_MAP = rasterizeGridPaths(NATURAL_INNER_PATHS, true, true);
const OUTER_PATH_MAP = rasterizeGridPaths(NATURAL_OUTER_TRAILS, false, false);
const INNER_PATH_LIST: PathTileInfo[] = Array.from(INNER_PATH_MAP.values());

// Combined map so border tiles at edges 0 / 99 seamlessly join the outer pass trails!
const COMBINED_PATH_KEYS = new Set<string>([
  ...INNER_PATH_MAP.keys(),
  ...OUTER_PATH_MAP.keys(),
]);

/**
 * Exact grid-tile lookup checking whether tile (gx, gy) lies on (or within integer tile pad of)
 * any tile-aligned inner road, lane, or the 4×4 central square!
 */
export function isNearNaturalPath(gx: number, gy: number, pad = 0): boolean {
  const ix = Math.round(gx);
  const iy = Math.round(gy);
  const r = Math.max(0, Math.ceil(pad));
  if (r === 0) {
    return INNER_PATH_MAP.has(tileId(ix, iy));
  }
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      if (INNER_PATH_MAP.has(tileId(ix + dx, iy + dy))) return true;
    }
  }
  return false;
}

/**
 * Picks a scenic strolling tile directly on one of the grid-aligned village roads (for the 50 NPCs!).
 */
export function sampleNaturalPathPoint(seed: number): { gx: number; gy: number } {
  const s1 = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  const h1 = s1 - Math.floor(s1);
  const s2 = Math.sin(seed * 269.5 + 183.3) * 43758.5453123;
  const h2 = s2 - Math.floor(s2);
  const s3 = Math.sin(seed * 419.2 + 97.1) * 43758.5453123;
  const h3 = s3 - Math.floor(s3);

  const pick = INNER_PATH_LIST[Math.floor(h1 * INNER_PATH_LIST.length)];
  return {
    gx: Math.max(1, Math.min(98, pick.gx + (h2 - 0.5) * 0.5)),
    gy: Math.max(1, Math.min(98, pick.gy + (h3 - 0.5) * 0.5)),
  };
}

/**
 * Paints exact tile-aligned isometric cobblestone & sandy-flagstone roads with neighbor-aware
 * mossy borders ONLY on grass-facing edges so every single path follows the 100×100 tile grid cleanly!
 */
export function paintOrganicPathList(
  ctx: CanvasRenderingContext2D,
  paths: NaturalPathSpec[],
  chunkBounds?: { minX: number; maxX: number; minY: number; maxY: number }
): void {
  const isInner = paths === NATURAL_INNER_PATHS;
  const tileMap = isInner ? INNER_PATH_MAP : OUTER_PATH_MAP;
  const tiles = Array.from(tileMap.values());

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // PASS 1: Soft mossy grass shadow + warm sandstone bevel strictly on tile edges touching grass
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    const { wx, wy } = gridToWorld(t.gx, t.gy);
    if (
      chunkBounds &&
      (wx + HALF_W + 16 < chunkBounds.minX ||
        wx - HALF_W - 16 > chunkBounds.maxX ||
        wy + HALF_H + 16 < chunkBounds.minY ||
        wy - HALF_H - 16 > chunkBounds.maxY)
    ) {
      continue;
    }

    const pN = { x: wx, y: wy - HALF_H };
    const pE = { x: wx + HALF_W, y: wy };
    const pS = { x: wx, y: wy + HALF_H };
    const pW = { x: wx - HALF_W, y: wy };

    // Edges of isometric tile (gx, gy):
    // NE edge (pN -> pE) borders (gx, gy - 1)
    // SE edge (pE -> pS) borders (gx + 1, gy)
    // SW edge (pS -> pW) borders (gx, gy + 1)
    // NW edge (pW -> pN) borders (gx - 1, gy)
    const edges: [boolean, { x: number; y: number }, { x: number; y: number }][] = [
      [!COMBINED_PATH_KEYS.has(tileId(t.gx, t.gy - 1)), pN, pE],
      [!COMBINED_PATH_KEYS.has(tileId(t.gx + 1, t.gy)), pE, pS],
      [!COMBINED_PATH_KEYS.has(tileId(t.gx, t.gy + 1)), pS, pW],
      [!COMBINED_PATH_KEYS.has(tileId(t.gx - 1, t.gy)), pW, pN],
    ];

    for (let e = 0; e < 4; e++) {
      if (!edges[e][0]) continue;
      const a = edges[e][1];
      const b = edges[e][2];
      ctx.strokeStyle = 'rgba(34, 70, 14, 0.44)';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = '#AE9264';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // PASS 2: Crisp tile-exact sandy-limestone body filling each exact tile diamond seamlessly
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    const { wx, wy } = gridToWorld(t.gx, t.gy);
    if (
      chunkBounds &&
      (wx + HALF_W + 10 < chunkBounds.minX ||
        wx - HALF_W - 10 > chunkBounds.maxX ||
        wy + HALF_H + 10 < chunkBounds.minY ||
        wy - HALF_H - 10 > chunkBounds.maxY)
    ) {
      continue;
    }

    const r1 = tileRand(t.gx, t.gy, 1);
    const r2 = tileRand(t.gx, t.gy, 2);

    // Slight +0.35px overlap avoids hairline anti-alias gaps between adjacent road tiles
    const hw = HALF_W + 0.35;
    const hh = HALF_H + 0.14;
    ctx.beginPath();
    ctx.moveTo(wx, wy - hh);
    ctx.lineTo(wx + hw, wy);
    ctx.lineTo(wx, wy + hh);
    ctx.lineTo(wx - hw, wy);
    ctx.closePath();

    if (t.isPlaza) {
      ctx.fillStyle = (t.gx + t.gy) % 2 === 0 ? '#DFCCA2' : '#D3BC90';
    } else if (t.isMain) {
      ctx.fillStyle = r1 > 0.5 ? '#D8C296' : '#D1BA8E';
    } else {
      ctx.fillStyle = r1 > 0.5 ? '#CEB88C' : '#C7B084';
    }
    ctx.fill();

    // Subtle sunlit center patina + fine limestone texture grain inside tile
    ctx.fillStyle = 'rgba(250, 240, 214, 0.34)';
    ctx.beginPath();
    ctx.ellipse(wx, wy, HALF_W * 0.62, HALF_H * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fine warm sand & gravel micro-speckles giving authentic stone-path texture!
    for (let g = 0; g < 6; g++) {
      const gxOff = (tileRand(t.gx, t.gy, 40 + g * 2) - 0.5) * HALF_W * 1.15;
      const gyOff = (tileRand(t.gx, t.gy, 55 + g * 3) - 0.5) * HALF_H * 0.95;
      if (Math.abs(gxOff) / HALF_W + Math.abs(gyOff) / HALF_H > 0.86) continue;
      ctx.fillStyle = g % 2 === 0 ? 'rgba(130, 108, 76, 0.32)' : 'rgba(255, 248, 228, 0.45)';
      ctx.beginPath();
      ctx.arc(wx + gxOff, wy + gyOff, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hand-laid rounded stepping flagstones strictly inside this tile!
    const stoneCount = t.isPlaza ? 4 : 3;
    for (let k = 0; k < stoneCount; k++) {
      const hA = tileRand(t.gx, t.gy, 10 + k * 3);
      const hB = tileRand(t.gx, t.gy, 20 + k * 5);
      const ox = (hA - 0.5) * HALF_W * 0.88;
      const oy = (hB - 0.5) * HALF_H * 0.8;
      if (Math.abs(ox) / HALF_W + Math.abs(oy) / HALF_H > 0.72) continue;
      const rx = (t.isMain ? 5.6 : 4.2) + hA * 2.4;
      const ry = rx * 0.48;

      ctx.fillStyle = 'rgba(118, 96, 66, 0.36)';
      ctx.beginPath();
      ctx.ellipse(wx + ox + 0.7, wy + oy + 1.0, rx, ry, (r2 - 0.5) * 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle =
        k === 0
          ? 'rgba(248, 238, 214, 0.84)'
          : k === 1
            ? 'rgba(224, 208, 176, 0.72)'
            : 'rgba(196, 178, 146, 0.65)';
      ctx.beginPath();
      ctx.ellipse(wx + ox, wy + oy, rx, ry, (r2 - 0.5) * 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit top-left specular bevel on flagstone
      ctx.fillStyle = 'rgba(255, 252, 240, 0.42)';
      ctx.beginPath();
      ctx.ellipse(wx + ox - rx * 0.18, wy + oy - ry * 0.2, rx * 0.52, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp subtle stone edge bevel on tiles touching grass
    const edges: [boolean, { x: number; y: number }, { x: number; y: number }][] = [
      [!COMBINED_PATH_KEYS.has(tileId(t.gx, t.gy - 1)), { x: wx, y: wy - HALF_H }, { x: wx + HALF_W, y: wy }],
      [!COMBINED_PATH_KEYS.has(tileId(t.gx + 1, t.gy)), { x: wx + HALF_W, y: wy }, { x: wx, y: wy + HALF_H }],
      [!COMBINED_PATH_KEYS.has(tileId(t.gx, t.gy + 1)), { x: wx, y: wy + HALF_H }, { x: wx - HALF_W, y: wy }],
      [!COMBINED_PATH_KEYS.has(tileId(t.gx - 1, t.gy)), { x: wx - HALF_W, y: wy }, { x: wx, y: wy - HALF_H }],
    ];
    ctx.strokeStyle = 'rgba(255, 248, 226, 0.48)';
    ctx.lineWidth = 1.05;
    for (let e = 0; e < 4; e++) {
      if (!edges[e][0]) continue;
      ctx.beginPath();
      ctx.moveTo(edges[e][1].x, edges[e][1].y);
      ctx.lineTo(edges[e][2].x, edges[e][2].y);
      ctx.stroke();
    }
  }

  // PASS 3: Subtle decorative stone compass diamond inlay strictly inside the 4×4 central square!
  if (isInner) {
    const sqN = gridToWorld(45, 50);
    const sqE = gridToWorld(48, 50);
    const sqS = gridToWorld(48, 53);
    const sqW = gridToWorld(45, 53);
    const cx = (sqN.wx + sqS.wx) * 0.5;
    const cy = (sqN.wy + sqS.wy) * 0.5;
    if (
      !chunkBounds ||
      (cx + 120 >= chunkBounds.minX &&
        cx - 120 <= chunkBounds.maxX &&
        cy + 60 >= chunkBounds.minY &&
        cy - 60 <= chunkBounds.maxY)
    ) {
      ctx.strokeStyle = 'rgba(182, 152, 100, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sqN.wx, sqN.wy - HALF_H + 4);
      ctx.lineTo(sqE.wx + HALF_W - 8, sqE.wy);
      ctx.lineTo(sqS.wx, sqS.wy + HALF_H - 4);
      ctx.lineTo(sqW.wx - HALF_W + 8, sqW.wy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  ctx.restore();
}
