import { GRID_SIZE, type SpeciesId } from '../types/forest';
import {
  HALF_H,
  HALF_W,
  ISLAND_CENTER_Y,
  ISLAND_DEPTH,
  ISLAND_EAST,
  ISLAND_NORTH,
  ISLAND_SOUTH,
  ISLAND_WEST,
  gridToWorld,
  worldToGridFloat,
} from './isoMath';
import { NATURAL_OUTER_TRAILS, paintOrganicPathList } from './naturalPaths';
import { getTreeSprite } from './spriteCache';

/**
 * Straight isometric outer valley plateau aligned 100% parallel to the 100×100 constructible platform!
 * Extends 24 tiles outward on every side (grid [-24..123] × [-24..123]) so the ENTIRE world reads
 * immediately as a crisp, level, straight, symmetrical 2:1 architectural diorama!
 */
export const OUTER_MARGIN_TILES = 24;
export const VALLEY_RX = (GRID_SIZE * 0.5 + OUTER_MARGIN_TILES) * TILE_WIDTH_REF();
export const VALLEY_RY = (GRID_SIZE * 0.5 + OUTER_MARGIN_TILES) * TILE_HEIGHT_REF();
export const VALLEY_CY = ISLAND_CENTER_Y;

function TILE_WIDTH_REF(): number {
  return HALF_W * 2;
}
function TILE_HEIGHT_REF(): number {
  return HALF_H * 2;
}

// Exact straight diamond corners of the outer valley plateau (100% parallel to the 100×100 map!)
function gridCorner(gx: number, gy: number): { x: number; y: number } {
  const { wx, wy } = gridToWorld(gx, gy);
  return { x: wx, y: wy };
}
const OUTER_N = gridCorner(-OUTER_MARGIN_TILES, -OUTER_MARGIN_TILES);
const OUTER_E = gridCorner(GRID_SIZE + OUTER_MARGIN_TILES, -OUTER_MARGIN_TILES);
const OUTER_S = gridCorner(GRID_SIZE + OUTER_MARGIN_TILES, GRID_SIZE + OUTER_MARGIN_TILES);
const OUTER_W = gridCorner(-OUTER_MARGIN_TILES, GRID_SIZE + OUTER_MARGIN_TILES);

export interface ScenicLake {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  lobes: [number, number, number, number][];
  hasLotuses?: boolean;
  hasSwans?: boolean;
}

export interface OuterDecorItem {
  wx: number;
  wy: number;
  kind: 'tree' | 'mountain' | 'hill' | 'rock_cluster' | 'reed_clump' | 'flower_bush';
  speciesId?: SpeciesId;
  scale: number;
  flip: boolean;
  color?: string;
  hasWaterfall?: boolean;
  snowLevel?: number;
  variant?: number;
}

