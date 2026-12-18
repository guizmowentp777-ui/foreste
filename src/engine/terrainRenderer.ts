import { GRID_SIZE } from '../types/forest';
import {
  HALF_H,
  HALF_W,
  ISLAND_DEPTH,
  ISLAND_EAST,
  ISLAND_NORTH,
  ISLAND_SOUTH,
  ISLAND_TOTAL_H,
  ISLAND_TOTAL_W,
  ISLAND_WEST,
  gridToWorld,
  type CameraState,
} from './isoMath';
import {
  NATURAL_INNER_PATHS,
  isNearNaturalPath,
  paintOrganicPathList,
} from './naturalPaths';
import {
  OUTER_MARGIN_TILES,
  VALLEY_CY,
  VALLEY_RX,
  VALLEY_RY,
  generateOrganizedOuterScenery,
  getScenicLakes,
  isInsideOuterValleyDiamond,
  paintFlushEstateBoundary,
  paintOrganizedOuterValleyFloor,
  paintOuterDecorItem,
  type OuterDecorItem,
  type ScenicLake,
} from './outerSceneryRenderer';

export { VALLEY_CY, VALLEY_RX, VALLEY_RY, isInsideOuterValleyDiamond };

// Bright, joyful, sunlit studio meadow palette (inspired by lush isometric gardens!)
const GRASS_LIGHT = '#6AB42C';
const GRASS_DARK = '#5FA725';

// Exact world bounds wrapping the straight outer valley plateau + generous headroom for north alpine peaks
const OUTER_PAD_X = OUTER_MARGIN_TILES * HALF_W * 2 + 220;
const OUTER_PAD_TOP = OUTER_MARGIN_TILES * HALF_H * 2 + 420;
const OUTER_PAD_BOTTOM = OUTER_MARGIN_TILES * HALF_H * 2 + ISLAND_DEPTH * 2.6 + 160;

export const WORLD_MIN_X = ISLAND_WEST.x - OUTER_PAD_X;
export const WORLD_MIN_Y = ISLAND_NORTH.y - OUTER_PAD_TOP;
export const WORLD_TOTAL_W = ISLAND_TOTAL_W + OUTER_PAD_X * 2;
export const WORLD_TOTAL_H = ISLAND_TOTAL_H + OUTER_PAD_TOP + OUTER_PAD_BOTTOM;

// 5×3 chunked GPU-friendly offscreen atlas (15 crisp tiles, ~105MB total RAM -> silky 60 FPS on modest PCs!)
const CHUNK_COLS = 5;
const CHUNK_ROWS = 3;
const CHUNK_SCALE = 0.78;

export interface TerrainChunk {
  canvas: HTMLCanvasElement;
  worldX: number;
  worldY: number;
  worldW: number;
  worldH: number;
}

export interface TerrainAtlas {
  chunks: TerrainChunk[];
  worldMinX: number;
  worldMinY: number;
  worldW: number;
  worldH: number;
}

function seededRand(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Creates a seamless 192×192 tactile painterly grass micro-grain pattern (baked once, 150 KB RAM!)
 * so the lawn & valley meadow look rich, woven, and hand-painted instead of flat solid color!
 */
function createPainterlyGrassCanvas(): HTMLCanvasElement {
  const size = 192;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;

  // Soft sunlit & mossy organic micro-dapples
  for (let i = 0; i < 95; i++) {
    const x = seededRand(i * 11.3 + 2.1) * size;
    const y = seededRand(i * 19.7 + 5.3) * size;
    const rx = 5 + seededRand(i * 7.1) * 14;
    const ry = rx * 0.5;
    g.fillStyle =
      i % 2 === 0 ? 'rgba(170, 232, 74, 0.09)' : 'rgba(34, 78, 16, 0.085)';
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Fine tactile woven grass strokes (dark depth blades + warm sunlit tips)
  g.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = seededRand(i * 23.1 + 9.4) * size;
    const y = seededRand(i * 37.9 + 1.7) * size;
    const h = 2.2 + seededRand(i * 13.7) * 3.4;
    const lean = (seededRand(i * 41.3) - 0.5) * 2.4;
    g.strokeStyle =
      i % 3 === 0
        ? 'rgba(196, 245, 98, 0.16)'
        : i % 3 === 1
          ? 'rgba(38, 86, 16, 0.15)'
          : 'rgba(130, 200, 48, 0.12)';
    g.lineWidth = 1.0;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + lean, y - h);
    g.stroke();
  }

  return c;
}

