// 葉。型紙(平らな葉)を、円弧の葉脈にそって曲げる。測るほうは、その逆をする。
import { add, sub, scale, unit, cross, dot, across, length, atan2, sin, cos, lerp } from './math.js';

/** 円弧の上の点と向き。bend は曲がる方向と角度(長さ)。t は 0〜1 */
export function arc(base, dir, bend, long, t) {
  const angle = length(bend);
  if (angle < 1e-7) return { point: add(base, dir, long * t), dir };
  const c = scale(bend, 1 / angle), a = angle * t;
  return {
    point: add(add(base, dir, (long * sin(a)) / angle), c, (long * (1 - cos(a))) / angle),
    dir: add(scale(dir, cos(a)), c, sin(a)),
  };
}

/** 葉の3点(付け根・まん中・先)から、向き・曲がり・長さを言い当てる */
export function measureArc(a, b, c) {
  const one = sub(b, a), two = sub(c, b), e = unit(one), off = across(two, e), quarter = atan2(length(off), dot(two, e)) / 2;
  const f = unit(off), dir = add(scale(e, cos(quarter)), f, -sin(quarter));
  return {
    dir, bend: scale(add(scale(f, cos(quarter)), e, sin(quarter)), quarter * 4),
    length: 2 * length(one) * (quarter < 1e-6 ? 1 : quarter / sin(quarter)),
  };
}

// 型紙の点は [横, 縦(0 付け根 〜 1 先), 高さ]。長さは葉の長さに対する割合。
// 最初の3点は必ず、葉脈の付け根・まん中・先。
const RIB = [[0, 0, 0], [0, 0.5, 0], [0, 1, 0]];

function needle(w) {
  const x = lerp(0.016, 0.042, w), z = -x * 0.5;
  return { points: [...RIB, [-x, 0, z], [x, 0, z], [-x, 0.55, z], [x, 0.55, z]], faces: [3, 0, 1, 3, 1, 5, 0, 4, 6, 0, 6, 1, 5, 1, 2, 1, 6, 2] };
}
function oval(w) {
  const x = lerp(0.16, 0.44, w), points = [...RIB, [0, 0.12, 0], [0, 0.28, 0], [0, 0.76, 0]], faces = [], spine = [0, 3, 4, 1, 5, 2];
  const wide = [0.04, 0.1, 0.72, 1, 0.72, 0];
  for (const s of [-1, 1]) {
    const edge = spine.slice(1, 5).map((i, k) => points.push([s * x * wide[k + 1], points[i][1], x * wide[k + 1] * 0.32]) - 1);
    const row = [0, ...edge, 2];
    for (let k = 0; k < 5; k++) {
      const quad = [spine[k], row[k], spine[k + 1], row[k + 1]];
      if (k > 0) faces.push(...(s < 0 ? [quad[0], quad[2], quad[1]] : [quad[0], quad[1], quad[2]]));
      if (k < 4) faces.push(...(s < 0 ? [quad[1], quad[2], quad[3]] : [quad[1], quad[3], quad[2]]));
    }
  }
  return { points, faces };
}
function maple(w) {
  const points = [...RIB, [0, 0.33, 0], [-0.012, 0, 0], [0.012, 0, 0]], faces = [4, 5, 3], thin = lerp(0.1, 0.2, w);
  for (const [angle, long] of [[0, 0.67], [-0.66, 0.6], [0.66, 0.6], [-1.3, 0.46], [1.3, 0.46], [-2.05, 0.26], [2.05, 0.26]]) {
    const d = [sin(angle), cos(angle)], p = (along, off) => [d[0] * along + d[1] * off, 0.33 + d[1] * along - d[0] * off, -0.1 * along * abs1(angle)];
    const l = points.push(p(long * 0.42, -long * thin)) - 1, r = points.push(p(long * 0.42, long * thin)) - 1;
    const tip = angle ? points.push(p(long, 0)) - 1 : 2;
    faces.push(3, r, l, l, r, tip);
  }
  return { points, faces };
}
const abs1 = (v) => Math.min(1, Math.abs(v));
function fan(w) {
  const open = lerp(0.8, 1.25, w), points = [...RIB, [0, 0.4, 0], [-0.014, 0, 0], [0.014, 0, 0]], faces = [4, 5, 3], rim = [];
  for (let i = -3; i <= 3; i++) {
    if (!i) { rim.push(2); continue; }
    const a = (i / 3) * open, r = [0, 0.6, 0.62, 0.54][Math.abs(i)] * (Math.abs(i) === 1 ? 0.97 : 1);
    rim.push(points.push([sin(a) * r, 0.4 + cos(a) * r, 0.05 * Math.abs(i)]) - 1);
  }
  for (let i = 0; i < 6; i++) faces.push(3, rim[i + 1], rim[i]);
  return { points, faces };
}
/** 真柏の、鱗のような葉が重なった小枝 */
function scaly(w) {
  const points = [...RIB], faces = [], fat = lerp(0.055, 0.1, w);
  const blade = (y, angle, long, lift) => {
    const d = [sin(angle), cos(angle)], first = points.length;
    points.push([d[1] * -fat, y + d[0] * fat, 0], [d[1] * fat, y - d[0] * fat, 0], [d[0] * long, y + d[1] * long, lift]);
    faces.push(first, first + 1, first + 2);
  };
  blade(0, 0, 0.62, 0.02);
  blade(0.42, 0, 0.58, 0.03);
  [[0.16, 0.95, 0.36], [0.36, 0.85, 0.34], [0.56, 0.75, 0.28]].forEach(([y, a, l], i) => { blade(y, a, l, 0.06); blade(y + 0.08, -a, l, i % 2 ? 0.08 : -0.03); });
  return { points, faces };
}

const SHAPES = { needle, short: needle, scale: scaly, oval, maple, fan };
/** その木の葉の型紙。同じ高さの点はまとめて曲げられるよう、縦の値の一覧を添える */
export function patternOf(leaf) {
  const { points, faces } = SHAPES[leaf.kind](leaf.width);
  const levels = [...new Set(points.map((p) => p[1]))];
  return { points, faces, levels, level: points.map((p) => levels.indexOf(p[1])), count: points.length };
}

/** 葉の面の向き(表) */
export const faceOf = (dir, side) => cross(dir, side);
