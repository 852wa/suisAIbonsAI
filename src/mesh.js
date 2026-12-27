// 体を、画面と3Dデータの両方で使う三角形の集まりにする。
import { add, scale, sub, unit, across, cross, cos, sin, exp, abs, TAU, clamp, carry, lerp, pick, floor, max, min, length, turn } from './math.js';
import { WEST } from './grow.js';
import { arc, patternOf } from './leaf.js';
import { flowerShape } from './flower.js';
import { buildPot, buildStand, potPlan } from './pot.js';
import { palette, leafColor, mix } from './color.js';

export const RING = 3;                       // 芽の軸の輪を作る点の数
const MARK = [34, 34, 34];
/** 色の4つめは材質。葉と花は光を透かし、あとは表面の荒れ方とつやが変わる(stage.js) */
export const MATERIAL = { bark: 10, moss: 20, clay: 30, wood: 40, bare: 50, glaze: 60, stem: 70, fruit: 80, petal: 220, leaf: 255 };

class Builder {
  constructor() {
    this.count = this.faces = 0;
    this.position = new Float32Array(3 << 16);
    this.normal = new Float32Array(3 << 16);
    this.color = new Uint8Array(4 << 16);
    this.brush = new Uint8Array(4 << 16);
    this.index = new Uint32Array(3 << 17);
    this.stroke = [70, 0, 128, 128];         // 筆: ぬれ具合、どの面か、まわり、付け根から先。絵にするときだけ使い、3Dデータには書かない
  }
  room() {
    if (this.count * 3 + 3 <= this.position.length) return;
    for (const key of ['position', 'normal', 'color', 'brush']) {
      const wider = new this[key].constructor(this[key].length * 2);
      wider.set(this[key]);
      this[key] = wider;
    }
  }
  vertex(p, n, c, material) {
    this.room();
    const i = this.count++, j = i * 3, k = i * 4;
    this.position[j] = p[0]; this.position[j + 1] = p[1]; this.position[j + 2] = p[2];
    this.normal[j] = n[0]; this.normal[j + 1] = n[1]; this.normal[j + 2] = n[2];
    this.color[k] = min(255, c[0]); this.color[k + 1] = min(255, c[1]); this.color[k + 2] = min(255, c[2]); this.color[k + 3] = material;
    this.brush.set(this.stroke, k);
  }
  face(list, offset) {
    if (this.faces + list.length > this.index.length) {
      const wider = new Uint32Array(this.index.length * 2);
      wider.set(this.index);
      this.index = wider;
    }
    for (let i = 0; i < list.length; i++) this.index[this.faces++] = list[i] + offset;
  }
  shift(from, by) { for (let i = from; i < this.count; i++) for (let a = 0; a < 3; a++) this.position[i * 3 + a] += by[a]; }
}

/** 格子の乱数をなめらかにつないだ雑音。x は wrap で一周する */
function rough(x, y, seed, wrap) {
  const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const at = (a, b) => pick(seed, ((a % wrap) + wrap) % wrap, b);
  return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
}