// Precomputed screen-normalized static starfield (220 crisp multi-depth stars in deep space!)
interface SkyStar {
  nx: number;
  ny: number;
  r: number;
  alpha: number;
  color: string;
  parallax: number;
  cross: boolean;
}

const STATIC_SKY_STARS: SkyStar[] = (() => {
  const colors = ['#FFFFFF', '#FFF4D2', '#CFEFFF', '#FFE4B5', '#E8F4FF', '#FFD9A8'];
  const stars: SkyStar[] = [];
  for (let i = 0; i < 220; i++) {
    const r = seededRand(i * 19.3 + 7);
    const bright = r > 0.84;
    stars.push({
      nx: seededRand(i * 7.13 + 1.9),
      ny: seededRand(i * 13.71 + 4.3),
      r: bright ? 1.35 + seededRand(i * 29.1) * 0.95 : 0.65 + seededRand(i * 23.3) * 0.65,
      alpha: bright ? 0.72 + seededRand(i * 31.7) * 0.25 : 0.28 + seededRand(i * 37.3) * 0.42,
      color: colors[i % colors.length],
      parallax: bright ? 0.055 : 0.025,
      cross: r > 0.92,
    });
  }
  return stars;
})();

export function traceTileDiamond(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  inset = 0
): void {
  const hw = HALF_W - inset;
  const hh = HALF_H - inset * (HALF_H / HALF_W);
  ctx.beginPath();
  ctx.moveTo(wx, wy - hh);
  ctx.lineTo(wx + hw, wy);
  ctx.lineTo(wx, wy + hh);
  ctx.lineTo(wx - hw, wy);
  ctx.closePath();
}

export function traceFootprintDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  inset = 0
): void {
  const nTile = gridToWorld(x, y);
  const eTile = gridToWorld(x + w - 1, y);
  const sTile = gridToWorld(x + w - 1, y + h - 1);
  const wTile = gridToWorld(x, y + h - 1);

  const ratio = HALF_H / HALF_W;
  ctx.beginPath();
  ctx.moveTo(nTile.wx, nTile.wy - HALF_H + inset * ratio);
  ctx.lineTo(eTile.wx + HALF_W - inset, eTile.wy);
  ctx.lineTo(sTile.wx, sTile.wy + HALF_H - inset * ratio);
  ctx.lineTo(wTile.wx - HALF_W + inset, wTile.wy);
  ctx.closePath();
}

/**
 * Paints strictly tile-aligned asymmetric village roads & footpaths plus rich botanical
 * wildflower cushions, tiny ferns, and mossy meadow pebbles across the 100×100 lawn!
 */
