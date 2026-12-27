// 生まれつき。24個の遺伝子(0〜1)が、日々では変わらない性質を決める。
// 24文字の符号にすれば、そのまま人に渡せる。
import { pick, lerp, clamp, floor, round } from './math.js';

/** [名前, 組] */
export const GENES = [
  ['form', 'wood'], ['height', 'wood'], ['age', 'wood'], ['curve', 'wood'], ['turns', 'wood'], ['branches', 'wood'], ['reach', 'wood'], ['drop', 'wood'], ['pads', 'wood'], ['dead', 'wood'],
  ['foliage', 'leaf'], ['leafSize', 'leaf'], ['leafWidth', 'leaf'], ['leafHue', 'leaf'], ['leafTone', 'leaf'], ['autumn', 'leaf'],
  ['flower', 'flower'], ['bloom', 'flower'], ['flowerSize', 'flower'], ['flowerHue', 'flower'], ['flowerTone', 'flower'], ['fruit', 'flower'],
  ['pot', 'pot'], ['glaze', 'pot'],
];
export const GENE_INDEX = Object.fromEntries(GENES.map(([name], i) => [name, i]));

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const step = (v) => round(clamp(v) * 63) / 63;                 // 符号で表せる64段にそろえる
export const encode = (genes) => genes.map((v) => LETTERS[round(v * 63)]).join('');
export function decode(code) {
  if (typeof code !== 'string' || code.length !== GENES.length) return null;
  const genes = [...code].map((c) => LETTERS.indexOf(c) / 63);
  return genes.some((v) => v < 0) ? null : genes;
}

/** 樹形。盆栽の伝統的な型 */
export const STYLES = ['chokkan', 'moyogi', 'shakan', 'bankan', 'sokan', 'kabudachi', 'hokidachi', 'bunjin', 'fukinagashi', 'hankengai', 'kengai', 'yoseue'];
export const FOLIAGE = ['needle', 'short', 'scale', 'oval', 'maple', 'fan'];
export const FLOWERS = ['five', 'double', 'trumpet', 'raceme'];
export const POTS = ['rect', 'oval', 'round', 'hexagon'];
export const GLAZES = 10;

const choose = (list, v) => list[Math.min(floor(v * list.length), list.length - 1)];
const slot = (list, name) => step((list.indexOf(name) + 0.5) / list.length);