function seededRand(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Exact screen-Y coordinate of the southern V-border of the 100×100 map at horizontal world coordinate `wx`.
 * Any foreground scenery item placed below the southern border MUST keep its highest visual pixel strictly
 * BELOW `southMapEdgeY(wx) + margin` so 100.0% of the 100×100 map stays completely visible & unobstructed!
 */
export function southMapEdgeY(wx: number): number {
  return ISLAND_SOUTH.y - Math.abs(wx) * (HALF_H / HALF_W);
}

/**
 * Checks whether a point (wx, wy) sits inside the straight isometric outer valley diamond.
 */
export function isInsideOuterValleyDiamond(wx: number, wy: number, marginTiles = 0): boolean {
  const { gx, gy } = worldToGridFloat(wx, wy);
  const lo = -OUTER_MARGIN_TILES + marginTiles;
  const hi = GRID_SIZE - 1 + OUTER_MARGIN_TILES - marginTiles;
  return gx >= lo && gx <= hi && gy >= lo && gy <= hi;
}

/**
 * Normalized outward distance `t ∈ [0..1]` from the 100×100 map border (`t = 0`) to the
 * straight outer world edge (`t = 1`), measured cleanly in grid tile distance!
 */
function computeOuterRingFactor(wx: number, wy: number): {
  insideMap: boolean;
  gx: number;
  gy: number;
  tileOut: number;
  ringProgress: number;
} {
  const { gx, gy } = worldToGridFloat(wx, wy);
  const dx = gx < 0 ? -gx : gx > GRID_SIZE - 1 ? gx - (GRID_SIZE - 1) : 0;
  const dy = gy < 0 ? -gy : gy > GRID_SIZE - 1 ? gy - (GRID_SIZE - 1) : 0;
  const tileOut = Math.max(dx, dy);
  const insideMap = tileOut <= 0.05;
  const ringProgress = Math.max(0, Math.min(1, tileOut / OUTER_MARGIN_TILES));
  return { insideMap, gx, gy, tileOut, ringProgress };
}

/**
 * Seven organic glacial alpine lakes nestled around the valley (including scenic low southern lakes
 * in front of the plateau that frame the view without hiding a single tile!).
 */
export function getScenicLakes(): ScenicLake[] {
  const nwTarn = gridToWorld(-10, 22);
  const northGlacier = gridToWorld(48, -10);
  const neFjord = gridToWorld(82, -10);
  const eastLagoon = gridToWorld(109, 48);
  const southCove = gridToWorld(74, 108);
  const swLake = gridToWorld(34, 108);
  const westLoch = gridToWorld(-10, 80);

  return [
    {
      cx: nwTarn.wx,
      cy: nwTarn.wy,
      rx: 250,
      ry: 118,
      lobes: [
        [-0.5, 0.2, 0.5, 0.55],
        [0.46, -0.2, 0.44, 0.5],
      ],
      hasSwans: true,
    },
    {
      cx: northGlacier.wx,
      cy: northGlacier.wy,
      rx: 300,
      ry: 138,
      lobes: [
        [-0.54, -0.1, 0.48, 0.54],
        [0.52, 0.18, 0.46, 0.52],
      ],
      hasSwans: true,
    },
    {
      cx: neFjord.wx,
      cy: neFjord.wy,
      rx: 265,
      ry: 122,
      lobes: [[-0.46, 0.24, 0.5, 0.54]],
      hasLotuses: true,
    },
    {
      cx: eastLagoon.wx,
      cy: eastLagoon.wy,
      rx: 295,
      ry: 136,
      lobes: [
        [-0.42, -0.26, 0.48, 0.54],
        [0.46, 0.22, 0.46, 0.52],
      ],
      hasLotuses: true,
      hasSwans: true,
    },
    {
      cx: southCove.wx,
      cy: southCove.wy,
      rx: 265,
      ry: 122,
      lobes: [[-0.48, -0.15, 0.48, 0.54]],
      hasSwans: true,
    },
    {
      cx: swLake.wx,
      cy: swLake.wy,
      rx: 290,
      ry: 132,
      lobes: [
        [-0.46, 0.18, 0.5, 0.54],
        [0.48, -0.18, 0.44, 0.5],
      ],
      hasLotuses: true,
      hasSwans: true,
    },
    {
      cx: westLoch.wx,
      cy: westLoch.wy,
      rx: 245,
      ry: 114,
      lobes: [[-0.4, -0.22, 0.48, 0.52]],
      hasSwans: true,
    },
  ];
}

function isPointInLake(wx: number, wy: number, lk: ScenicLake, padX = 24, padY = 18): boolean {
  if (Math.hypot((wx - lk.cx) / (lk.rx + padX), (wy - lk.cy) / (lk.ry + padY)) < 1.0) return true;
  for (const [dxR, dyR, rxR, ryR] of lk.lobes) {
    const lcx = lk.cx + dxR * lk.rx;
    const lcy = lk.cy + dyR * lk.ry;
    const lrx = lk.rx * rxR + padX;
    const lry = lk.ry * ryR + padY;
    if (Math.hypot((wx - lcx) / lrx, (wy - lcy) / lry) < 1.0) return true;
  }
  return false;
}

function paintMountainRiver(
  ctx: CanvasRenderingContext2D,
  gridPoints: [number, number][],
  width: number
): void {
  const pts = gridPoints.map(([gx, gy]) => gridToWorld(gx, gy));
  if (pts.length < 2) return;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].wx, pts[0].wy);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].wx + pts[i + 1].wx) * 0.5;
      const my = (pts[i].wy + pts[i + 1].wy) * 0.5;
      ctx.quadraticCurveTo(pts[i].wx, pts[i].wy, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].wx, pts[pts.length - 1].wy);
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  trace();
  ctx.strokeStyle = 'rgba(186, 174, 142, 0.72)';
  ctx.lineWidth = width + 11;
  ctx.stroke();

  trace();
  ctx.strokeStyle = '#0288D1';
  ctx.lineWidth = width;
  ctx.stroke();

  trace();
  ctx.strokeStyle = '#4FC3F7';
  ctx.lineWidth = width * 0.55;
  ctx.stroke();

  trace();
  ctx.strokeStyle = 'rgba(232, 249, 255, 0.6)';
  ctx.lineWidth = Math.max(1.5, width * 0.16);
  ctx.setLineDash([14, 22]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function paintOrganicLake(ctx: CanvasRenderingContext2D, lk: ScenicLake, seedIdx: number): void {
  ctx.save();
  ctx.translate(lk.cx, lk.cy);

  const drawShape = (inflateX: number, inflateY: number, yShift = 0) => {
    ctx.beginPath();
    ctx.ellipse(0, yShift, lk.rx + inflateX, lk.ry + inflateY, 0, 0, Math.PI * 2);
    for (const [dxR, dyR, rxR, ryR] of lk.lobes) {
      ctx.moveTo(dxR * lk.rx + lk.rx * rxR + inflateX, dyR * lk.ry + yShift);
      ctx.ellipse(
        dxR * lk.rx,
        dyR * lk.ry + yShift,
        lk.rx * rxR + inflateX,
        lk.ry * ryR + inflateY,
        0,
        0,
        Math.PI * 2
      );
    }
  };

  // Shaded grassy depression bank
  drawShape(26, 14, 3);
  ctx.fillStyle = 'rgba(26, 62, 16, 0.42)';
  ctx.fill();

  // Warm sandy-pebble beach shoreline
  drawShape(14, 8, 0);
  ctx.fillStyle = '#CCB98E';
  ctx.fill();

  // Translucent shallow emerald-turquoise coastal shelf
  drawShape(5, 3, 1);
  ctx.fillStyle = '#48C6E4';
  ctx.fill();

  const wGrad = ctx.createRadialGradient(-lk.rx * 0.22, -lk.ry * 0.22, 18, 0, 0, lk.rx * 1.18);
  wGrad.addColorStop(0, '#6AD9FB');
  wGrad.addColorStop(0.35, '#22A8DF');
  wGrad.addColorStop(0.72, '#0E72AE');
  wGrad.addColorStop(1, '#073D64');
  drawShape(0, 0, 1.8);
  ctx.fillStyle = wGrad;
  ctx.fill();

  // Soft reflected snow-peak shimmer inside the glacial lake
  ctx.fillStyle = 'rgba(220, 246, 255, 0.14)';
  ctx.beginPath();
  ctx.ellipse(-lk.rx * 0.14, -lk.ry * 0.22, lk.rx * 0.44, lk.ry * 0.26, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Double concentric coastal ripple rings
  drawShape(-7, -4, 1.8);
  ctx.strokeStyle = 'rgba(218, 248, 255, 0.5)';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  drawShape(-17, -9, 1.8);
  ctx.strokeStyle = 'rgba(218, 248, 255, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Scattered shoreline pebbles & tiny river boulders
  for (let p = 0; p < 12; p++) {
    const ang = (p / 12) * Math.PI * 2 + seedIdx * 0.5;
    const px = Math.cos(ang) * (lk.rx + 7 + (p % 3) * 2);
    const py = Math.sin(ang) * (lk.ry + 4 + (p % 2) * 1.5);
    ctx.fillStyle = p % 2 === 0 ? '#9AA9B0' : '#788991';
    ctx.beginPath();
    ctx.ellipse(px, py, 4.4 + (p % 3) * 1.3, 2.2 + (p % 2) * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 252, 232, 0.52)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-lk.rx * 0.28 + i * 32, i * 11 - 2);
    ctx.lineTo(-lk.rx * 0.06 + i * 32, i * 11 - 2);
    ctx.stroke();
  }

  if (lk.hasLotuses) {
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + seedIdx * 0.7;
      const lx = Math.cos(ang) * lk.rx * 0.65;
      const ly = Math.sin(ang) * lk.ry * 0.62;
      ctx.fillStyle = '#2E7D32';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 7.2, 3.6, 0, 0.3, Math.PI * 2 - 0.3);
      ctx.fill();
      if (k % 2 === 0) {
        ctx.fillStyle = '#FFF9E6';
        ctx.beginPath();
        ctx.arc(lx, ly - 1.4, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (lk.hasSwans) {
    for (const [sx, sy] of [
      [-lk.rx * 0.15, -lk.ry * 0.1],
      [lk.rx * 0.17, lk.ry * 0.13],
    ]) {
      ctx.strokeStyle = 'rgba(225, 245, 254, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2.2, 9.5, 4.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5.0, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + 3.8, sy - 3.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Paints the CRISP, STRAIGHT-ALIGNED isometric outer alpine valley plateau (matching the exact
 * 2:1 angle of the 100×100 map!), subtle diorama cliff rim at the extreme outer world edge,
 * tactile painterly grass grain, 7 glacial alpine lakes, streams, and tile-aligned outer roads!
 */
export function paintOrganizedOuterValleyFloor(
  ctx: CanvasRenderingContext2D,
  lakes: ScenicLake[],
  grassPattern: CanvasPattern | null
): void {
  const depth = ISLAND_DEPTH * 2.2;

  ctx.save();

  // 1. Soft atmospheric ambient glow under the entire floating isometric diorama
  ctx.fillStyle = 'rgba(8, 22, 32, 0.58)';
  ctx.beginPath();
  ctx.moveTo(OUTER_W.x - 18, OUTER_W.y + depth + 16);
  ctx.lineTo(OUTER_S.x, OUTER_S.y + depth + 36);
  ctx.lineTo(OUTER_E.x + 18, OUTER_E.y + depth + 16);
  ctx.lineTo(OUTER_N.x, OUTER_N.y + 40);
  ctx.closePath();
  ctx.fill();

  // 2. Crisp straight architectural earth-and-granite diorama side walls at the EXTREME outer world edge
  //    (gives the whole world an unmistakable solid, straight, level tabletop presence!)
  const leftEarth = ctx.createLinearGradient(OUTER_W.x, OUTER_W.y, OUTER_S.x, OUTER_S.y + depth);
  leftEarth.addColorStop(0, '#6B4C35');
  leftEarth.addColorStop(0.55, '#543A28');
  leftEarth.addColorStop(1, '#3D291C');
  ctx.fillStyle = leftEarth;
  ctx.beginPath();
  ctx.moveTo(OUTER_W.x, OUTER_W.y);
  ctx.lineTo(OUTER_S.x, OUTER_S.y);
  ctx.lineTo(OUTER_S.x, OUTER_S.y + depth);
  ctx.lineTo(OUTER_W.x, OUTER_W.y + depth);
  ctx.closePath();
  ctx.fill();

  const rightEarth = ctx.createLinearGradient(OUTER_S.x, OUTER_S.y, OUTER_E.x, OUTER_E.y + depth);
  rightEarth.addColorStop(0, '#493223');
  rightEarth.addColorStop(0.55, '#382519');
  rightEarth.addColorStop(1, '#261810');
  ctx.fillStyle = rightEarth;
  ctx.beginPath();
  ctx.moveTo(OUTER_S.x, OUTER_S.y);
  ctx.lineTo(OUTER_E.x, OUTER_E.y);
  ctx.lineTo(OUTER_E.x, OUTER_E.y + depth);
  ctx.lineTo(OUTER_S.x, OUTER_S.y + depth);
  ctx.closePath();
  ctx.fill();

  // Subtle horizontal geological rock stratum highlight line along outer diorama wall
  ctx.strokeStyle = 'rgba(182, 148, 108, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(OUTER_W.x, OUTER_W.y + depth * 0.42);
  ctx.lineTo(OUTER_S.x, OUTER_S.y + depth * 0.42);
  ctx.lineTo(OUTER_E.x, OUTER_E.y + depth * 0.42);
  ctx.stroke();

  // 3. Straight, flush unified lush meadow top surface (EXACT same level & hue as the 100×100 plateau!)
  ctx.beginPath();
  ctx.moveTo(OUTER_N.x, OUTER_N.y);
  ctx.lineTo(OUTER_E.x, OUTER_E.y);
  ctx.lineTo(OUTER_S.x, OUTER_S.y);
  ctx.lineTo(OUTER_W.x, OUTER_W.y);
  ctx.closePath();

  const topGrad = ctx.createLinearGradient(OUTER_W.x, OUTER_N.y, OUTER_E.x, OUTER_S.y);
  topGrad.addColorStop(0, '#6AB52C');
  topGrad.addColorStop(0.45, '#5FA826');
  topGrad.addColorStop(0.82, '#519420');
  topGrad.addColorStop(1, '#44821B');
  ctx.fillStyle = topGrad;
  ctx.fill();

  // Clip interior valley textures cleanly to the straight outer diamond
  ctx.save();
  ctx.clip();

  // Apply seamless painterly woven grass grain pattern across the whole outer meadow!
  if (grassPattern) {
    ctx.fillStyle = grassPattern;
    ctx.fillRect(OUTER_W.x - 10, OUTER_N.y - 10, OUTER_E.x - OUTER_W.x + 20, OUTER_S.y - OUTER_N.y + 20);
  }

  // Subtle darker alpine forest floor shading only along the outer mountain belt edges
  ctx.strokeStyle = 'rgba(26, 62, 18, 0.34)';
  ctx.lineWidth = 320;
  ctx.beginPath();
  ctx.moveTo(OUTER_N.x, OUTER_N.y);
  ctx.lineTo(OUTER_E.x, OUTER_E.y);
  ctx.lineTo(OUTER_S.x, OUTER_S.y);
  ctx.lineTo(OUTER_W.x, OUTER_W.y);
  ctx.closePath();
  ctx.stroke();

  // Natural mountain brooks flowing down into the 7 alpine lakes
  paintMountainRiver(
    ctx,
    [
      [-18, 16],
      [-14, 19],
      [-10, 22],
      [-10, 46],
      [-10, 68],
      [-10, 80],
    ],
    15
  );
  paintMountainRiver(
    ctx,
    [
      [38, -19],
      [44, -14],
      [48, -10],
      [66, -10],
      [82, -10],
      [104, 8],
      [108, 28],
      [109, 48],
    ],
    16
  );
  paintMountainRiver(
    ctx,
    [
      [109, 56],
      [106, 82],
      [94, 102],
      [74, 108],
    ],
    15
  );
  paintMountainRiver(
    ctx,
    [
      [-10, 86],
      [4, 102],
      [20, 107],
      [34, 108],
    ],
    15
  );

  for (let i = 0; i < lakes.length; i++) {
    paintOrganicLake(ctx, lakes[i], i);
  }

  paintOrganicPathList(ctx, NATURAL_OUTER_TRAILS);

  ctx.restore();

  // Crisp sunlit grass overhang lip along the outer world south edges
  ctx.strokeStyle = '#7DC938';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(OUTER_W.x, OUTER_W.y);
  ctx.lineTo(OUTER_S.x, OUTER_S.y);
  ctx.lineTo(OUTER_E.x, OUTER_E.y);
  ctx.stroke();

  ctx.restore();
}

/**
 * Flush, laser-straight architectural travertine stone curbing marking the exact 100×100 constructible
 * plateau (ZERO raised cliff — stays 100% level with the surrounding meadow while making the straight
 * square edges crystal clear and unmistakably crisp at every zoom level!).
 */
export function paintFlushEstateBoundary(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.lineJoin = 'miter';

  const traceDiamond = () => {
    ctx.beginPath();
    ctx.moveTo(ISLAND_NORTH.x, ISLAND_NORTH.y);
    ctx.lineTo(ISLAND_EAST.x, ISLAND_EAST.y);
    ctx.lineTo(ISLAND_SOUTH.x, ISLAND_SOUTH.y);
    ctx.lineTo(ISLAND_WEST.x, ISLAND_WEST.y);
    ctx.closePath();
  };

  // Soft grounded mossy shadow under the flush curbing
  traceDiamond();
  ctx.strokeStyle = 'rgba(26, 60, 12, 0.45)';
  ctx.lineWidth = 11;
  ctx.stroke();

  // Crisp straight warm sandstone outer curb
  traceDiamond();
  ctx.strokeStyle = '#B8A276';
  ctx.lineWidth = 5.5;
  ctx.stroke();

  // Razor-sharp sunlit travertine & gold inner line
  traceDiamond();
  ctx.strokeStyle = 'rgba(255, 248, 224, 0.88)';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // 4 carved corner stone plinth accents at exact N, E, S, W corners (flush ground markers!)
  for (const pt of [ISLAND_NORTH, ISLAND_EAST, ISLAND_SOUTH, ISLAND_WEST]) {
    ctx.fillStyle = '#B8A276';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 10);
    ctx.lineTo(pt.x + 20, pt.y);
    ctx.lineTo(pt.x, pt.y + 10);
    ctx.lineTo(pt.x - 20, pt.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F7ECCF';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 6.5);
    ctx.lineTo(pt.x + 13, pt.y);
    ctx.lineTo(pt.x, pt.y + 6.5);
    ctx.lineTo(pt.x - 13, pt.y);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Generates the surrounding realistic alpine valley & classic green forest with a STRICT MATHEMATICAL
 * GUARANTEE that NO foreground mountain or tree EVER overlaps or hides even 1 pixel of the 100×100 map!
 */
export function generateOrganizedOuterScenery(
  lakes: ScenicLake[]
): { back: OuterDecorItem[]; front: OuterDecorItem[] } {
  const back: OuterDecorItem[] = [];
  const front: OuterDecorItem[] = [];
  const peakCores: { wx: number; wy: number; r: number }[] = [];

  const nearAnyOuterPass = (gx: number, gy: number): boolean =>
    (gx < 0 && Math.abs(gy - 64.5) < 3.0) ||
    (gx > 99 && Math.abs(gy - 28.5) < 3.0) ||
    (gy < 0 && Math.abs(gx - 26.5) < 3.0) ||
    (gy > 99 && Math.abs(gx - 56.5) < 3.0) ||
    (gy > 99 && gy < 112 && Math.abs(gx - 18.0) < 2.2);

  /**
   * Ensures any foreground item (in front of the SW/SE map borders) NEVER reaches above the southern
   * border of the 100×100 diamond — keeping 100% of all 10,000 buildable tiles crystal clear!
   */
  const wouldOccludeMap = (wx: number, wy: number, visualTopHeight: number, isFront: boolean): boolean => {
    if (!isFront) return false;
    // Check horizontal span covering the 100×100 diamond (with generous 110px lateral margin)
    const halfSpan = ISLAND_EAST.x + 110;
    if (Math.abs(wx) > halfSpan) return false;
    const edgeY = southMapEdgeY(Math.min(ISLAND_EAST.x, Math.abs(wx)));
    // Guarantee at least 46px clean visual buffer below the southern map border!
    return wy - visualTopHeight < edgeY + 46;
  };

  // === ZONE 1: MAJESTIC 360° REALISTIC ALPINE MOUNTAIN BELT ALONG OUTER HALF ===
  // Placed along the straight outer perimeter bands (tileOut 13..22) so they frame the straight plateau cleanly!
  let mSeed = 1;
  const placeMountainBand = (bandDist: number, stepTiles: number, baseScale: number, snow: number) => {
    const lo = -bandDist;
    const hi = GRID_SIZE - 1 + bandDist;
    const candidates: [number, number][] = [];

    // 4 straight sides parallel to the 100×100 plateau!
    for (let g = lo; g <= hi; g += stepTiles) {
      candidates.push([g, lo]); // NW back rim
      candidates.push([lo, g]); // SW-W / NW-W rim
      candidates.push([hi, g]); // SE-E / NE-E rim
      candidates.push([g, hi]); // SE front rim
    }

    for (let i = 0; i < candidates.length; i++) {
      mSeed++;
      const [baseGx, baseGy] = candidates[i];
      const gx = baseGx + (seededRand(mSeed * 5.7) - 0.5) * 3.4;
      const gy = baseGy + (seededRand(mSeed * 11.3) - 0.5) * 3.4;
      const { wx, wy } = gridToWorld(gx, gy);

      if (!isInsideOuterValleyDiamond(wx, wy, 1.8)) continue;
      if (nearAnyOuterPass(gx, gy)) continue;

      let inLake = false;
      for (let li = 0; li < lakes.length; li++) {
        if (isPointInLake(wx, wy, lakes[li], 12, 8)) {
          inLake = true;
          break;
        }
      }
      if (inLake) continue;

      const isFront = gx > GRID_SIZE - 0.5 || gy > GRID_SIZE - 0.5;
      // Towering majestic peaks in back (North/NW/NE/flanks); compact low scenic foothills in front!
      const heightBoost = !isFront ? 1.18 : 0.72;
      const sc = (baseScale + (seededRand(mSeed * 19.1) - 0.5) * 0.36) * heightBoost;
      const mtnPeakH = 122 * sc;

      // STRICT FOREGROUND VISIBILITY GUARD: never let any front mountain peak hide the 100×100 map!
      if (wouldOccludeMap(wx, wy, mtnPeakH, isFront)) continue;

      const hasWaterfall = !isFront && bandDist <= 17 && seededRand(mSeed * 29.3) > 0.78;
      const item: OuterDecorItem = {
        wx,
        wy,
        kind: 'mountain',
        scale: sc,
        flip: seededRand(mSeed * 7.1) > 0.5,
        hasWaterfall,
        snowLevel: snow,
        variant: mSeed % 3,
      };
      if (isFront) front.push(item);
      else back.push(item);
      peakCores.push({ wx, wy, r: 96 * Math.min(1.8, sc * 0.65) });
    }
  };

  // Outer towering snow-capped peaks (hugging far outer edge) + mid-outer alpine ridge band
  placeMountainBand(21, 7.5, 1.92, 0.92);
  placeMountainBand(15.5, 8.5, 1.44, 0.64);

  // === ZONE 2: LAKESIDE REEDS & NATURAL MOSSY RIVER ROCKS ===
  for (let li = 0; li < lakes.length; li++) {
    const lk = lakes[li];
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + li * 0.37;
      const sx = lk.cx + Math.cos(ang) * (lk.rx + 18);
      const sy = lk.cy + Math.sin(ang) * (lk.ry + 10);
      const { gx, gy } = worldToGridFloat(sx, sy);
      if (gx > -1.0 && gx < GRID_SIZE && gy > -1.0 && gy < GRID_SIZE) continue;
      if (!isInsideOuterValleyDiamond(sx, sy, 1.2)) continue;
      const isFront = gx > GRID_SIZE - 0.5 || gy > GRID_SIZE - 0.5;
      if (wouldOccludeMap(sx, sy, 22, isFront)) continue;
      const item: OuterDecorItem =
        k % 2 === 0
          ? { wx: sx, wy: sy, kind: 'rock_cluster', scale: 0.9 + (k % 3) * 0.2, flip: k % 4 === 0 }
          : { wx: sx, wy: sy, kind: 'reed_clump', scale: 1.05, flip: k % 3 === 0 };
      if (isFront) front.push(item);
      else back.push(item);
    }
  }

  // === ZONE 3: CLASSIC GREEN NATURAL FOREST (ZERO OCCLUSION IN FOREGROUND!) ===
  const classicGreenPool: SpeciesId[] = [
    'pine',
    'pine',
    'oak',
    'oak',
    'sequoia',
    'cedar',
    'cedar',
    'cypress',
    'willow',
  ];
  const subtleNatureAccentPool: SpeciesId[] = ['birch', 'birch', 'olive', 'snow_pine'];

  let idx = 1;
  for (let gxBase = -OUTER_MARGIN_TILES + 2; gxBase <= GRID_SIZE + OUTER_MARGIN_TILES - 2; gxBase += 2.3) {
    for (let gyBase = -OUTER_MARGIN_TILES + 2; gyBase <= GRID_SIZE + OUTER_MARGIN_TILES - 2; gyBase += 2.3) {
      idx++;
      // Quick skip inside the 100×100 buildable plateau
      if (gxBase > -1.2 && gxBase < GRID_SIZE + 0.2 && gyBase > -1.2 && gyBase < GRID_SIZE + 0.2) {
        continue;
      }

      const gx = gxBase + (seededRand(idx * 3.17) - 0.5) * 1.8;
      const gy = gyBase + (seededRand(idx * 5.41) - 0.5) * 1.8;
      const { wx, wy } = gridToWorld(gx, gy);

      const { insideMap, tileOut, ringProgress } = computeOuterRingFactor(wx, wy);
      if (insideMap || tileOut < 1.3 || tileOut > OUTER_MARGIN_TILES - 1.5) continue;

      // Dense green forest in the inner half (up to tileOut ~15), sparser alpine conifers among peaks
      if (ringProgress > 0.64 && seededRand(idx * 41.3) > 0.3) continue;
      if (nearAnyOuterPass(gx, gy)) continue;

      let inLake = false;
      for (let li = 0; li < lakes.length; li++) {
        if (isPointInLake(wx, wy, lakes[li], 18, 12)) {
          inLake = true;
          break;
        }
      }
      if (inLake) continue;

      let insidePeak = false;
      for (let k = 0; k < peakCores.length; k++) {
        const pk = peakCores[k];
        if (Math.hypot((wx - pk.wx) / (pk.r * 0.72), (wy - pk.wy) / (pk.r * 0.36)) < 1.0) {
          insidePeak = true;
          break;
        }
      }
      if (insidePeak) continue;

      const isFront = gx > GRID_SIZE - 0.5 || gy > GRID_SIZE - 0.5;
      const rPick = seededRand(idx * 13.73);

      if (rPick < 0.88) {
        let speciesId: SpeciesId;
        if (ringProgress > 0.52) {
          const alpinePool: SpeciesId[] = ['pine', 'pine', 'sequoia', 'cedar', 'snow_pine'];
          speciesId = alpinePool[Math.floor(seededRand(idx * 17.3) * alpinePool.length)];
        } else if (seededRand(idx * 29.7) < 0.86) {
          speciesId = classicGreenPool[Math.floor(seededRand(idx * 17.3) * classicGreenPool.length)];
        } else {
          speciesId =
            subtleNatureAccentPool[Math.floor(seededRand(idx * 31.1) * subtleNatureAccentPool.length)];
        }

        const edgeScale = tileOut < 3.5 ? 0.82 : 1.0;
        const scale = (0.86 + seededRand(idx * 9.13) * 0.38) * edgeScale;
        const estimatedTreeTopH = (speciesId === 'sequoia' ? 195 : 148) * scale;

        // STRICT FOREGROUND VISIBILITY GUARD: if a front tree would hide the map edge, place a low clover bush or skip!
        if (wouldOccludeMap(wx, wy, estimatedTreeTopH, isFront)) {
          if (seededRand(idx * 61.7) > 0.68 && !wouldOccludeMap(wx, wy, 14, isFront)) {
            front.push({
              wx,
              wy,
              kind: idx % 3 === 0 ? 'rock_cluster' : 'flower_bush',
              scale: 0.85,
              flip: idx % 2 === 0,
              color: idx % 2 === 0 ? '#FFFFFF' : '#FFF59D',
            });
          }
          continue;
        }

        const item: OuterDecorItem = {
          wx,
          wy,
          kind: 'tree',
          speciesId,
          scale,
          flip: seededRand(idx * 23.1) > 0.5,
        };
        if (isFront) front.push(item);
        else back.push(item);
      } else if (rPick < 0.95) {
        if (wouldOccludeMap(wx, wy, 20, isFront)) continue;
        const item: OuterDecorItem = {
          wx,
          wy,
          kind: 'rock_cluster',
          scale: 0.8 + seededRand(idx * 7.7) * 0.5,
          flip: seededRand(idx * 19.1) > 0.5,
        };
        if (isFront) front.push(item);
        else back.push(item);
      } else {
        if (wouldOccludeMap(wx, wy, 14, isFront)) continue;
        const item: OuterDecorItem = {
          wx,
          wy,
          kind: 'flower_bush',
          scale: 0.9,
          flip: false,
          color: idx % 2 === 0 ? '#FFFFFF' : '#FFF59D',
        };
        if (isFront) front.push(item);
        else back.push(item);
      }
    }
  }

  back.sort((a, b) => a.wy - b.wy);
  front.sort((a, b) => a.wy - b.wy);
  return { back, front };
}

/**
 * Renders realistic multi-peak alpine mountains, mossy rocks, lakeside reeds, and natural forest trees.
 */
export function paintOuterDecorItem(ctx: CanvasRenderingContext2D, item: OuterDecorItem): void {
  const { wx, wy, scale: sc } = item;

  if (item.kind === 'mountain') {
    ctx.save();
    ctx.translate(wx, wy);
    if (item.flip) ctx.scale(-1, 1);

    const w = 132 * sc;
    const h = 122 * sc;
    const v = item.variant ?? 0;

    // Grounded alpine shadow
    ctx.fillStyle = 'rgba(16, 40, 16, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 10 * sc, w * 1.06, 30 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Left secondary alpine peak
    const shLX = -w * (v === 2 ? 0.54 : 0.47);
    const shLH = h * (v === 2 ? 0.74 : 0.65);
    ctx.fillStyle = '#7993A4';
    ctx.beginPath();
    ctx.moveTo(-w * 1.04, 6);
    ctx.lineTo(-w * 0.76, -shLH * 0.52);
    ctx.lineTo(shLX, -shLH);
    ctx.lineTo(-w * 0.08, 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#475E70';
    ctx.beginPath();
    ctx.moveTo(shLX, -shLH);
    ctx.lineTo(-w * 0.26, -shLH * 0.42);
    ctx.lineTo(-w * 0.04, 8);
    ctx.lineTo(-w * 0.36, 8);
    ctx.closePath();
    ctx.fill();

    // Right secondary ridge buttress
    const shRX = w * (v === 1 ? 0.55 : 0.48);
    const shRH = h * (v === 1 ? 0.68 : 0.6);
    ctx.fillStyle = '#627C8E';
    ctx.beginPath();
    ctx.moveTo(w * 0.06, 8);
    ctx.lineTo(shRX, -shRH);
    ctx.lineTo(w * 0.78, -shRH * 0.46);
    ctx.lineTo(w * 1.04, 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#384D5D';
    ctx.beginPath();
    ctx.moveTo(shRX, -shRH);
    ctx.lineTo(w * 0.78, -shRH * 0.46);
    ctx.lineTo(w * 1.04, 6);
    ctx.lineTo(w * 0.4, 8);
    ctx.closePath();
    ctx.fill();

    // Main central alpine peak — sunlit sculpted granite left face
    const leftGrad = ctx.createLinearGradient(-w * 0.65, -h, 0, 12);
    leftGrad.addColorStop(0, '#AEC3CF');
    leftGrad.addColorStop(0.45, '#7F99A9');
    leftGrad.addColorStop(1, '#546B7A');
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.8, 8);
    ctx.lineTo(-w * 0.44, -h * 0.42);
    ctx.lineTo(-w * 0.22, -h * 0.64);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.07, 11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(220, 236, 245, 0.18)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.22, -h * 0.64);
    ctx.lineTo(0, -h);
    ctx.lineTo(-w * 0.14, -h * 0.24);
    ctx.lineTo(-w * 0.46, 8);
    ctx.closePath();
    ctx.fill();

    // Main central alpine peak — deep blue-slate shaded right face
    const rightGrad = ctx.createLinearGradient(0, -h, w * 0.75, 12);
    rightGrad.addColorStop(0, '#607B90');
    rightGrad.addColorStop(0.48, '#3E5467');
    rightGrad.addColorStop(1, '#293B4A');
    ctx.fillStyle = rightGrad;
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w * 0.28, -h * 0.58);
    ctx.lineTo(w * 0.56, -h * 0.32);
    ctx.lineTo(w * 0.86, 7);
    ctx.lineTo(w * 0.07, 11);
    ctx.closePath();
    ctx.fill();

    // Carved dark glacial crevices & ridge ribs
    ctx.strokeStyle = 'rgba(24, 38, 50, 0.34)';
    ctx.lineWidth = Math.max(1.1, 1.5 * sc);
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w * 0.02, -h * 0.52);
    ctx.lineTo(w * 0.07, 8);
    ctx.moveTo(-w * 0.22, -h * 0.64);
    ctx.lineTo(-w * 0.34, -h * 0.18);
    ctx.moveTo(w * 0.28, -h * 0.58);
    ctx.lineTo(w * 0.44, -h * 0.12);
    ctx.stroke();

    // Sunlit alpine snowcap & glacier tongues
    const snowRatio = item.snowLevel ?? 0.82;
    const snowY = -h * (1 - 0.41 * snowRatio);
    ctx.fillStyle = '#FAFDFE';
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(-w * 0.26 * snowRatio, snowY + 10 * sc);
    ctx.lineTo(-w * 0.14 * snowRatio, snowY - 2 * sc);
    ctx.lineTo(-w * 0.05 * snowRatio, snowY + 16 * sc);
    ctx.lineTo(w * 0.03, snowY + 10 * sc);
    ctx.lineTo(w * 0.13 * snowRatio, snowY - 1 * sc);
    ctx.lineTo(w * 0.27 * snowRatio, snowY + 11 * sc);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#C4DFEF';
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w * 0.03, snowY + 10 * sc);
    ctx.lineTo(w * 0.13 * snowRatio, snowY - 1 * sc);
    ctx.lineTo(w * 0.27 * snowRatio, snowY + 11 * sc);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F0F8FD';
    ctx.beginPath();
    ctx.moveTo(shLX, -shLH);
    ctx.lineTo(shLX - w * 0.14, -shLH * 0.7);
    ctx.lineTo(shLX + w * 0.02, -shLH * 0.76);
    ctx.lineTo(shLX + w * 0.13, -shLH * 0.69);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#D5E8F5';
    ctx.beginPath();
    ctx.moveTo(shRX, -shRH);
    ctx.lineTo(shRX - w * 0.1, -shRH * 0.74);
    ctx.lineTo(shRX + w * 0.02, -shRH * 0.78);
    ctx.lineTo(shRX + w * 0.12, -shRH * 0.72);
    ctx.closePath();
    ctx.fill();

    // Soft atmospheric mountain valley mist hugging the lower rock slopes
    const mistGrad = ctx.createLinearGradient(0, -h * 0.22, 0, 14 * sc);
    mistGrad.addColorStop(0, 'rgba(218, 238, 248, 0)');
    mistGrad.addColorStop(0.55, 'rgba(210, 234, 245, 0.18)');
    mistGrad.addColorStop(1, 'rgba(210, 234, 245, 0)');
    ctx.fillStyle = mistGrad;
    ctx.beginPath();
    ctx.ellipse(0, -4 * sc, w * 0.94, 28 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Natural meadow-green alpine skirts matching the valley floor
    ctx.fillStyle = '#4B8E1E';
    ctx.beginPath();
    ctx.ellipse(-w * 0.42, 8, w * 0.48, 16 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.4, 9, w * 0.46, 15 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5CA525';
    ctx.beginPath();
    ctx.ellipse(0, 11, w * 0.4, 13 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    if (item.hasWaterfall) {
      const wfGrad = ctx.createLinearGradient(0, -h * 0.56, 0, 14 * sc);
      wfGrad.addColorStop(0, 'rgba(225, 248, 255, 0.95)');
      wfGrad.addColorStop(0.55, 'rgba(100, 210, 255, 0.9)');
      wfGrad.addColorStop(1, 'rgba(232, 252, 255, 0.95)');
      ctx.fillStyle = wfGrad;
      ctx.beginPath();
      ctx.moveTo(-4 * sc, -h * 0.56);
      ctx.lineTo(6 * sc, -h * 0.56);
      ctx.lineTo(14 * sc, 12 * sc);
      ctx.lineTo(-9 * sc, 12 * sc);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(232, 252, 255, 0.88)';
      ctx.beginPath();
      ctx.ellipse(2.5 * sc, 13 * sc, 21 * sc, 9 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  if (item.kind === 'reed_clump') {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.strokeStyle = '#387216';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 2.5, 0);
      ctx.quadraticCurveTo(i * 4, -9 * sc, i * 5.2, -16 * sc);
      ctx.stroke();
      if (Math.abs(i) === 1) {
        ctx.fillStyle = '#6D4C41';
        ctx.beginPath();
        ctx.ellipse(i * 4.8, -14 * sc, 1.8, 4.2, i * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (item.kind === 'flower_bush') {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.fillStyle = 'rgba(20, 48, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 11 * sc, 5.2 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3E811B';
    ctx.beginPath();
    ctx.ellipse(0, -2, 10 * sc, 6.2 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#68B42E';
    ctx.beginPath();
    ctx.ellipse(-2 * sc, -4, 7 * sc, 4.5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = item.color ?? '#FFF59D';
    for (const [bx, by] of [
      [-4, -4],
      [3, -5],
      [0, -1],
      [5, -2],
    ]) {
      ctx.beginPath();
      ctx.arc(bx * sc, by * sc, 1.8 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (item.kind === 'rock_cluster') {
    ctx.save();
    ctx.translate(wx, wy);
    if (item.flip) ctx.scale(-1, 1);

    ctx.fillStyle = 'rgba(18, 44, 16, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1, 3 * sc, 15 * sc, 6.5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#607D8B';
    ctx.beginPath();
    ctx.moveTo(-12 * sc, 2 * sc);
    ctx.lineTo(-7 * sc, -9 * sc);
    ctx.lineTo(4 * sc, -11 * sc);
    ctx.lineTo(13 * sc, 1 * sc);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#90A4AE';
    ctx.beginPath();
    ctx.moveTo(-12 * sc, 2 * sc);
    ctx.lineTo(-7 * sc, -9 * sc);
    ctx.lineTo(1 * sc, -3 * sc);
    ctx.lineTo(-2 * sc, 3 * sc);
    ctx.closePath();
    ctx.fill();

    // Moss cap on rock
    ctx.fillStyle = '#68B42E';
    ctx.beginPath();
    ctx.ellipse(-3 * sc, -7 * sc, 5 * sc, 2.2 * sc, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return;
  }

  if (item.kind === 'tree' && item.speciesId) {
    const sprite = getTreeSprite(item.speciesId, 5, false);
    const dw = sprite.logicalW * sc;
    const dh = sprite.logicalH * sc;
    const ax = sprite.anchorX * sc;
    const ay = sprite.anchorY * sc;
    ctx.save();
    ctx.translate(wx, wy);
    if (item.flip) ctx.scale(-1, 1);
    ctx.drawImage(sprite.canvas, -ax, -ay, dw, dh);
    ctx.restore();
  }
}
