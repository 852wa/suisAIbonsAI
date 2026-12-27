// 色。見た目の明るさがそろう OKLCH で決めてから、画面の色に直す。
import { cos, sin, PI, clamp, lerp, pick, grown } from './math.js';

/** L 0〜1、C 0〜0.3、h 度 → [r, g, b] 0〜255 */
export function oklch(L, C, h) {
  const a = C * cos((h * PI) / 180), b = C * sin((h * PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => 255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// 幹肌 [明るさ, 鮮やかさ, 色相, 荒れ]
const BARK = { needle: [0.41, 0.03, 48, 1], short: [0.47, 0.028, 62, 0.8], scale: [0.45, 0.062, 42, 0.65], oval: [0.52, 0.026, 72, 0.35], maple: [0.55, 0.03, 88, 0.28], fan: [0.54, 0.03, 80, 0.55] };
// 鉢の土と釉薬。前の3つは釉をかけない焼き締め(朱泥・紫泥・烏泥)。あとは瑠璃・白・青磁・黄瀬戸・織部・均窯・海鼠
const GLAZE = [[0.47, 0.085, 38, 0], [0.38, 0.045, 25, 0], [0.33, 0.012, 60, 0], [0.4, 0.12, 258, 1], [0.92, 0.014, 95, 1], [0.76, 0.045, 165, 1], [0.74, 0.085, 85, 1], [0.48, 0.07, 160, 1], [0.6, 0.06, 285, 1], [0.5, 0.06, 235, 1]];

/** その木の色見本 */
export function palette(sp) {
  const { kind, hue, tone, autumn } = sp.leaf, f = sp.flower, conifer = kind === 'needle' || kind === 'short' || kind === 'scale';
  const h = conifer ? lerp(128, 153, hue) : lerp(116, 142, hue);
  const leaf = oklch(conifer ? lerp(0.4, 0.54, tone) : lerp(0.46, 0.66, tone), conifer ? lerp(0.1, 0.075, hue) : lerp(0.115, 0.14, tone), h);
  const [bl, bc, bh, rough] = BARK[kind], dark = f.bloom > 0.4 ? 0.86 : 1;
  const [gl, gc, gh, gloss] = GLAZE[sp.glaze];
  const petalHue = 268 + f.hue * 190;                                       // 青紫 → 紫 → 桃 → 赤 → 橙 → 黄
  return {
    leaf, rough: rough * lerp(0.5, 1.15, sp.age),
    young: mix(leaf, oklch(0.76, 0.15, 118), 0.42),
    autumn: kind === 'fan' ? oklch(0.82, 0.165, 92) : oklch(lerp(0.58, 0.47, pick(sp.hash, 47)), 0.185, lerp(38, 24, pick(sp.hash, 46))),
    gold: oklch(0.76, 0.15, 84), turns: autumn < 0.08 ? 0 : autumn, winter: oklch(0.46, 0.06, 88),
    shoot: mix(leaf, oklch(0.5, 0.06, 80), 0.5),
    bark: oklch(bl * dark, bc, bh), groove: oklch(bl * dark * 0.52, bc * 0.9, bh - 8), twig: oklch(bl * 0.86 * dark, bc, bh + 6),
    bleached: oklch(0.87, 0.022, 82), bleachedGroove: oklch(0.63, 0.03, 70),
    petal: oklch(lerp(0.965, 0.62, f.tone), lerp(0.018, 0.2, f.tone), petalHue),
    throat: oklch(lerp(0.93, 0.5, f.tone), lerp(0.055, 0.19, f.tone), petalHue - 12),
    core: f.form === 'raceme' ? oklch(0.95, 0.05, 100) : oklch(0.84, 0.15, 90),
    fruit: oklch(lerp(0.52, 0.68, pick(sp.hash, 44)), 0.19, lerp(27, 58, pick(sp.hash, 45))),
    glaze: oklch(gl, gc, gh), rim: oklch(gl * (gloss ? 0.86 : 0.93), gc * 0.9, gloss ? gh - 10 : gh), gloss,
    moss: oklch(0.52, 0.11, 126), soil: oklch(0.36, 0.035, 62),
    wood: oklch(0.31, 0.045, 45),
  };
}

/** その日の葉の色。寒い日の葉は色づき、出たばかりの葉は淡い */
export function leafColor(colors, shoot, i) {
  const cold = clamp((0.64 - shoot.day.warm) * 2.7) * clamp(colors.turns * 1.25), young = (1 - grown(shoot.age, 14)) * 0.9;
  const turned = colors.turns ? (cold < 0.45 ? mix(colors.leaf, colors.gold, cold / 0.45) : mix(colors.gold, colors.autumn, (cold - 0.45) / 0.55))   // 緑 → 黄 → 紅
    : mix(colors.leaf, colors.winter, clamp((0.45 - shoot.day.warm) * 3) * 0.3);
  const light = lerp(0.84, 1.14, pick(shoot.index, i, 17));
  return mix(turned, colors.young, young).map((v) => v * light);
}