const SIDES = { trunk: 24, branch: 8, root: 9, jin: 7 };
/** 幹・根・枝・神。grown01 は伸びぐあい */
function tube(b, t, sp, colors, grown01) {
  const last = t.points.length - 1, reach = last * grown01;
  if (reach <= 0.02) return;
  const sides = SIDES[t.kind], trunk = t.kind === 'trunk', jin = t.kind === 'jin', rings = Math.ceil(reach);
  const point = (k) => { const i = min(last - 1, floor(k)); return add(t.points[i], sub(t.points[i + 1], t.points[i]), k - i); };
  let before = unit(sub(t.points[1], t.points[0])), side = unit(across(abs(before[0]) < 0.9 ? WEST : [0, 0, 1], before)), along = 0;
  const owner = 1 + (t.seed & 127);
  const shari = trunk && sp.dead > 0.42 ? clamp((sp.dead - 0.42) * 1.6) : 0, twist = (pick(t.seed, 51) - 0.5) * 9, open = pick(t.seed, 52) * TAU;
  for (let i = 0; i <= rings; i++) {
    const k = min(i, reach), buried = trunk && !i, p = add(point(k), [0, -1, 0], buried ? t.girth * 0.7 : 0);                 // 根元は土の中から
    const heading = buried ? [0, 1, 0] : unit(sub(point(min(last, k + 0.6)), point(max(0, k - 0.6))));
    side = unit(across(carry(side, before, heading), heading));
    before = heading;
    if (i) along += length(sub(p, point(max(0, k - 1))));
    const up = cross(side, heading), s = k / last;
    const r = lerp(t.radii[min(last, floor(k))], t.radii[min(last, floor(k) + 1)], k % 1) * lerp(0.35, 1, grown01) * (grown01 < 1 ? min(1, 0.12 + (reach - k) * 0.5) : 1);
    for (let v = 0; v <= sides; v++) {
      const a = (v / sides) * TAU, n = add(scale(side, cos(a)), up, sin(a));
      const ridge = trunk ? rough((v / sides) * 12, along / max(0.02, t.girth) * 2.2, t.seed, 12) : pick(t.seed, v % sides, i, 53);
      const flare = trunk ? 0.85 * exp(-along / (t.girth * 1.15)) * (0.62 + 0.38 * sin(a * 3 + t.seed)) : 0;
      let tone = mix(colors.groove, r < 0.007 ? colors.twig : colors.bark, 0.25 + 0.85 * ridge), swell = 1 + flare + (ridge - 0.5) * 0.3 * colors.rough * (trunk ? 1 : 0.5), material = MATERIAL.bark;
      if (jin) { tone = mix(colors.bleachedGroove, colors.bleached, ridge); material = MATERIAL.bare; }
      if (shari) {                                                                        // 舎利。幹をねじれながら走る、白い木地
        const gap = abs(((((a - open - twist * s) % TAU) + TAU * 1.5) % TAU) - TAU / 2), wide = shari * lerp(0.55, 1.35, rough(3, s * 6, t.seed + 9, 99)) * (s > 0.94 ? 0 : 1);
        const bare = clamp((wide - gap) * 5);
        if (bare > 0.5) material = MATERIAL.bare;
        tone = mix(tone, mix(colors.bleachedGroove, colors.bleached, ridge), bare);
        swell -= bare * 0.13;
      }
      b.stroke = [84, owner, (v / sides) * 255, s * 255];
      b.vertex(add(p, n, r * swell), unit(add(n, heading, trunk ? flare * 0.7 : 0)), tone, material);
    }
    if (i) { const f = [], w = sides + 1; for (let v = 0; v < sides; v++) f.push(v - w, v, v - w + 1, v - w + 1, v, v + 1); b.face(f, b.count - w); }
  }
}

/** 枝分かれした先の細い枝 */
function twig(b, { line, from, to }, tone, grown01) {
  const w = 4;
  b.stroke = [64, 1, 128, 128];
  for (let i = 0; i <= 4; i++) {
    const t = (i / 4) * grown01, u = 1 - t, p = [0, 1, 2].map((a) => u * u * line[0][a] + 2 * u * t * line[1][a] + t * t * line[2][a]);
    const d = unit(add(scale(sub(line[1], line[0]), u), sub(line[2], line[1]), t)), side = unit(across(abs(d[0]) < 0.9 ? WEST : [0, 0, 1], d)), up = cross(side, d);
    for (let v = 0; v < w; v++) { const a = (v / w) * TAU, n = add(scale(side, cos(a)), up, sin(a)); b.vertex(add(p, n, lerp(from, to, t) * lerp(0.4, 1, grown01)), n, tone, MATERIAL.bark); }
    if (i) { const f = []; for (let v = 0; v < w; v++) { const x = (v + 1) % w; f.push(v - w, v, x - w, x - w, v, x); } b.face(f, b.count - w); }
  }
}

/** 芽1つ。軸の輪2つと、葉 */
function shootMesh(b, sp, pattern, colors, shoot, thick, marked, wet) {
  b.stroke = [wet, 1, 128, 0];
  const { site, heading, tip } = shoot, ref = unit(across(site.ref, heading)), first = b.count, tone = marked ? MARK : colors.shoot;
  for (const [at, r] of [[site.point, thick], [tip, thick * 0.6]]) {
    for (let v = 0; v < RING; v++) { const n = turn(ref, heading, (v / RING) * TAU); b.vertex(add(at, n, r), n, tone, MATERIAL.stem); }
  }
  b.face([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5, 2, 5, 0, 0, 5, 3], first);
  const { points, faces, levels, level, count } = pattern, shade = lerp(0.6, 1.05, site.lit);
  shoot.leaves.forEach((leaf, i) => {
    const angle = length(leaf.bend), axis = angle > 1e-7 ? unit(cross(leaf.dir, leaf.bend)) : null, from = b.count;
    const rows = levels.map((y) => {
      const { point, dir } = arc(leaf.base, leaf.dir, leaf.bend, leaf.length, y), side = axis ? turn(leaf.side, axis, angle * y) : leaf.side, up = cross(dir, side);
      return { point, side, up, soft: unit(add(scale(up, 0.55), site.normal, 0.75)), light: shade * lerp(0.62, 1.06, y ** 0.7) };
    });
    const base = marked ? MARK : leafColor(colors, shoot, i), long = leaf.length, owner = 128 + ((shoot.index * 47 + i * 29) & 127);
    for (let k = 0; k < count; k++) {
      b.stroke = [wet, owner, 128 + 127 * clamp(points[k][0] * 2.4, -1, 1), levels[level[k]] * 255];
      const row = rows[level[k]], x = points[k][0] * long, z = points[k][2] * long, l = marked ? 1 : row.light;
      b.vertex([row.point[0] + row.side[0] * x + row.up[0] * z, row.point[1] + row.side[1] * x + row.up[1] * z, row.point[2] + row.side[2] * x + row.up[2] * z], row.soft, [base[0] * l, base[1] * l, base[2] * l], MATERIAL.leaf);
    }
    b.face(faces, from);
  });
}

