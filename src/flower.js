// 花と実。咲いた日の芽に付く。
import { sin, cos, PI, TAU, pick, lerp, add, scale, cross, unit, turn, grown, round, clamp, across, abs } from './math.js';
import { WEST } from './grow.js';
import { arc } from './leaf.js';

const any = (n) => unit(across(abs(n[1]) < 0.9 ? [0, 1, 0] : WEST, n));
const ROUND = { rise: 0.75, fall: 0.38 }, FLARED = { rise: 0.95, fall: 0.34 };

/** 花びら1枚。k は開きぐあい、cup は花の軸からの角度 */
function petal(out, at, axis, radial, size, aspect, form, cup, curl, tone) {
  const dir = unit(add(scale(axis, cos(cup)), radial, sin(cup)));
  const side = unit(cross(axis, radial)), bend = scale(cross(side, dir), curl);
  const peak = form.rise / (form.rise + form.fall), first = out.points.length, rows = 4;
  for (let i = 0; i <= rows; i++) {
    const b = i / rows;
    const h = i === rows ? size * aspect * 0.06 : (size * aspect * ((b / peak) ** form.rise * ((1 - b) / (1 - peak)) ** form.fall + 0.07)) / 2;
    const { point, dir: d } = arc(at, dir, bend, size, b), n = unit(cross(d, side));
    out.points.push(add(add(point, side, -h), n, h * 0.25), point, add(add(point, side, h), n, h * 0.25));
    out.normals.push(unit(add(n, side, 0.3)), n, unit(add(n, side, -0.3)));
    for (let v = 0; v < 3; v++) out.tint.push(['petal', b, tone]);
    if (i) {
      const p = first + i * 3;
      out.faces.push(p - 3, p - 2, p, p - 2, p + 1, p, p - 2, p - 1, p + 1, p - 1, p + 2, p + 1);
    }
  }
}

/** 丸いもの(花の芯、実)。squash でつぶす */
export function ball(out, at, axis, radius, squash, kind, rows = 4, around = 8) {
  const a = any(axis), b = cross(axis, a), first = out.points.length;
  for (let i = 0; i <= rows; i++) {
    const lat = (i / rows) * PI;
    for (let j = 0; j < around; j++) {
      const lon = (j / around) * TAU;
      const n = add(add(scale(a, sin(lat) * cos(lon)), b, sin(lat) * sin(lon)), axis, cos(lat));
      out.points.push(add(add(at, across(n, axis), radius), axis, cos(lat) * radius * squash));
      out.normals.push(unit(n));
      out.tint.push([kind, i / rows, 0]);
      if (i) {
        const p = first + i * around + j, q = first + i * around + ((j + 1) % around);
        out.faces.push(p - around, p, q - around, q - around, p, q);
      }
    }
  }
}

/** 花1つ。at は花の芯、axis は花の向き */
function face(out, form, at, axis, size, seed) {
  const a = turn(any(axis), axis, pick(seed, 8) * TAU);
  const layer = (count, cup, big, aspect, offset, curl, shape) => {
    for (let i = 0; i < count; i++) petal(out, at, axis, turn(a, axis, ((i + offset) / count) * TAU), size * big, aspect, shape, cup, curl, pick(seed, i, 7));
  };
  if (form === 'five') {
    layer(5, 1.2, 1, 0.92, 0, -0.35, ROUND);
    ball(out, at, axis, size * 0.17, 0.9, 'core', 2, 5);
  } else if (form === 'double') {
    layer(6, 1.25, 1, 0.9, 0, -0.3, ROUND);
    layer(5, 0.8, 0.76, 0.9, 0.5, -0.5, ROUND);
    ball(out, at, axis, size * 0.16, 0.9, 'core', 2, 5);
  } else {
    layer(5, 0.7, 1.05, 0.86, 0, 0.8, FLARED);
    ball(out, add(at, axis, size * 0.35), axis, size * 0.08, 3, 'core', 2, 4);
  }
}

/** @returns {{points, normals, tint, faces}} */
export function flowerShape(sp, spacing, { index, shoot, richness }) {
  const f = sp.flower, seed = sp.hash ^ Math.imul(index + 1, 7919), out = { points: [], normals: [], tint: [], faces: [] };
  const { tip, heading, age, day } = shoot, open = grown(age, 3), size = spacing * f.size * lerp(0.9, 1.15, richness) * open;
  const ripe = f.fruit && pick(seed, 1) < 0.42 ? clamp((age - 60) / 40) : 0;              // 咲いて2か月で実になりはじめる
  if (ripe > 0) {
    const down = unit(add(scale(heading, 0.55), [0, -1, 0])), r = spacing * f.fruit * 1.5 * lerp(0.35, 1, ripe);
    ball(out, add(add(tip, heading, spacing * 0.2), down, r * 1.7), down, r, lerp(0.88, 1.1, pick(sp.hash, 5)), 'fruit', 6, 10);
    return out;
  }
  if (f.form === 'raceme') {                                                               // 藤。房になって垂れる
    if (pick(seed, 2) > 0.34) return out;
    const from = unit(add(across(heading, [0, 1, 0]), [0, -0.15, 0])), long = spacing * lerp(3.4, 5.4, pick(seed, 3)) * open;
    const bend = add(scale(across([0, -1, 0], from), 1.35), across(WEST, from), day.wind * 0.5);
    for (let i = 0; i < 26; i++) {
      const b = i / 25, at = arc(tip, from, bend, long, lerp(0.16, 1, b)), way = unit(add(turn(any(at.dir), at.dir, i * 2.39996), at.dir, 0.35));
      const wide = size * lerp(0.62, 0.16, b ** 1.3), first = any(way);
      for (const s of [-1, 1]) petal(out, add(at.point, way, wide * 0.5), way, scale(first, s), wide, 1.05, ROUND, 0.95, 0.3, 1 - b);
    }
    return out;
  }
  const count = f.form === 'trumpet' ? 1 + round(f.bloom + pick(seed, 4) * 0.8) : 1 + round(f.bloom * 2 + pick(seed, 4)), side = any(heading);
  for (let i = 0; i < count; i++) {
    const lean = count > 1 ? lerp(0.5, 0.95, pick(seed, i, 5)) : 0.2, way = unit(add(scale(heading, cos(lean)), turn(side, heading, (i / count) * TAU + pick(seed, 6) * TAU), sin(lean)));
    face(out, f.form, add(tip, way, spacing * lerp(0.42, 0.72, pick(seed, i, 9))), way, size * lerp(0.82, 1.1, pick(seed, i, 10)), seed + i * 101);
  }
  return out;
}