function paintNaturalEstateTrails(
  ctx: CanvasRenderingContext2D,
  chunkBounds: { minX: number; maxX: number; minY: number; maxY: number }
): void {
  // 1. All 5 strictly grid-aligned stepped roads & 4×4 central flagstone square
  paintOrganicPathList(ctx, NATURAL_INNER_PATHS, chunkBounds);

  ctx.save();

  // 2. Natural wildflower & clover meadow cushions dotting open grass (keeping path tiles cleanly clear!)
  const flowerColors = ['#FFF59D', '#F8BBD0', '#FFFFFF', '#FFE082', '#CE93D8', '#B3E5FC'];
  for (let i = 0; i < 620; i++) {
    const gx = 2 + seededRand(i * 11.7 + 2) * 96;
    const gy = 2 + seededRand(i * 17.3 + 5) * 96;
    if (isNearNaturalPath(gx, gy, 0.5)) continue;
    const { wx, wy } = gridToWorld(gx, gy);
    if (
      wx + 14 < chunkBounds.minX ||
      wx - 14 > chunkBounds.maxX ||
      wy + 12 < chunkBounds.minY ||
      wy - 12 > chunkBounds.maxY
    ) {
      continue;
    }

    // Lush dark clover shadow pad
    ctx.fillStyle = 'rgba(34, 78, 16, 0.5)';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 1.5, 6.8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fresh bright clover foliage tuft
    ctx.fillStyle = 'rgba(136, 208, 56, 0.62)';
    ctx.beginPath();
    ctx.ellipse(wx - 1.3, wy + 0.3, 4.0, 2.0, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Trio of crisp meadow blossoms
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(wx - 2.8, wy - 1.1, 1.55, 0, Math.PI * 2);
    ctx.arc(wx + 2.4, wy + 0.2, 1.4, 0, Math.PI * 2);
    ctx.arc(wx + 0.2, wy - 2.5, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Tiny natural mossy meadow pebbles scattered organically across open clearings
  for (let i = 0; i < 210; i++) {
    const gx = 3 + seededRand(i * 41.3 + 9) * 94;
    const gy = 3 + seededRand(i * 53.7 + 3) * 94;
    if (isNearNaturalPath(gx, gy, 0.4)) continue;
    const { wx, wy } = gridToWorld(gx, gy);
    if (
      wx + 12 < chunkBounds.minX ||
      wx - 12 > chunkBounds.maxX ||
      wy + 12 < chunkBounds.minY ||
      wy - 12 > chunkBounds.maxY
    ) {
      continue;
    }
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = 'rgba(42, 74, 20, 0.45)';
    ctx.beginPath();
    ctx.ellipse(wx + 0.6, wy + 0.9, 3.2 + (i % 3) * 0.7, 1.6 + (i % 2) * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = i % 2 === 0 ? '#AEB9BE' : '#85959C';
    ctx.beginPath();
    ctx.ellipse(wx, wy, 2.9 + (i % 3) * 0.7, 1.45 + (i % 2) * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * Draws dimensional 2-tone illustrated 3-blade grass tufts (deep emerald shade + sunlit chartreuse highlight)
 * inside open meadow tiles (culled per chunk!).
 */
function paintMeadowGrassTufts(
  ctx: CanvasRenderingContext2D,
  chunkWorldX: number,
  chunkWorldY: number,
  chunkWorldW: number,
  chunkWorldH: number
): void {
  ctx.save();
  ctx.lineCap = 'round';

  const tufts: { ox: number; oy: number; sc: number }[] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      if (isNearNaturalPath(x, y, 0.2)) continue;

      const h = seededRand(x * 73.1 + y * 139.7 + 11);
      if (h < 0.3) continue;

      const { wx, wy } = gridToWorld(x, y);
      if (wx + 28 < chunkWorldX || wx - 28 > chunkWorldX + chunkWorldW) continue;
      if (wy + 18 < chunkWorldY || wy - 18 > chunkWorldY + chunkWorldH) continue;

      tufts.push({
        ox: wx + (seededRand(x * 31.3 + y * 17.9) - 0.5) * 26,
        oy: wy + (seededRand(x * 19.1 + y * 43.7) - 0.5) * 11,
        sc: 0.82 + seededRand(x * 53.7 + y * 29.3) * 0.45,
      });
    }
  }

  // Pass 1: Deep lush emerald base strokes
  ctx.strokeStyle = '#387213';
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  for (let i = 0; i < tufts.length; i++) {
    const { ox, oy, sc } = tufts[i];
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox - 4.0 * sc, oy - 4.8 * sc);
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + 0.3 * sc, oy - 6.2 * sc);
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + 4.3 * sc, oy - 4.4 * sc);
  }
  ctx.stroke();

  // Pass 2: Warm sunlit chartreuse tip highlights on left/center blades for tactile depth!
  ctx.strokeStyle = 'rgba(182, 238, 88, 0.58)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  for (let i = 0; i < tufts.length; i++) {
    const { ox, oy, sc } = tufts[i];
    ctx.moveTo(ox - 1.2 * sc, oy - 1.8 * sc);
    ctx.lineTo(ox - 3.6 * sc, oy - 4.6 * sc);
    ctx.moveTo(ox, oy - 2.2 * sc);
    ctx.lineTo(ox + 0.2 * sc, oy - 5.9 * sc);
  }
  ctx.stroke();

  ctx.restore();
}

function paintChunkWorld(
  ctx: CanvasRenderingContext2D,
  chunkWorldX: number,
  chunkWorldY: number,
  chunkWorldW: number,
  chunkWorldH: number,
  lakes: ScenicLake[],
  decor: { back: OuterDecorItem[]; front: OuterDecorItem[] },
  grassTileCanvas: HTMLCanvasElement
): void {
  const cMinX = chunkWorldX - 480;
  const cMaxX = chunkWorldX + chunkWorldW + 480;
  const cMinY = chunkWorldY - 480;
  const cMaxY = chunkWorldY + chunkWorldH + 560;
  const grassPattern = ctx.createPattern(grassTileCanvas, 'repeat');

  // 1. Unified straight-aligned outer valley floor, 7 alpine lakes, brooks & tile-aligned outer roads!
  paintOrganizedOuterValleyFloor(ctx, lakes, grassPattern);

  // 2. Back outer scenery (towering snow-capped alpine mountains & dense green forest behind the map)
  for (let i = 0; i < decor.back.length; i++) {
    const d = decor.back[i];
    if (d.wx < cMinX || d.wx > cMaxX || d.wy < cMinY || d.wy > cMaxY) continue;
    paintOuterDecorItem(ctx, d);
  }

  // 3. CRISP, STRAIGHT, FLUSH 100×100 CONSTRUCTIBLE PLATFORM (true 2:1 isometric square!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ISLAND_NORTH.x, ISLAND_NORTH.y);
  ctx.lineTo(ISLAND_EAST.x, ISLAND_EAST.y);
  ctx.lineTo(ISLAND_SOUTH.x, ISLAND_SOUTH.y);
  ctx.lineTo(ISLAND_WEST.x, ISLAND_WEST.y);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = GRASS_DARK;
  ctx.fillRect(ISLAND_WEST.x - 2, ISLAND_NORTH.y - 2, ISLAND_TOTAL_W + 4, ISLAND_TOTAL_H + 4);

  // Crisp sunlit checkerboard tiles (culled per chunk for fast startup)
  ctx.fillStyle = GRASS_LIGHT;
  ctx.beginPath();
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      if ((x + y) % 2 !== 0) continue;
      const { wx, wy } = gridToWorld(x, y);
      if (wx + HALF_W < chunkWorldX || wx - HALF_W > chunkWorldX + chunkWorldW) continue;
      if (wy + HALF_H < chunkWorldY || wy - HALF_H > chunkWorldY + chunkWorldH) continue;
      ctx.moveTo(wx, wy - HALF_H);
      ctx.lineTo(wx + HALF_W, wy);
      ctx.lineTo(wx, wy + HALF_H);
      ctx.lineTo(wx - HALF_W, wy);
      ctx.closePath();
    }
  }
  ctx.fill();

  // Tactile painterly woven grass texture across the ENTIRE 100×100 platform!
  if (grassPattern) {
    ctx.fillStyle = grassPattern;
    ctx.fillRect(ISLAND_WEST.x - 2, ISLAND_NORTH.y - 2, ISLAND_TOTAL_W + 4, ISLAND_TOTAL_H + 4);
  }

  // Soft directional morning sunlight gradient across the flat level plateau (NW sunlit -> SE rich emerald)
  const sunPlane = ctx.createLinearGradient(ISLAND_WEST.x, ISLAND_NORTH.y, ISLAND_EAST.x, ISLAND_SOUTH.y);
  sunPlane.addColorStop(0, 'rgba(186, 242, 92, 0.14)');
  sunPlane.addColorStop(0.42, 'rgba(130, 205, 62, 0.04)');
  sunPlane.addColorStop(0.85, 'rgba(28, 72, 16, 0.05)');
  sunPlane.addColorStop(1, 'rgba(22, 58, 12, 0.11)');
  ctx.fillStyle = sunPlane;
  ctx.fillRect(ISLAND_WEST.x - 2, ISLAND_NORTH.y - 2, ISLAND_TOTAL_W + 4, ISLAND_TOTAL_H + 4);

  // Subtle organic sunlit clover dapples (soft enough to keep straight grid readability crystal clear!)
  for (let p = 0; p < 44; p++) {
    const gx = 8 + seededRand(p * 23.1 + 4) * 84;
    const gy = 8 + seededRand(p * 37.9 + 8) * 84;
    const { wx, wy } = gridToWorld(gx, gy);
    const rx = 110 + seededRand(p * 13.7) * 165;
    const ry = rx * 0.5;
    if (wx + rx < chunkWorldX || wx - rx > chunkWorldX + chunkWorldW) continue;
    if (wy + ry < chunkWorldY || wy - ry > chunkWorldY + chunkWorldH) continue;
    const warm = p % 2 === 0;
    const patchGrad = ctx.createRadialGradient(wx, wy, 10, wx, wy, rx);
    patchGrad.addColorStop(
      0,
      warm ? 'rgba(176, 236, 78, 0.11)' : 'rgba(34, 84, 18, 0.08)'
    );
    patchGrad.addColorStop(1, 'rgba(98, 168, 38, 0)');
    ctx.fillStyle = patchGrad;
    ctx.beginPath();
    ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Razor-sharp straight 1×1 tile grid lines reinforcing the flat level architectural geometry
  ctx.strokeStyle = 'rgba(255, 255, 238, 0.065)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let i = 1; i < GRID_SIZE; i++) {
    if (i % 10 === 0) continue;
    const lx0 = ISLAND_NORTH.x - i * HALF_W;
    const ly0 = ISLAND_NORTH.y + i * HALF_H;
    ctx.moveTo(lx0, ly0);
    ctx.lineTo(lx0 + GRID_SIZE * HALF_W, ly0 + GRID_SIZE * HALF_H);

    const rx0 = ISLAND_NORTH.x + i * HALF_W;
    const ry0 = ISLAND_NORTH.y + i * HALF_H;
    ctx.moveTo(rx0, ry0);
    ctx.lineTo(rx0 - GRID_SIZE * HALF_W, ry0 + GRID_SIZE * HALF_H);
  }
  ctx.stroke();

  // Crisp 10×10 architectural sector alignment lines
  ctx.strokeStyle = 'rgba(255, 250, 214, 0.17)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 10; i < GRID_SIZE; i += 10) {
    const lx0 = ISLAND_NORTH.x - i * HALF_W;
    const ly0 = ISLAND_NORTH.y + i * HALF_H;
    ctx.moveTo(lx0, ly0);
    ctx.lineTo(lx0 + GRID_SIZE * HALF_W, ly0 + GRID_SIZE * HALF_H);

    const rx0 = ISLAND_NORTH.x + i * HALF_W;
    const ry0 = ISLAND_NORTH.y + i * HALF_H;
    ctx.moveTo(rx0, ry0);
    ctx.lineTo(rx0 - GRID_SIZE * HALF_W, ry0 + GRID_SIZE * HALF_H);
  }
  ctx.stroke();

  // Strictly tile-aligned asymmetric roads, 4×4 central flagstone square & wildflowers
  paintNaturalEstateTrails(ctx, {
    minX: chunkWorldX,
    maxX: chunkWorldX + chunkWorldW,
    minY: chunkWorldY,
    maxY: chunkWorldY + chunkWorldH,
  });

  // Dimensional 2-tone grass tufts across open meadow tiles
  paintMeadowGrassTufts(ctx, chunkWorldX, chunkWorldY, chunkWorldW, chunkWorldH);

  ctx.restore();

  // 4. Flush, laser-straight travertine stone curbing framing the exact 100×100 constructible platform
  paintFlushEstateBoundary(ctx);

  // 5. Front outer scenery — MATHEMATICALLY GUARANTEED below the southern borders so 100% of the map is visible!
  for (let i = 0; i < decor.front.length; i++) {
    const d = decor.front[i];
    if (d.wx < cMinX || d.wx > cMaxX || d.wy < cMinY || d.wy > cMaxY) continue;
    paintOuterDecorItem(ctx, d);
  }
}

