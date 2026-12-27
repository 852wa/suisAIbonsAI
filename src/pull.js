// 曲げる: 葉を手で動かすと、そうなるはずだった過去へ書き換わる。
import { sub, scale, length, unit, across, dot, atan2, sin } from './math.js';
import { makeDay } from './day.js';
import { freshMemory, remember, dayFrom } from './grow.js';
import { skeletonOf } from './skeleton.js';

/** 芽のいちばん外の葉の先を target へ引く。葉の長さが雨に、曲がりが風になる */
export function pullLeaf(sp, days, shoot, target) {
  const { base, dir } = shoot.leaves[0], chord = sub(target, base), straight = length(chord), { index, site } = shoot;
  if (straight < 1e-4) return days;
  const off = across(chord, dir), angle = Math.min(2.6, 2 * atan2(length(off), dot(chord, dir)));    // 弧の弦は、曲がりの半分だけ傾く
  let memory = freshMemory();
  for (let i = 0; i < index; i++) memory = remember(memory, days[i]);
  const { wind, rain } = dayFrom(sp, skeletonOf(sp).spacing, site, {
    stem: sub(base, site.point),
    leaf: { dir, bend: scale(unit(off), angle), length: angle < 1e-6 ? straight : (straight * angle) / 2 / sin(angle / 2) },
  }, memory, days.length - index);
  return days.map((day, i) => (i === index ? makeDay({ ...day, wind, rain }) : day));
}
