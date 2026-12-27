// 骨格。幹・根・枝と、365日の芽が付く場所。生まれつきだけで決まり、日々は関係しない。
// 読む側も、生まれつきから同じ骨格を組み立てられる。
import { add, sub, scale, unit, cross, across, dot, length, lerp, clamp, pick, sin, cos, abs, sqrt, acos, round, max, min, PI, TAU } from './math.js';

export const YEAR_DAYS = 366;
const GOLDEN = 2.399963;
const UP = [0, 1, 0];
const STEPS = 44;

/** 右へ a、手前へ b だけ傾いた向き。a が π/2 を超えると下を向く */
const tilt = (a, b = 0) => unit([sin(a), cos(a) * cos(b), sin(b)]);
const smooth = (t) => t * t * (3 - 2 * t);
/** 波。山のあたりで折れ、間はまっすぐに近い(年を経た幹の曲がり方) */
const kink = (x) => { const s = sin(x); return Math.sign(s) * abs(s) ** 0.7; };
function keyed(keys, s) {
  for (let i = 1; i < keys.length; i++) if (s <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smooth((s - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}

/** 向きを積み上げて線を引く。center を付けると、先が根元の真上へ戻る */
function trace(from, long, headingAt, center = 0) {
  const points = [from];
  for (let i = 0; i < STEPS; i++) points.push(add(points[i], headingAt((i + 0.5) / STEPS), long / STEPS));
  const off = sub(points[STEPS], from);
  for (let i = 1; i <= STEPS; i++) { const k = (i / STEPS) * center; points[i] = [points[i][0] - off[0] * k, points[i][1], points[i][2] - off[2] * k]; }
  return points;
}
const headings = (points) => points.map((_, i) => unit(sub(points[min(points.length - 1, i + 1)], points[max(0, i - 1)])));

/** 樹形ごとの幹。{ points, girth, first(最初の枝の高さ), branches, reach } */
function trunksOf(sp) {
  const h = sp.height, R = sp.girth * h, { curve, turns, hash } = sp;
  const p1 = pick(hash, 1) * TAU, p2 = pick(hash, 2) * TAU, amp = lerp(0.3, 1.02, curve), side = pick(hash, 3) < 0.5 ? -1 : 1;
  const wave = (s, a = amp, more = 1) => kink(TAU * turns * more * s + (side > 0 ? 0.5 : PI + 0.5)) * a * (1 - 0.4 * s);
  const deep = (s, a = amp) => sin(TAU * turns * 0.8 * s + p2) * a * 0.42;
  const one = (points, more = {}) => ({ points, girth: R, first: 0.27, branches: sp.branches, reach: sp.reach * h, ...more });
  const O = [0, 0, 0];

  switch (sp.style) {
    case 'chokkan': return [one(trace(O, h * 1.08, (s) => tilt(0.05 * sin(9 * s + p1), 0.04 * sin(7 * s + p2))), { branches: sp.branches + 2, reach: sp.reach * h * 0.92 })];
    case 'shakan': return [one(trace(O, h * 1.05, (s) => tilt(side * lerp(0.75, 0.42, s) + 0.35 * wave(s), deep(s, 0.4))))];
    case 'bankan': return [one(trace(O, h * 1.5, (s) => {
      const a = lerp(1.02, 0.28, smooth(s)), p = side * TAU * (0.65 + turns * 0.42) * s + p1;
      return [sin(a) * cos(p), cos(a), sin(a) * sin(p)];
    }, 0.85), { first: 0.36, girth: R * 0.86, reach: sp.reach * h * 0.85 })];
    case 'sokan': return [
      one(trace(O, h, (s) => tilt(-side * 0.1 + 0.42 * wave(s), deep(s, 0.35))), { branches: max(4, sp.branches - 2), first: 0.34 }),
      one(trace([side * R * 1.25, 0, R * 0.35], h * 0.62, (s) => tilt(side * lerp(0.62, 0.16, s) + 0.3 * wave(s), 0.15)), { girth: R * 0.62, branches: max(3, sp.branches - 4), first: 0.4, reach: sp.reach * h * 0.62 }),
    ];
    case 'kabudachi': return Array.from({ length: 5 }, (_, i) => {
      const a = i ? p1 + (i / 4) * TAU : 0, k = i ? lerp(0.86, 0.5, i / 4) : 1, r = i ? R * 1.15 : 0;
      return one(trace([cos(a) * r * 1.3, 0, sin(a) * r * 0.8], h * k, (s) => {
        const out = (i ? 0.5 : 0.04) * (1 - 0.72 * s);
        return unit([cos(a) * out + 0.16 * sin(8 * s + i), 1, sin(a) * out + 0.14 * sin(7 * s + i * 2)]);
      }), { girth: R * lerp(0.34, 0.62, k), branches: max(3, round(sp.branches * 0.45)), first: 0.42, reach: sp.reach * h * k * 0.72 });
    });
    case 'hokidachi': return [one(trace(O, h * 0.4, (s) => tilt(0.08 * sin(6 * s + p1), 0.06 * sin(5 * s))), { broom: true, girth: R * 0.95 })];
    case 'bunjin': return [one(trace(O, h * 1.22, (s) => tilt(side * 0.2 + 0.85 * wave(s, amp, 0.75), deep(s)), 0.25), { girth: R * 0.46, first: 0.64, branches: max(3, round(sp.branches * 0.45)), reach: sp.reach * h * 0.72 })];
    case 'fukinagashi': return [one(trace(O, h * 1.05, (s) => tilt(side * lerp(0.35, 1.12, s) + 0.28 * wave(s), deep(s, 0.3))), { blown: side, first: 0.3 })];
    case 'hankengai': return [one(trace(O, h * 1.02, (s) => tilt(side * keyed([[0, 0.35], [0.3, 1.2], [0.62, 1.86], [1, 1.5]], s) + 0.32 * wave(s), deep(s, 0.5))), { hang: side, first: 0.34, reach: sp.reach * h * 0.74 })];
    case 'kengai': return [one(trace(O, h * 1.5, (s) => tilt(side * keyed([[0, 0.35], [0.1, 0.95], [0.28, 2.1], [0.62, 2.8], [0.85, 2.6], [1, 1.9]], s) + 0.36 * wave(s), deep(s, 0.5))), { hang: side, first: 0.36, reach: sp.reach * h * 0.66, branches: sp.branches + 1 })];
    case 'yoseue': return Array.from({ length: 7 }, (_, i) => {
      const spot = [[-0.06, 0.02], [0.19, -0.04], [-0.29, -0.05], [0.37, 0.05], [-0.46, 0.04], [0.06, 0.12], [-0.17, 0.12]][i];
      const k = [1, 0.84, 0.76, 0.6, 0.52, 0.5, 0.44][i] * lerp(0.94, 1.06, pick(hash, i, 4));
      return one(trace([spot[0] * h * 1.12, 0, spot[1] * h * 1.12], h * k * 0.95, (s) => tilt(spot[0] * 0.55 * (1 - s * 0.6) + 0.09 * sin(7 * s + i * 2), spot[1] * 0.5 + 0.07 * sin(6 * s + i))),
        { girth: R * 0.62 * k, first: 0.36, branches: max(3, round(sp.branches * 0.5)), reach: sp.reach * h * k * 0.52 });
    });
    default: return [one(trace(O, h * 1.2, (s) => tilt(wave(s), deep(s)), 0.86))];                         // 模様木
  }
}

const cache = new Map();
/** @returns {{ tubes, twigs, sites, spacing, bases }} */
export function skeletonOf(sp) {
  let made = cache.get(sp.code);
  if (!made) {
    if (cache.size > 80) cache.delete(cache.keys().next().value);
    cache.set(sp.code, made = build(sp));
  }
  return made;
}

function build(sp) {
  const tubes = [], pads = [], bases = [], trunks = trunksOf(sp);
  trunks.forEach((trunk, t) => {
    const { points, girth, first } = trunk, dirs = headings(points), last = points.length - 1, seed = sp.hash + t * 977;
    const radiusAt = (s) => girth * (0.9 * (1 - s) ** 0.82 + 0.075) * (1 + 0.12 * (pick(seed, round(s * 9), 3) - 0.5));
    const broom = Boolean(trunk.broom), blunt = broom ? 0.62 : 0;
    const radii = points.map((_, i) => lerp(radiusAt(i / last), girth * 0.8, blunt));
    tubes.push({ kind: 'trunk', points, radii, girth, seed, when: [0, 0.55] });
    bases.push({ point: points[0], girth });
    roots(tubes, points[0], girth, seed, trunks.length > 1 ? 4 : 7, sp.height * (trunk.hang || sp.style === 'bunjin' ? 0.125 : 0.21));
    if (broom) { fan(sp, tubes, pads, points[last], dirs[last], radii[last], seed); return; }

    const branch = (s, out, rise, long, thin, q) => {
      const i = round(s * last), H = dirs[i], from = points[i], r0 = min(radii[i] * 0.72, girth * 0.42, long * (trunk.blown || trunk.hang ? 0.055 : 0.075)) * thin;         // 短い枝は細い
      const d0 = unit(add(scale(out, cos(rise)), UP, sin(rise)));
      const id = seed + round(s * 1000) * 13, path = [from], n = 13;
      let d = unit(add(d0, H, 0.12));
      const clear = trunk.hang ? 0 : trunk.reach * 0.42;                                                   // 下枝も、土からは離れる
      for (let k = 0; k < n; k++) {
        const low = clear ? clamp((clear - path[k][1]) / clear) * 0.5 : 0;
        d = unit([d[0] + (pick(id, k, 1) - 0.5) * 0.44, d[1] + (pick(id, k, 2) - 0.5) * 0.3 + ((k < n * 0.7 ? lerp(0.02, -0.2, sp.drop) : 0.16) - d[1]) * 0.13 + low, d[2] + (pick(id, k, 3) - 0.5) * 0.44]);
        path.push(add(path[k], d, long / n));
      }
      const start = 0.12 + 0.42 * s;
      tubes.push({ kind: 'branch', points: path, radii: path.map((_, k) => r0 * lerp(1, 0.13, (k / n) ** 0.8)), seed: id, when: [start, start + 0.34] });
      const reach = sub(path[n], from), flat = unit([reach[0], 0, reach[2]]);
      const u = length([reach[0], 0, reach[2]]) > 1e-6 ? flat : [1, 0, 0], v = cross(UP, u);
      const a = long * 0.47, b = a * lerp(0.78, 1.06, pick(id, 9)) * (trunk.blown ? 0.62 : 1);
      const pad = { center: path[round(n * 0.66)], u, v, n: unit(add(UP, u, 0.1)), a, b, dome: b * sp.dome, stem: path.slice(3), thick: r0, when: [start, start + 0.34], of: n, seed: id };
      pads.push(pad);
    };

    const n = trunk.branches;
    for (let j = 0; j < n; j++) {
      const q = n > 1 ? j / (n - 1) : 0.5, s = clamp(lerp(first, 0.9, q ** 0.92) + (pick(seed, j, 11) - 0.5) * 0.05, 0.05, 0.94);
      const i = round(s * last), H = dirs[i], bow = sub(dirs[max(0, i - 4)], dirs[min(last, i + 4)]);   // 曲がりの外側。枝はそこから出る
      const jitter = (pick(seed, j, 12) - 0.5) * 0.9;
      let out;
      if (trunk.blown) out = [trunk.blown, 0, jitter * 1.1];
      else if (abs(H[1]) < 0.72) out = [[0, 0.1, 1], [0, 0.1, -1], [trunk.hang ? trunk.hang * 0.3 : 0, 1, 0.2]][j % 3];
      else { const a = [0, PI, -PI / 2, 0.55, PI - 0.5, -PI / 2 + 0.7, PI / 2.4][(j + (pick(seed, 13) < 0.5 ? 1 : 0)) % 7] + jitter; out = [cos(a), 0, sin(a)]; }
      out = unit(across(add(out, bow, trunk.blown ? 0 : 0.9), H));
      const rise = trunk.blown ? 0.1 - 0.3 * q : lerp(0.16, -0.62, sp.drop) * (1 - 0.75 * q) + 0.24 * q;
      branch(s, out, rise, trunk.reach * lerp(1, 0.34, q) * lerp(0.82, 1.18, pick(seed, j, 14)), 1, q);
    }
    if (trunk.hang) branch(0.2, unit([-trunk.hang * 0.35, 1, 0.1]), 0.7, trunk.reach * 0.8, 0.9, 0);          // 懸崖の頭

    // 樹冠
    const top = points[last], a = trunk.reach * (trunk.hang ? 0.34 : 0.4), u = unit([dirs[last][0] || 0.01, 0, dirs[last][2]]);
    const crown = { center: add(top, UP, -a * 0.2), u, v: cross(UP, u), n: unit(add(UP, dirs[last], trunk.hang ? 0.2 : 0.35)), a, b: a * 0.92, dome: a * max(0.62, sp.dome * 1.2), stem: points.slice(-10), thick: radii[last - 9], when: [0, 0.55], of: last, tip: true, seed: seed + 5 };
    pads.push(crown);
    if (sp.dead > 0.5) jins(sp, tubes, trunk, dirs, radii, seed);
  });

  // 芽の場所。葉棚の中心から外へ、1月から12月へと広がる。広い棚ほど出番が多い
  const total = pads.reduce((sum, p) => sum + p.a * p.b, 0), spacing = sqrt((total * PI) / YEAR_DAYS) * 1.12;
  for (const p of pads) Object.assign(p, { share: (p.a * p.b) / total, credit: 0, days: [] });
  for (let day = 0; day < YEAR_DAYS; day++) {
    let best = pads[0];
    for (const p of pads) { p.credit += p.share; if (p.credit > best.credit + 1e-12) best = p; }
    best.credit -= 1;
    best.days.push(day);
  }
  const sites = [], twigs = [];
  for (const pad of pads) ramify(pad, spacing, sites, twigs);
  return { tubes, twigs, sites, spacing, bases };
}

/** 葉棚の中の、k 番目の点。上はふっくら、下は浅く垂れた、平たいレンズの形にちらばる */
function spotIn(pad, k, count, spacing, salt) {
  const rho = min(1.05, sqrt((k + 0.5) / count)), theta = k * GOLDEN + pick(pad.seed, 7) * TAU, jag = (i) => pick(pad.seed, k, i, salt) - 0.5;
  const rim = lerp(0.84, 1.16, pick(pad.seed, round((((theta / TAU) % 1) + 1) * 9) % 9, 8));                // ふちを真円にしない
  const x = rho * cos(theta) * rim, y = rho * sin(theta) * rim, thick = 1 - min(1, rho) ** 2;
  const high = salt ? lerp(-0.2, 0.45, pick(pad.seed, k, 9, salt)) : pick(pad.seed, k, 9) < 0.34 ? lerp(-0.5, 0.05, pick(pad.seed, k, 10)) : lerp(0.45, 1, pick(pad.seed, k, 10));
  const point = add(add(add(pad.center, pad.u, x * pad.a + jag(1) * spacing * 0.7), pad.v, y * pad.b + jag(2) * spacing * 0.7), pad.n, high * thick * pad.dome - rho * rho * pad.dome * 0.12 + jag(3) * spacing * 0.5);
  if (!pad.hub) return { point, x, y, rho, high };
  const away = unit(sub(point, pad.hub)), up = unit([away[0], max(0.16, away[1]), away[2]]);                 // 箒立ち。中心から放射状に、横より下へは行かない
  const far = salt ? lerp(0.52, 0.84, pick(pad.seed, k, 11, salt)) : lerp(0.8, 1.04, clamp(high * 0.6 + 0.4));
  return { point: add(pad.hub, up, pad.far * far), x, y, rho, high };
}

/**
 * 枝分かれ。主枝から始めて、まだ届いていない点へ、近くて付け根からも遠回りにならない枝を1本ずつ伸ばす。
 * 前の枝の向きから大きく曲がる道と、まっすぐ上へ立つ道は避けるので、枝は外へ二股に分かれながら広がる。
 */
function ramify(pad, spacing, sites, twigs) {
  const { stem, days } = pad, count = days.length, inner = round(count * 0.55);
  const nodes = stem.map((point, i) => ({ point, dir: unit(sub(stem[min(stem.length - 1, i + 1)], stem[max(0, i - 1)])), path: (i / stem.length) * pad.a * 0.6, parent: null, load: 0, far: 0,
    born: lerp(pad.when[0], pad.when[1], (pad.of - stem.length + 1 + i) / pad.of) }));
  const open = [];
  for (let k = 0; k < inner; k++) open.push({ ...spotIn(pad, k, inner / 0.62, spacing, 1), day: -1 });          // 葉のない、支えの節
  for (let k = 0; k < count; k++) open.push({ ...spotIn(pad, k, count, spacing, 0), k, day: days[k] });
  for (const o of open) o.cost = Infinity;
  const offer = (node) => {
    const away = pad.hub && unit(sub(node.point, pad.hub));
    for (const o of open) {
      const d = sub(o.point, node.point), far = length(d) || 1e-9, straight = dot(d, node.dir) / far, steep = away ? max(0, 0.7 - dot(d, away) / far) : max(0, abs(d[1]) / far - (pad.tip ? 0.85 : 0.45));
      const cost = far * (1 + 0.75 * (1 - straight) + 1.6 * steep) + 0.32 * node.path + (o.day < 0 ? 0 : 0.35 * spacing);
      if (cost < o.cost) { o.cost = cost; o.from = node; }
    }
  };
  nodes.forEach(offer);
  const grown = [];
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[best].cost) best = i;
    const o = open.splice(best, 1)[0], { from } = o, to = sub(o.point, from.point), far = length(to), ahead = unit(to);
    const knee = add(from.point, unit(add(ahead, from.dir, 1.1 * clamp(dot(ahead, from.dir) + 0.25))), far * 0.42);   // 前の枝の続きに出て、ゆるく曲がる
    const node = { point: o.point, knee, dir: unit(sub(o.point, knee)), path: from.path + far, far: from.far + far, root: from.root ?? from, parent: from, load: 0, spot: o };
    grown.push(node);
    offer(node);
  }
  for (let i = grown.length - 1; i >= 0; i--) {                                                             // 先にある芽の数だけ太る
    const node = grown[i];
    if (node.spot.day >= 0) node.load++;
    if (node.load) node.parent.load += node.load;
  }
  const pace = grown.reduce((m, n) => min(m, (0.99 - n.root.born) / n.far), Infinity), fine = spacing * 0.042;   // どの枝も、親が届いてから伸び始め、1までに伸びきる
  const bornAt = (node) => (node.root ? node.root.born : node.born) + node.far * pace;
  for (const node of grown) {
    if (!node.load) continue;                                                                              // 先に芽のない枝は残さない
    const r = min(pad.thick * 0.62, fine * node.load ** 0.5);
    twigs.push({ line: [node.parent.point, node.knee, node.point], from: min(pad.thick * 0.7, r * 1.25), to: r * 0.86, when: [bornAt(node.parent), bornAt(node)] });
    const { day, x, y, rho, high, k } = node.spot;
    if (day < 0) continue;
    const outward = add(scale(pad.u, x), pad.v, y), jag = (i) => pick(pad.seed, k, i, 4) - 0.5;
    const normal = unit(add(add(scale(pad.n, high * 0.9 + 0.12), outward, 0.95), UP, 0.12));
    const way = unit(add(add(add(scale(node.dir, 0.85), normal, 0.5), UP, 0.2), [jag(4), jag(5), jag(6)], 0.4));    // 芽は、枝の伸びてきた向きの続きに出る
    const rest = unit([clamp(way[0], -0.72, 0.72), way[1], way[2]]);                                                // 東西へまっすぐ寝た芽には、風や光の跡が残らない
    sites[day] = { point: node.point, rest, normal, ref: unit(across(abs(rest[2]) < 0.75 ? [0, 0, 1] : [0, -1, 0], rest)), high: 1 - rho, lit: clamp(high * 0.6 + 0.5), day };
  }
}
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** 箒立ち。1点から扇のように分かれ、先が丸い樹冠をつくる */
function fan(sp, tubes, pads, top, heading, r0, seed) {
  const n = 9 + sp.branches, R = sp.height * lerp(0.46, 0.64, (sp.reach - 0.4) / 0.3);
  for (let j = 0; j < n; j++) {
    const polar = acos(1 - ((j + 0.5) / n) * 0.86), az = j * GOLDEN + pick(seed, 1) * TAU;
    const d = [sin(polar) * cos(az), cos(polar), sin(polar) * sin(az)], end = add(top, d, R * 0.7), path = [], id = seed + j * 31;
    const from = add(top, heading, -r0 * 1.6 * pick(id, 1)), knee = add(from, unit(add(d, UP, 0.9)), R * 0.42);
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, w = 0.05 * R * sin(t * PI);
      path.push(add(lerp3(lerp3(from, knee, t), lerp3(knee, end, t), t), [(pick(id, k, 2) - 0.5) * w, 0, (pick(id, k, 3) - 0.5) * w], 1.6));
    }
    const r = r0 * lerp(0.56, 0.36, j / n);
    tubes.push({ kind: 'branch', points: path, radii: path.map((_, k) => r * lerp(1, 0.16, (k / 12) ** 0.6)), seed: id, when: [0.5, 0.85] });
    const u = unit(across(abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1], d)), a = R * sqrt(2 / n) * 1.04;
    const pad = { center: end, u, v: cross(d, u), n: d, a, b: a, dome: a * 0.42, stem: path.slice(4), thick: r, when: [0.5, 0.85], of: 12, hub: top, far: R, seed: id };
    pads.push(pad);
  }
}