/**
 * Pre-renders the entire unified flush 100×100 platform + straight alpine valley ONCE
 * into a 5×3 chunked offscreen atlas!
 */
export function buildTerrainAtlas(): TerrainAtlas {
  const chunkW = WORLD_TOTAL_W / CHUNK_COLS;
  const chunkH = WORLD_TOTAL_H / CHUNK_ROWS;
  const chunks: TerrainChunk[] = [];
  const lakes = getScenicLakes();
  const decor = generateOrganizedOuterScenery(lakes);
  const grassTileCanvas = createPainterlyGrassCanvas();

  for (let r = 0; r < CHUNK_ROWS; r++) {
    for (let c = 0; c < CHUNK_COLS; c++) {
      const worldX = WORLD_MIN_X + c * chunkW;
      const worldY = WORLD_MIN_Y + r * chunkH;

      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(chunkW * CHUNK_SCALE);
      canvas.height = Math.ceil(chunkH * CHUNK_SCALE);

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.scale(CHUNK_SCALE, CHUNK_SCALE);
        ctx.translate(-worldX, -worldY);
        paintChunkWorld(ctx, worldX, worldY, chunkW, chunkH, lakes, decor, grassTileCanvas);
        ctx.restore();
      }

      chunks.push({
        canvas,
        worldX,
        worldY,
        worldW: chunkW,
        worldH: chunkH,
      });
    }
  }

  return {
    chunks,
    worldMinX: WORLD_MIN_X,
    worldMinY: WORLD_MIN_Y,
    worldW: WORLD_TOTAL_W,
    worldH: WORLD_TOTAL_H,
  };
}