// 樹種。葉と花の組み合わせと、よく似合う樹形・鉢の色。
//            葉の種類 [大 幅 色 明 紅葉]            花の形 [量 大 色 濃 実]            [樹齢 枝数 張り 下がり 棚 舎利]
const KINDS = {
  kuromatsu: { foliage: 'needle', leaf: [.6, .5, .3, .3, 0], flower: 'five', bloom: [0, .4, .5, .5, 0], wood: [.85, .45, .55, .75, .45, .35], styles: ['moyogi', 'chokkan', 'shakan', 'fukinagashi', 'kengai', 'bunjin'], glazes: [0, 1, 2] },
  goyomatsu: { foliage: 'short', leaf: [.5, .5, .8, .45, 0], flower: 'five', bloom: [0, .4, .5, .5, 0], wood: [.7, .55, .6, .6, .35, .3], styles: ['moyogi', 'sokan', 'fukinagashi', 'kengai', 'hankengai', 'yoseue'], glazes: [0, 1, 2] },
  shimpaku: { foliage: 'scale', leaf: [.45, .5, .55, .4, 0], flower: 'five', bloom: [0, .4, .5, .5, 0], wood: [.9, .5, .5, .55, .75, .95], styles: ['bankan', 'moyogi', 'hankengai', 'kengai', 'shakan'], glazes: [0, 1, 2] },
  momiji: { foliage: 'maple', leaf: [.5, .5, .35, .7, .95], flower: 'five', bloom: [0, .4, .5, .5, 0], wood: [.55, .55, .65, .35, .5, 0], styles: ['kabudachi', 'moyogi', 'sokan', 'yoseue', 'shakan'], glazes: [3, 4, 5, 6] },
  keyaki: { foliage: 'oval', leaf: [.1, .5, .3, .7, .6], flower: 'five', bloom: [0, .4, .5, .5, 0], wood: [.55, .65, .6, .3, .55, 0], styles: ['hokidachi', 'hokidachi', 'yoseue', 'kabudachi'], glazes: [3, 4, 7, 5] },
  icho: { foliage: 'fan', leaf: [.45, .5, .25, .8, .8], flower: 'five', bloom: [0, .4, .5, .5, 0], wood: [.65, .5, .45, .25, .6, 0], styles: ['chokkan', 'hokidachi', 'kabudachi', 'sokan'], glazes: [3, 4, 5, 7] },
  ume: { foliage: 'oval', leaf: [.2, .55, .3, .55, .1], flower: 'five', bloom: [.75, .45, .56, .68, .1], wood: [.9, .45, .55, .3, .4, .6], styles: ['moyogi', 'hankengai', 'shakan', 'bunjin'], glazes: [3, 4, 8, 6] },
  sakura: { foliage: 'oval', leaf: [.15, .45, .2, .7, .12], flower: 'five', bloom: [1, .5, .46, .18, 0], wood: [.65, .6, .7, .4, .55, .1], styles: ['moyogi', 'shakan', 'hankengai', 'sokan', 'fukinagashi'], glazes: [3, 4, 7, 5] },
  fuji: { foliage: 'oval', leaf: [.3, .35, .2, .75, .2], flower: 'raceme', bloom: [.8, .5, .22, .55, 0], wood: [.75, .4, .6, .35, .45, .1], styles: ['moyogi', 'shakan', 'hankengai'], glazes: [3, 4, 5, 8] },
  satsuki: { foliage: 'oval', leaf: [.25, .4, .45, .45, .15], flower: 'trumpet', bloom: [.85, .6, .52, .75, 0], wood: [.85, .55, .55, .5, .5, 0], styles: ['moyogi', 'chokkan', 'kabudachi', 'kengai', 'sokan'], glazes: [3, 4, 6, 8] },
  ringo: { foliage: 'oval', leaf: [.4, .7, .25, .55, .3], flower: 'five', bloom: [.6, .5, .55, .1, .95], wood: [.65, .5, .55, .4, .5, 0], styles: ['moyogi', 'shakan', 'sokan', 'hankengai'], glazes: [4, 5, 8, 7] },
  kaki: { foliage: 'oval', leaf: [.35, .6, .35, .5, .85], flower: 'five', bloom: [.4, .25, .9, .15, .85], wood: [.7, .45, .55, .45, .4, .3], styles: ['bunjin', 'moyogi', 'shakan', 'hankengai'], glazes: [0, 5, 6, 8] },
};
export const KIND_NAMES = Object.keys(KINDS);

const near = (mean, roll, width) => step(mean + (roll - 0.5) * width);
const at = (genes, name, v) => { genes[GENE_INDEX[name]] = v; };

/** 樹種の葉・花・枝の性質を genes に写す。樹形と高さはそのまま残る */
export function withKind(genes, name, seed = 0) {
  const kind = KINDS[name], out = genes.slice(), roll = (k) => (pick(seed, k, 21) + pick(seed, k, 22)) / 2;
  at(out, 'foliage', slot(FOLIAGE, kind.foliage));
  ['leafSize', 'leafWidth', 'leafHue', 'leafTone', 'autumn'].forEach((g, i) => at(out, g, near(kind.leaf[i], roll(i), i === 4 ? 0.1 : 0.3)));
  at(out, 'flower', slot(FLOWERS, kind.flower === 'five' && kind.bloom[0] && pick(seed, 31) < 0.25 ? 'double' : kind.flower));
  ['bloom', 'flowerSize', 'flowerHue', 'flowerTone', 'fruit'].forEach((g, i) => at(out, g, near(kind.bloom[i], roll(i + 8), i === 0 || i === 4 ? 0.12 : 0.4)));
  ['age', 'branches', 'reach', 'drop', 'pads', 'dead'].forEach((g, i) => at(out, g, near(kind.wood[i], roll(i + 16), 0.4)));
  at(out, 'glaze', step((kind.glazes[floor(pick(seed, 33) * kind.glazes.length)] + 0.5) / GLAZES));
  return out;
}
/** いちばん近い樹種の名前。子どもが親からどれだけ離れたかも、これで分かる */
export function kindOf(genes) {
  const g = (name) => genes[GENE_INDEX[name]], foliage = choose(FOLIAGE, g('foliage')), flower = choose(FLOWERS, g('flower')), blooms = g('bloom') > 0.3;
  let best = null, near = Infinity;
  for (const [name, k] of Object.entries(KINDS)) {
    const other = blooms !== k.bloom[0] > 0.3 || (blooms && (flower === 'double' ? 'five' : flower) !== k.flower);
    const far = (foliage === k.foliage ? 0 : 3) + (other ? 2 : 0) + ['leafSize', 'leafHue', 'autumn'].reduce((sum, n, i) => sum + Math.abs(g(n) - k.leaf[[0, 2, 4][i]]), 0)
      + (blooms ? ['flowerHue', 'flowerTone', 'fruit'].reduce((sum, n, i) => sum + Math.abs(g(n) - k.bloom[i + 2]), 0) : 0);
    if (far < near) { near = far; best = name; }
  }
  return best;
}
export const withStyle = (genes, name) => { const out = genes.slice(); at(out, 'form', slot(STYLES, name)); return out; };