/** 根張り。土をつかむ根 */
function roots(tubes, base, girth, seed, count, room) {
  for (let j = 0; j < count; j++) {
    const az = (j / count) * TAU + (pick(seed, j, 31) - 0.5) * 0.7, long = min(room - girth * 0.42, girth * lerp(1.5, 2.7, pick(seed, j, 32))), points = [], radii = [];
    for (let k = 0; k <= 7; k++) {
      const t = k / 7, a = az + 0.35 * sin(t * 5 + j) * t, far = girth * 0.42 + long * t;
      points.push(add(base, [cos(a) * far, girth * (0.72 * (1 - t) ** 1.9 - 0.2 * t * t), sin(a) * far]));
      radii.push(girth * lerp(0.4, 0.07, t ** 0.7) * lerp(0.8, 1.15, pick(seed, j, 33)));
    }
    tubes.push({ kind: 'root', points, radii, seed: seed + j, when: [0.05, 0.4] });
  }
}

/** 神(じん)。枯れて白くさらされた枝 */
function jins(sp, tubes, trunk, dirs, radii, seed) {
  const last = trunk.points.length - 1, n = 1 + round((sp.dead - 0.5) * 5);
  for (let j = 0; j < n; j++) {
    const s = lerp(0.16, 0.7, (j + pick(seed, j, 41)) / n), i = round(s * last), a = pick(seed, j, 42) * TAU, H = dirs[i];
    let d = unit(add(unit(across([cos(a), 0.3, sin(a)], H)), UP, 0.35));
    const line = [trunk.points[i]], long = trunk.reach * lerp(0.28, 0.5, pick(seed, j, 43)), r = radii[i] * 0.4;
    for (let k = 0; k < 9; k++) {
      d = unit([d[0] + (pick(seed, j, k, 44) - 0.5) * 0.7, d[1] + (pick(seed, j, k, 45) - 0.4) * 0.6, d[2] + (pick(seed, j, k, 46) - 0.5) * 0.7]);
      line.push(add(line[k], d, long / 9));
    }
    tubes.push({ kind: 'jin', points: line, radii: line.map((_, k) => r * (1 - k / 9) ** 0.8 + 0.0008), seed: seed + j, when: [0.5, 0.8] });
  }
}
