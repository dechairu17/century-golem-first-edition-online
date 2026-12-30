import type { EdgeNode, Harbor, HarborKind, HexTile, ResourceType, TerrainType, VertexNode } from './types';

export const HEX_RADIUS = 58;
const SQRT3 = Math.sqrt(3);

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Pointy-top axial coords (q,r) to pixel center (x,y). */
function axialToPixel(q: number, r: number, size: number): { x: number; y: number } {
  return {
    x: size * (SQRT3 * q + (SQRT3 / 2) * r),
    y: size * (1.5 * r),
  };
}

function quantKey(x: number, y: number): string {
  return `${Math.round(x * 10)},${Math.round(y * 10)}`;
}

export function generateBoard(seed: number): {
  hexes: HexTile[];
  vertices: VertexNode[];
  edges: EdgeNode[];
  harbors: Harbor[];
  robberHexId: number;
} {
  const rng = mulberry32(seed);

  // Classic 19-hex radius-2 island
  const coords: Array<{ q: number; r: number }> = [];
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const s = -q - r;
      if (Math.abs(s) <= 2) coords.push({ q, r });
    }
  }

  // Classic resource counts: 4 wood, 3 brick, 4 sheep, 4 wheat, 3 ore, 1 desert
  const terrainBag: TerrainType[] = [
    'wood', 'wood', 'wood', 'wood',
    'brick', 'brick', 'brick',
    'sheep', 'sheep', 'sheep', 'sheep',
    'wheat', 'wheat', 'wheat', 'wheat',
    'ore', 'ore', 'ore',
    'desert',
  ];
  const terrains = shuffle(terrainBag, rng);

  // Classic 18 number tokens; ensure no adjacent 6/8 red tokens!
  const tokenBag = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
  const isAdjacentHex = (a: { q: number; r: number }, b: { q: number; r: number }) => {
    const dq = a.q - b.q;
    const dr = a.r - b.r;
    const ds = -a.q - a.r - (-b.q - b.r);
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds)) === 1;
  };

  let assignedTokens: Array<number | null> = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    const shuffledTokens = shuffle(tokenBag, rng);
    let ti = 0;
    const candidate = terrains.map((t) => (t === 'desert' ? null : shuffledTokens[ti++]));
    let bad = false;
    for (let i = 0; i < coords.length && !bad; i++) {
      if (candidate[i] !== 6 && candidate[i] !== 8) continue;
      for (let j = i + 1; j < coords.length; j++) {
        if ((candidate[j] === 6 || candidate[j] === 8) && isAdjacentHex(coords[i], coords[j])) {
          bad = true;
          break;
        }
      }
    }
    if (!bad) {
      assignedTokens = candidate;
      break;
    }
  }
  if (assignedTokens.length === 0) {
    const shuffledTokens = shuffle(tokenBag, rng);
    let ti = 0;
    assignedTokens = terrains.map((t) => (t === 'desert' ? null : shuffledTokens[ti++]));
  }

  // Build vertices (54) & edges (72) deduplicated by quantized coordinates
  const vMap = new Map<string, VertexNode>();
  const eMap = new Map<string, EdgeNode>();
  const vertices: VertexNode[] = [];
  const edges: EdgeNode[] = [];
  const hexes: HexTile[] = [];
  let robberHexId = 0;

  coords.forEach((c, idx) => {
    const { x: cx, y: cy } = axialToPixel(c.q, c.r, HEX_RADIUS);
    const terrain = terrains[idx];
    const token = assignedTokens[idx];
    if (terrain === 'desert') robberHexId = idx;

    const vIds: number[] = [];
    for (let corner = 0; corner < 6; corner++) {
      const ang = ((60 * corner - 30) * Math.PI) / 180; // pointy-top
      const vx = cx + HEX_RADIUS * Math.cos(ang);
      const vy = cy + HEX_RADIUS * Math.sin(ang);
      const key = quantKey(vx, vy);
      let node = vMap.get(key);
      if (!node) {
        node = {
          id: vertices.length,
          x: vx,
          y: vy,
          hexIds: [],
          edgeIds: [],
          adjVertexIds: [],
          harborKind: null,
          building: null,
        };
        vMap.set(key, node);
        vertices.push(node);
      }
      if (!node.hexIds.includes(idx)) node.hexIds.push(idx);
      vIds.push(node.id);
    }

    const eIds: number[] = [];
    for (let s = 0; s < 6; s++) {
      const a = vIds[s];
      const b = vIds[(s + 1) % 6];
      const eKey = a < b ? `${a}-${b}` : `${b}-${a}`;
      let edge = eMap.get(eKey);
      if (!edge) {
        edge = {
          id: edges.length,
          v1: Math.min(a, b),
          v2: Math.max(a, b),
          hexIds: [],
          ownerId: null,
        };
        eMap.set(eKey, edge);
        edges.push(edge);
        vertices[edge.v1].edgeIds.push(edge.id);
        vertices[edge.v2].edgeIds.push(edge.id);
        if (!vertices[edge.v1].adjVertexIds.includes(edge.v2)) vertices[edge.v1].adjVertexIds.push(edge.v2);
        if (!vertices[edge.v2].adjVertexIds.includes(edge.v1)) vertices[edge.v2].adjVertexIds.push(edge.v1);
      }
      if (!edge.hexIds.includes(idx)) edge.hexIds.push(idx);
      eIds.push(edge.id);
    }

    hexes.push({ id: idx, q: c.q, r: c.r, cx, cy, terrain, token, vertexIds: vIds, edgeIds: eIds });
  });

  // Sort coastal boundary edges (hexIds.length === 1) counter-clockwise around the island
  const coastalEdges = edges
    .filter((e) => e.hexIds.length === 1)
    .map((e) => {
      const mx = (vertices[e.v1].x + vertices[e.v2].x) / 2;
      const my = (vertices[e.v1].y + vertices[e.v2].y) / 2;
      return { edge: e, mx, my, angle: Math.atan2(my, mx) };
    })
    .sort((a, b) => a.angle - b.angle);

  // Pick 9 evenly spaced harbors around the 30 coastal edges!
  const harborKinds: HarborKind[] = shuffle(
    ['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore'] as HarborKind[],
    rng,
  );
  const harbors: Harbor[] = [];
  const step = coastalEdges.length / 9;
  for (let i = 0; i < 9; i++) {
    const picked = coastalEdges[Math.floor(i * step) % coastalEdges.length];
    const dist = Math.hypot(picked.mx, picked.my) || 1;
    const kind = harborKinds[i];
    const hx = picked.mx + (picked.mx / dist) * 34;
    const hy = picked.my + (picked.my / dist) * 34;
    vertices[picked.edge.v1].harborKind = kind;
    vertices[picked.edge.v2].harborKind = kind;
    harbors.push({
      id: i,
      edgeId: picked.edge.id,
      kind,
      x: hx,
      y: hy,
      v1: picked.edge.v1,
      v2: picked.edge.v2,
    });
  }

  return { hexes, vertices, edges, harbors, robberHexId };
}

export function hexPolygonPoints(cx: number, cy: number, radius = HEX_RADIUS): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + radius * Math.cos(ang)).toFixed(1)},${(cy + radius * Math.sin(ang)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export function pipsForToken(token: number | null): number {
  if (!token) return 0;
  return 6 - Math.abs(7 - token);
}

export function totalResources(res: Record<ResourceType, number>): number {
  return res.wood + res.brick + res.sheep + res.wheat + res.ore;
}