/**
 * Paints the rich starry midnight cosmos + soft aurora/nebula wisps behind the floating world!
 */
function paintStarryCosmosBackdrop(
  ctx: CanvasRenderingContext2D,
  camera: CameraState,
  viewW: number,
  viewH: number
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, viewW * 0.4, viewH);
  skyGrad.addColorStop(0, '#050B14');
  skyGrad.addColorStop(0.45, '#091424');
  skyGrad.addColorStop(0.82, '#0C1B2E');
  skyGrad.addColorStop(1, '#07101C');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  const neb1 = ctx.createRadialGradient(
    viewW * 0.2,
    viewH * 0.22,
    20,
    viewW * 0.2,
    viewH * 0.22,
    Math.max(viewW, viewH) * 0.46
  );
  neb1.addColorStop(0, 'rgba(56, 128, 198, 0.14)');
  neb1.addColorStop(0.5, 'rgba(30, 74, 130, 0.06)');
  neb1.addColorStop(1, 'rgba(5, 11, 20, 0)');
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, viewW, viewH);

  const neb2 = ctx.createRadialGradient(
    viewW * 0.82,
    viewH * 0.78,
    20,
    viewW * 0.82,
    viewH * 0.78,
    Math.max(viewW, viewH) * 0.42
  );
  neb2.addColorStop(0, 'rgba(197, 160, 89, 0.11)');
  neb2.addColorStop(0.55, 'rgba(120, 92, 160, 0.05)');
  neb2.addColorStop(1, 'rgba(5, 11, 20, 0)');
  ctx.fillStyle = neb2;
  ctx.fillRect(0, 0, viewW, viewH);

  for (let i = 0; i < STATIC_SKY_STARS.length; i++) {
    const st = STATIC_SKY_STARS[i];
    const px = (((st.nx * viewW - camera.x * st.parallax) % viewW) + viewW) % viewW;
    const py = (((st.ny * viewH - camera.y * st.parallax) % viewH) + viewH) % viewH;

    ctx.globalAlpha = st.alpha;
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.arc(px, py, st.r, 0, Math.PI * 2);
    ctx.fill();

    if (st.cross) {
      const arm = st.r * 3.1;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(px - arm, py);
      ctx.lineTo(px + arm, py);
      ctx.moveTo(px, py - arm);
      ctx.lineTo(px, py + arm);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function renderStaticTerrainLayer(
  ctx: CanvasRenderingContext2D,
  atlas: TerrainAtlas,
  camera: CameraState,
  viewW: number,
  viewH: number,
  dpr: number
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  paintStarryCosmosBackdrop(ctx, camera, viewW, viewH);

  ctx.translate(viewW * 0.5, viewH * 0.5);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const visMinX = camera.x - (viewW * 0.5) / camera.zoom;
  const visMaxX = camera.x + (viewW * 0.5) / camera.zoom;
  const visMinY = camera.y - (viewH * 0.5) / camera.zoom;
  const visMaxY = camera.y + (viewH * 0.5) / camera.zoom;

  for (let i = 0; i < atlas.chunks.length; i++) {
    const ch = atlas.chunks[i];
    if (
      ch.worldX + ch.worldW < visMinX ||
      ch.worldX > visMaxX ||
      ch.worldY + ch.worldH < visMinY ||
      ch.worldY > visMaxY
    ) {
      continue;
    }
    ctx.drawImage(ch.canvas, ch.worldX, ch.worldY, ch.worldW + 1.2, ch.worldH + 1.2);
  }

  ctx.restore();
}
