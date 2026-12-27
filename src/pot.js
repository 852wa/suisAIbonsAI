// 鉢と土と卓。木の形に合わせて、大きさと深さを選ぶ。
import { add, unit, lerp, clamp, pick, sin, cos, abs, max, min, PI, TAU } from './math.js';
import { mix } from './color.js';

const AROUND = 72;
/** 上から見た形。角度ごとの、中心からの遠さ(横と縦をそろえた単位で) */
const OUTLINES = {
  oval: () => 1, round: () => 1,
  rect: (a) => (abs(cos(a)) ** 9 + abs(sin(a)) ** 9) ** (-1 / 9),
  hexagon: (a) => { const w = PI / 3, t = (((a % w) + w) % w) - w / 2; return cos(w / 2) / cos(t) * 1.04; },
};

/** 樹形ごとの、鉢の決まりごと */
export function potPlan(sp, skeleton, spread) {
  const h = sp.height, { style } = sp;
  if (style === 'kengai') return { shape: sp.pot === 'oval' ? 'round' : sp.pot, rx: 0.185 * h, rz: 0.185 * h, deep: 0.36 * h, taper: 0.76 };
  if (style === 'hankengai') return { shape: sp.pot === 'oval' ? 'round' : sp.pot, rx: 0.2 * h, rz: 0.2 * h, deep: 0.2 * h, taper: 0.8 };
  if (style === 'bunjin') return { shape: 'round', rx: 0.2 * h, rz: 0.2 * h, deep: 0.075 * h, taper: 0.76 };
  if (style === 'yoseue') return { shape: 'oval', rx: 0.72 * h, rz: 0.34 * h, deep: 0.05 * h, taper: 0.92 };
  if (style === 'kabudachi' || style === 'hokidachi') return { shape: 'oval', rx: clamp(spread * 0.36, 0.34 * h, 0.5 * h), rz: 0.26 * h, deep: 0.075 * h, taper: 0.88 };
  const rx = clamp(spread * 0.35, 0.3 * h, 0.5 * h), deep = clamp(sp.girth * h * 1.75, 0.09 * h, 0.17 * h);
  const square = sp.pot === 'round' || sp.pot === 'hexagon';
  return { shape: sp.pot, rx: square ? rx * 0.86 : rx, rz: square ? rx * 0.86 : rx * 0.68, deep, taper: 0.86 };
}

/** ろくろ(または型)で立ち上げた面を、b に積む。rows は [広さ, 高さ, 色, 材質] */
function wall(b, outline, rx, rz, rows, soft) {
  const ring = Array.from({ length: AROUND + 1 }, (_, j) => { const a = (j / AROUND) * TAU, r = outline(a); return [rx * r * cos(a), rz * r * sin(a)]; });
  const facing = ring.map((_, j) => { const p = ring[(j + AROUND - 1) % AROUND], q = ring[(j + 1) % AROUND]; return unit([q[1] - p[1], 0, p[0] - q[0]]); });
  for (let i = 0; i + 1 < rows.length; i++) {
    const [s0, y0, c, m] = rows[i], [s1, y1] = rows[i + 1], first = b.count, k = min(rx, rz), slope = unit([y1 - y0, (s0 - s1) * k, 0]);
    for (const [s, y] of [[s0, y0], [s1, y1]]) {
      ring.forEach(([x, z], j) => b.vertex([x * s, y, z * s], unit([facing[j][0] * slope[0], slope[1], facing[j][2] * slope[0]]), soft ? soft(c, j, y) : c, m));
    }
    const f = [], w = AROUND + 1;
    for (let j = 0; j < AROUND; j++) f.push(j, j + w, j + 1, j + 1, j + w, j + w + 1);
    b.face(f, first);
  }
}

