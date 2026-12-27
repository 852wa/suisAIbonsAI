// 育てる: 生まれつき × 日々 → 体。画面も時計も知らない、ただの関数。
//
// 1日に芽が1つ。1日の5つの値は、芽の5か所に1つずつ残る。読む側(read.js)も同じ表を使う。
//   光の量   → 芽の長さ       暗い日ほど長く伸びる(徒長)
//   光の側   → 芽の傾き       光の来たほうへ傾く(光屈性)
//   雨       → 葉の長さ       降るほど大きい
//   風       → 葉のなびき     風下へ曲がる。芽は短くなる(接触形態形成)
//   暖かさ   → 葉の開き       寒いほど閉じる(温度による就眠運動)
import { clamp, grown, abs, add, dot, scale, turn, cross, across, unit, sin, cos, atan2, length, pick, lerp } from './math.js';
import { skeletonOf } from './skeleton.js';

/** 東から西へ。日の動く向きで、風の吹く向きでもある */
export const WEST = Object.freeze([1, 0, 0]);
const GOLDEN = 2.399963;
const LEAN = 0.62, STRETCH = 1.5, WIND_BEND = 1.3, WIND_SHORTENS = 0.3, DRY = 0.5, WET = 0.66, SHUT = 0.3;

/** 木の内側に残る過去。昨日までの日々だけで決まる */
export const freshMemory = () => ({ vigor: 0.5, soil: 0.25 });
export const remember = (m, day) => ({
  vigor: m.vigor * 0.93 + 0.07 * clamp(day.sun * 1.25),              // 光で作った蓄え
  soil: clamp(m.soil * 0.88 + day.rain * 0.2),                       // 土に残る水
});

const stemScale = (spacing, wind, age) => spacing * 0.34 * (1 - WIND_SHORTENS * abs(wind)) * grown(age, 2);
const leafScale = (sp, spacing, m, age) => spacing * sp.leaf.long * (0.8 + 0.36 * m.vigor) * grown(age, 4);
const openScale = (sp, age) => sp.leaf.open * (0.4 + 0.6 * grown(age, 9));
const pullOf = (sun) => LEAN * (0.45 + 0.55 * sun);

/** 葉1枚の向き。i 番目ほど内側に立つ。0番目がいちばん外で、読み取りに使う */
export function leafFrame(sp, heading, ref, i, open) {
  const out = turn(unit(across(ref, heading)), heading, i * GOLDEN), a = open * (1 - (0.72 * i) / sp.leaf.count);
  return {
    dir: add(scale(heading, cos(a)), out, sin(a)),
    down: add(scale(out, cos(a)), heading, -sin(a)),                  // もっと開く向き
    side: cross(out, heading),
  };
}
const bendOf = (sp, wind, frame) => add(scale(frame.down, sp.leaf.droop), across(WEST, frame.dir), WIND_BEND * wind);

/** 日 → 芽 */
function shootOf(sp, spacing, site, day, index, memory, age) {
  const heading = unit(add(site.rest, WEST, pullOf(day.sun) * day.side));
  const tip = add(site.point, heading, stemScale(spacing, day.wind, age) * (1 + STRETCH * (1 - day.sun)));
  const open = openScale(sp, age) * lerp(SHUT, 1, day.warm);
  const long = leafScale(sp, spacing, memory, age) * (DRY + WET * (0.68 * day.rain + 0.32 * memory.soil));
  const leaves = Array.from({ length: sp.leaf.count }, (_, i) => {
    const frame = leafFrame(sp, heading, site.ref, i, open);
    return { base: tip, ...frame, bend: bendOf(sp, day.wind, frame), length: i ? long * lerp(0.74, 1.04, pick(sp.hash, index, i)) : long };
  });
  return { index, site, day, age, soil: memory.soil, heading, tip, leaves };
}

/** 芽 → 日。measured は { stem(芽の軸), leaf: measureArc() } */
export function dayFrom(sp, spacing, site, { stem, leaf }, memory, age) {
  const heading = unit(stem), open = atan2(length(across(leaf.dir, heading)), dot(leaf.dir, heading));
  const { down } = leafFrame(sp, heading, site.ref, 0, open), sway = across(WEST, leaf.dir);
  const wind = clamp(dot(add(leaf.bend, down, -sp.leaf.droop), sway) / (WIND_BEND * dot(sway, sway)), -1, 1);
  const sun = clamp(1 - (length(stem) / stemScale(spacing, wind, age) - 1) / STRETCH);
  const rest = across(site.rest, heading), west = across(WEST, heading);     // rest + a·WEST が heading と平行になる a
  return {
    sun, wind,
    side: clamp(-dot(rest, west) / dot(west, west) / pullOf(sun), -1, 1),
    rain: clamp(((leaf.length / leafScale(sp, spacing, memory, age) - DRY) / WET - 0.32 * memory.soil) / 0.68),
    warm: clamp((open / openScale(sp, age) - SHUT) / (1 - SHUT)),
  };
}

// 花。寒さがたまると花芽が目を覚まし、そのあとの暖かさで咲く(春化)。冬を知らない木は咲かない。
const COLD = 0.46, CHILL = 2.4, HEAT = 1.2;
const freshBuds = () => ({ chill: 0, heat: 0, left: 0, richness: 0, open: false });
function stepBuds(sp, b, day) {
  if (b.left > 0) return { ...b, left: b.left - 1, open: day.sun > 0.24 };
  const chill = b.chill + Math.max(0, COLD - day.warm) * 1.6;
  if (chill < CHILL) return { ...b, chill, open: false };
  const heat = b.heat + Math.max(0, day.warm - COLD);
  if (heat < HEAT) return { ...b, chill, heat, open: false };
  const richness = clamp(chill / (CHILL * 4), 0.35, 1);               // 冬が長いほど、花は長く咲く
  return { chill: 0, heat: 0, left: Math.round(lerp(40, 230, sp.flower.bloom) * lerp(0.75, 1.1, richness)), richness, open: false };
}

/**
 * @param sp     express()
 * @param days   日の並び
 * @param now    何日目まで育てるか。小数でもよい。省くと最後まで
 * @param birth  骨格の育ちぐあい 0〜1。生まれる場面のための値
 */
export function grow(sp, days, now = days.length, birth = 1) {
  const count = Math.min(days.length, Math.ceil(now)), skeleton = skeletonOf(sp);
  const shoots = [], flowers = [];
  let memory = freshMemory(), buds = freshBuds();
  for (let i = 0; i < count; i++) {
    const day = days[i], shoot = shootOf(sp, skeleton.spacing, skeleton.sites[i], day, i, memory, now - i);
    shoots.push(shoot);
    if (sp.flower.bloom) {
      buds = stepBuds(sp, buds, day);
      if (buds.open) flowers.push({ index: i, shoot, richness: buds.richness });
    }
    memory = remember(memory, day);
  }
  return { species: sp, now, birth, count, skeleton, shoots, flowers, days };
}
