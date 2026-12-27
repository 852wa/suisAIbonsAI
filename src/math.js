// 小さな数学の道具。どの関数も、同じ入力なら必ず同じ値を返す。
export const { PI, sin, cos, exp, sqrt, abs, min, max, hypot, atan2, acos, round, floor } = Math;
export const TAU = PI * 2;
export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** 0 から 1 へ近づく成長。pace は 6割ほど育つまでの日数 */
export const grown = (age, pace) => (age <= 0 ? 0 : 1 - exp(-age / pace));

/** 整数いくつかから 0〜1 の数を1つ作る。順番に引く乱数ではないので、途中に部品が増えても他が変わらない */
export function pick(...keys) {
  let h = 0x9e3779b9;
  for (const key of keys) {
    h = Math.imul(h ^ (key | 0), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
    h ^= h >>> 13;
  }
  return (h >>> 0) / 4294967296;
}

// --- 3次元のベクトル -------------------------------------------------------
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a のうち、単位ベクトル n に垂直な成分 */
export const across = (a, n) => add(a, n, -dot(a, n));
/** 単位ベクトル k のまわりに a を回す */
export function turn(a, k, angle) {
  const c = cos(angle), s = sin(angle), d = dot(k, a) * (1 - c), x = cross(k, a);
  return [a[0] * c + x[0] * s + k[0] * d, a[1] * c + x[1] * s + k[1] * d, a[2] * c + x[2] * s + k[2] * d];
}
/** from を to へ向ける最小の回転で a を運ぶ(枝が曲がっても、葉の付く向きがねじれない) */
export function carry(a, from, to) {
  const axis = cross(from, to), s = length(axis);
  return s < 1e-9 ? a : turn(a, scale(axis, 1 / s), atan2(s, dot(from, to)));
}