/** 番号から盆栽を1本作る。同じ番号なら、いつでもどこでも同じ木 */
export function fromNumber(number, { kind, style } = {}) {
  const id = Math.trunc(Math.abs(Number(number))) || 1;
  const name = kind ?? KIND_NAMES[floor(pick(id, 1) * KIND_NAMES.length)], { styles } = KINDS[name];
  const genes = GENES.map((_, i) => step(pick(id, 2, i)));
  at(genes, 'height', near(0.5, pick(id, 5), 0.9));
  at(genes, 'curve', near(0.6, pick(id, 6), 0.7));
  const form = style ?? (pick(id, 3) < 0.88 ? styles[floor(pick(id, 4) * styles.length)] : choose(STYLES, pick(id, 4)));
  return withStyle(withKind(genes, name, id), form);
}

/** 子ども。遺伝子は1つずつ、どちらかの親からそのまま受けつぐ。平均はしないので、子は親の間にも外にも生まれる */
export function child(mother, father, seed, change = 0.5) {
  return mother.map((gene, i) => {
    let v = father && pick(seed, i, 1) < 0.5 ? father[i] : gene;
    if (pick(seed, i, 2) < 0.12 + 0.3 * change) v += (pick(seed, i, 3) + pick(seed, i, 4) - 1) * (0.25 + 0.75 * change);
    return step(v < 0 ? -v : v > 1 ? 2 - v : v);                    // 端では折り返す
  });
}

// 葉の種類ごとの [1芽の枚数, 長さの倍率, 開きの最大, 反り(下へ)]
const LEAVES = { needle: [17, 2.3, 1.15, -0.25], short: [18, 1.45, 1.2, -0.45], scale: [8, 1.75, 1.15, -0.2], oval: [7, 1.4, 1.35, 0.5], maple: [5, 1.75, 1.5, 0.55], fan: [6, 1.5, 1.4, 0.35] };

/** 遺伝子を、体を作るときの寸法に直す */
export function express(genes) {
  const g = Object.fromEntries(GENES.map(([name], i) => [name, genes[i]]));
  const kind = choose(FOLIAGE, g.foliage), [count, long, open, droop] = LEAVES[kind];
  const blooming = g.bloom > 0.3;
  return Object.freeze({
    genes, code: encode(genes),
    hash: genes.reduce((h, v, i) => (Math.imul(h, 31) + round(v * 63) * (i + 7)) | 0, 17),
    style: choose(STYLES, g.form),
    height: lerp(0.72, 1.25, g.height),
    girth: lerp(0.042, 0.1, g.age),                                // 幹の根元の半径。樹高に対する割合
    age: g.age, curve: g.curve, turns: lerp(0.9, 2.3, g.turns),
    branches: round(lerp(5, 12, g.branches)),
    reach: lerp(0.4, 0.7, g.reach), drop: g.drop, dome: lerp(0.32, 0.85, g.pads), dead: g.dead,
    leaf: Object.freeze({ kind, count, open, droop, long: long * lerp(0.68, 1.35, g.leafSize), width: g.leafWidth, hue: g.leafHue, tone: g.leafTone, autumn: g.autumn }),
    flower: Object.freeze({
      form: choose(FLOWERS, g.flower), bloom: blooming ? (g.bloom - 0.3) / 0.7 : 0,
      size: lerp(0.4, 0.82, g.flowerSize), hue: g.flowerHue, tone: g.flowerTone, fruit: blooming && g.fruit > 0.5 ? lerp(0.12, 0.42, g.fruit) : 0,
    }),
    pot: choose(POTS, g.pot), glaze: Math.min(GLAZES - 1, floor(g.glaze * GLAZES)),
  });
}