/** 鉢・土・苔 */
export function buildPot(b, plan, colors, bases, seed) {
  const { shape, rx, rz, deep, taper } = plan, outline = OUTLINES[shape], shine = colors.gloss ? 60 : 30, t = min(rx, rz), top = -0.012 * t;
  const g = colors.glaze, lip = 0.07 * t, foot = max(0.012, deep * 0.14), under = -deep;
  const belly = shape === 'round' || shape === 'oval' ? 0.05 : 0.015;
  const rows = [[0, under, g, shine], [taper * 0.94, under, g, shine], [taper, under + deep * 0.05, g, shine]];
  for (let i = 1; i <= 6; i++) { const q = i / 6; rows.push([lerp(taper, 0.965, q) + belly * sin(q * PI), lerp(under + deep * 0.05, top - lip, q), q > 0.99 ? colors.rim : g, shine]); }
  rows.push([1.03, top - lip * 0.94, colors.rim, shine], [1.035, top - lip * 0.2, colors.rim, shine], [1.02, top, colors.rim, shine], [0.95, top, colors.rim, shine], [0.93, top - lip * 0.3, colors.soil, 30], [0.92, top - lip * 0.7, colors.soil, 30]);
  wall(b, outline, rx, rz, rows);
  const feet = shape === 'round' ? 3 : shape === 'hexagon' ? 6 : 4;
  for (let i = 0; i < feet; i++) {
    const a = feet === 4 ? [0.62, PI - 0.62, PI + 0.62, -0.62][i] : (i / feet) * TAU + PI / 2, r = outline(a) * taper * 0.8, at = [rx * r * cos(a), rz * r * sin(a)];
    const from = b.count;
    wall(b, OUTLINES.rect, t * 0.17, t * 0.12, [[0.8, under - foot, g, shine], [1, under - foot * 0.7, g, shine], [1.1, under + 0.002, g, shine], [1.1, under + 0.004, g, shine]]);
    b.shift(from, [at[0], 0, at[1]]);
  }

  // 土。根元が高く、ふちへ向かって下がる。苔がまだらに覆う
  const first = b.count, rings = 26, bumps = (x, z) => 0.5 + 0.25 * sin(x * 41 + 3 * sin(z * 29 + seed)) + 0.25 * sin(z * 47 + 2 * sin(x * 33));
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= AROUND; j++) {
      const a = (j / AROUND) * TAU, s = (i / rings) * 0.935, r = outline(a) * s, x = rx * r * cos(a), z = rz * r * sin(a);
      const near = bases.reduce((m, q) => max(m, Math.exp(-(((x - q.point[0]) ** 2 + (z - q.point[2]) ** 2) / (q.girth * 3.4) ** 2))), 0);
      const n = bumps(x / t * 0.12, z / t * 0.12), y = lerp(top - lip * 0.42, 0.004, max(near, 0.35 * (1 - (s / 0.935) ** 4))) + (n - 0.5) * 0.03 * t * (i < rings ? 1 : 0);
      const moss = clamp((n - 0.34) * 3 + near * 0.8 - 0.1);
      b.vertex([x, y, z], unit([(pick(i, j % AROUND, 1) - 0.5) * 0.35, 1, (pick(i, j % AROUND, 2) - 0.5) * 0.35]), mix(colors.soil, colors.moss, moss).map((v) => v * lerp(0.8, 1.12, pick(i, j % AROUND, 3))), 20);
    }
    if (i) { const f = [], w = AROUND + 1; for (let j = 0; j < AROUND; j++) f.push((i - 1) * w + j, (i - 1) * w + j + 1, i * w + j, (i - 1) * w + j + 1, i * w + j + 1, i * w + j); b.face(f, first); }
  }
  return under - foot;
}

/** 飾る卓。懸崖には、垂れた枝が床に着かない高さの卓を使う */
export function buildStand(b, plan, colors, top, lowest) {
  const { rx, rz } = plan, tall = lowest < top - 0.04, w = tall ? max(rx, rz) * 1.28 : rx * 1.3, d = tall ? w : rz * 1.42, thick = 0.022;
  const floor = tall ? min(lowest - 0.12, top - 0.3) : top - thick - 0.035, c = colors.wood, wood = (tone, j, y) => tone.map((v) => v * lerp(0.86, 1.14, pick(j >> 1, Math.round(y * 60), 9)));
  const slab = (x, z, sx, sz, y0, y1) => { const from = b.count; wall(b, OUTLINES.rect, sx, sz, [[0, y0, c, 40], [0.985, y0, c, 40], [1, y0 + 0.003, c, 40], [1, y1 - 0.003, c, 40], [0.985, y1, c, 40], [0, y1, c, 40]], wood); b.shift(from, [x, 0, z]); };
  slab(0, 0, w, d, top - thick, top);
  const leg = tall ? 0.014 : 0.016;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) slab(sx * (w * 0.9 - leg), sz * (d * 0.88 - leg), leg, leg, floor, top - thick);
  if (tall) {
    const y = lerp(floor, top, 0.2);
    for (const s of [-1, 1]) { slab(0, s * (d * 0.88 - leg), w * 0.88, 0.007, y, y + 0.016); slab(s * (w * 0.9 - leg), 0, 0.007, d * 0.86, y, y + 0.016); slab(0, s * (d * 0.88 - leg), w * 0.88, 0.007, top - thick - 0.03, top - thick); slab(s * (w * 0.9 - leg), 0, 0.007, d * 0.86, top - thick - 0.03, top - thick); }
  }
  return floor;
}
