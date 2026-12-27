// 読む: 形 → 日々。
//
// 渡されるのは標本(specimen)だけ。生まれつきの符号と、葉の頂点の座標で、日々の値はどこにも入っていない。
// 最初の日から順に、測る → その日を言い当てる → その日を木の記憶に足す、を繰り返す。
import { sub } from './math.js';
import { decode, express } from './genes.js';
import { makeDay } from './day.js';
import { skeletonOf, YEAR_DAYS } from './skeleton.js';
import { dayFrom, freshMemory, remember } from './grow.js';
import { patternOf, measureArc } from './leaf.js';
import { RING } from './mesh.js';

/** 三角形の集まりから、読むのに使ってよいものだけを取り出す */
export function specimenOf(mesh, code, start) {
  const { vertex, vertices } = mesh.parts.leaf;
  return { code, start, leaf: mesh.position.slice(vertex * 3, (vertex + vertices) * 3) };
}

/** @returns {{genes:number[], start:string, days:object[]}} */
export function read({ code, start, leaf }) {
  const genes = decode(code);
  if (!genes) throw new Error('label');
  const sp = express(genes), size = RING * 2 + patternOf(sp.leaf).count * sp.leaf.count;
  const count = leaf.length / 3 / size;                                    // 芽の数が、過ごした日数
  if (!Number.isInteger(count) || count < 1 || count > YEAR_DAYS) throw new Error('shape');
  const { sites, spacing } = skeletonOf(sp), days = [];
  let memory = freshMemory();
  for (let i = 0; i < count; i++) {
    const first = i * size, rib = first + RING * 2;
    const day = makeDay(solid(dayFrom(sp, spacing, sites[i], {
      stem: sub(centerOf(leaf, first + RING), centerOf(leaf, first)),
      leaf: measureArc(at(leaf, rib), at(leaf, rib + 1), at(leaf, rib + 2)),
    }, memory, count - i)));
    days.push(day);
    memory = remember(memory, day);
  }
  return { genes, start, days };
}

function solid(values) {
  if (Object.values(values).some((v) => !Number.isFinite(v))) throw new Error('shape');
  return values;
}
const at = (list, i) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];
function centerOf(list, first) {
  const sum = [0, 0, 0];
  for (let i = 0; i < RING * 3; i++) sum[i % 3] += list[first * 3 + i] / RING;
  return sum;
}