/** @returns {{position, normal, color, brush, index, parts, marked, bounds}} brush は絵に描くときの筆の情報(3Dデータには入れない) */
export function buildMesh(body, { mark = -1 } = {}) {
  const b = new Builder(), sp = body.species, colors = palette(sp), { skeleton } = body, pattern = patternOf(sp.leaf), parts = {};
  let marked = null;                         // 選んだ芽が、面の並びのどこにあるか
  const part = (name, make) => {
    const from = [b.count, b.faces];
    make();
    parts[name] = { vertex: from[0], vertices: b.count - from[0], index: from[1], indices: b.faces - from[1] };
  };
  const thick = skeleton.spacing * 0.055;

  const wetOf = ({ index }) => 255 * clamp(0.16 + 0.95 * body.days[index].rain);          // 雨の日に出た葉ほど、よくにじむ
  part('wood', () => {
    for (const t of skeleton.tubes) tube(b, t, sp, colors, clamp((body.birth - t.when[0]) / (t.when[1] - t.when[0])));
    for (const t of skeleton.twigs) { const g = clamp((body.birth - t.when[0]) / (t.when[1] - t.when[0])); if (g > 0) twig(b, t, colors.twig, g); }
  });
  part('leaf', () => {
    for (const shoot of body.shoots) {
      const from = b.faces;
      shootMesh(b, sp, pattern, colors, shoot, thick * 0.8, shoot.index === mark, wetOf(shoot));
      if (shoot.index === mark) marked = [from, b.faces - from];
    }
  });
  part('flower', () => {
    const tone = ([kind, t, roll]) => {
      if (kind === 'petal') return mix(colors.throat, colors.petal, clamp(t * 1.9 + 0.05)).map((v) => v * (0.94 + 0.1 * roll));
      return kind === 'fruit' ? mix(colors.fruit, [255, 225, 160], 0.2 * t) : colors.core;
    };
    for (const flower of body.flowers) {
      const shape = flowerShape(sp, skeleton.spacing, flower), from = b.count;
      const wet = wetOf(flower.shoot);
      shape.points.forEach((p, i) => {
        const [kind, t] = shape.tint[i];
        b.stroke = [wet, 128 + ((flower.index * 53 + 17) & 127), 128, clamp(t) * 255];
        b.vertex(p, shape.normals[i], tone(shape.tint[i]), kind === 'petal' ? MATERIAL.petal : MATERIAL.fruit);
      });
      b.face(shape.faces, from);
    }
  });

  const whole = extent(skeleton);
  const plan = potPlan(sp, skeleton, whole.hi[0] - whole.lo[0]);
  let top = 0;
  b.stroke = [46, 40, 128, 128];
  part('pot', () => { top = buildPot(b, plan, colors, skeleton.bases, sp.hash); });
  b.stroke = [34, 80, 128, 128];
  part('stand', () => buildStand(b, plan, colors, top, whole.lo[1]));
  const position = b.position.subarray(0, b.count * 3);
  return {
    position, normal: b.normal.subarray(0, b.count * 3), color: b.color.subarray(0, b.count * 4), brush: b.brush.subarray(0, b.count * 4), index: b.index.subarray(0, b.faces),
    parts, marked, bounds: boundsOf(position),
  };
}

/** 1年ぶんの芽が占める広さ。育っている途中でも鉢の大きさが変わらないように、骨格から測る */
function extent({ sites }) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { point } of sites) for (let a = 0; a < 3; a++) { lo[a] = min(lo[a], point[a]); hi[a] = max(hi[a], point[a]); }
  return { lo, hi };
}
function boundsOf(p) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < lo[a]) lo[a] = p[i]; if (p[i] > hi[a]) hi[a] = p[i]; }
  return { lo, hi };
}
