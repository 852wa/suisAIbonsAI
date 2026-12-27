import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GENES, KIND_NAMES, STYLES, encode, decode, fromNumber, child, express, kindOf, withKind, withStyle } from '../src/genes.js';
import { LANES, SIGNED, makeDay, fromWeather } from '../src/day.js';
import { PLACES } from '../src/places.js';
import { grow } from '../src/grow.js';
import { skeletonOf, YEAR_DAYS } from '../src/skeleton.js';
import { buildMesh } from '../src/mesh.js';
import { toGLB, parseGLB } from '../src/glb.js';
import { read, specimenOf } from '../src/read.js';
import { pullLeaf } from '../src/pull.js';
import { arc } from '../src/leaf.js';
import { toMP4 } from '../src/mp4.js';
import { TEXT } from '../src/i18n.js';
import { sub, unit, abs } from '../src/math.js';

const START = '2025-01-01';
const yearIn = (id) => PLACES.find((p) => p.id === id).days.map(fromWeather);
const TOKYO = yearIn('tokyo');
const glbOf = (genes, days) => toGLB(buildMesh(grow(express(genes), days)), { code: encode(genes), start: START });
const worstOf = (a, b) => Math.max(...a.flatMap((day, i) => LANES.map((lane) => Math.abs(day[lane] - b[i][lane]) / (SIGNED[lane] ? 2 : 1))));
const jsonOf = (file) => JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + new DataView(file.buffer).getUint32(12, true))));

test('保存した3Dデータの形だけから、365日を0.5%以内のずれで読み戻せる(樹種12 × 樹形12)', () => {
  for (let i = 0; i < 144; i++) {
    const place = PLACES[i % PLACES.length], days = place.days.map(fromWeather);
    const genes = fromNumber(i + 1, { kind: KIND_NAMES[i % 12], style: STYLES[Math.floor(i / 12)] });
    const found = read(parseGLB(glbOf(genes, days)));
    assert.equal(found.days.length, days.length);
    assert.deepEqual(found.genes, genes);
    assert.ok(worstOf(days, found.days) < 0.005, `${STYLES[Math.floor(i / 12)]} ${place.id}: ${worstOf(days, found.days)}`);
  }
});

test('端の値の日や、1日だけの木も読み戻せる', () => {
  const edges = [0, 0.5, 1].flatMap((sun) => [-1, 0, 1].flatMap((side) => [0, 1].flatMap((rain) => [-1, 0, 1].flatMap((wind) => [0, 1].map((warm) => makeDay({ sun, side, rain, wind, warm }))))));
  for (const [i, kind] of KIND_NAMES.entries()) assert.ok(worstOf(edges, read(parseGLB(glbOf(fromNumber(i + 300, { kind }), edges))).days) < 0.005, kind);
  assert.equal(read(parseGLB(glbOf(fromNumber(5), [makeDay()]))).days.length, 1);
});

test('3Dデータに、日々の値やひとことは入っていない', () => {
  const days = TOKYO.map((day, i) => makeDay({ ...day, note: i === 40 ? 'ひみつのひとこと' : undefined }));
  const file = glbOf(fromNumber(3), days), json = JSON.stringify(jsonOf(file));
  for (const word of [...LANES, 'note', 'extras', 'days']) assert.ok(!json.includes(`"${word}"`), word);
  assert.ok(!Buffer.from(file).includes(Buffer.from('ひみつ')));
  assert.deepEqual(Buffer.from(file), Buffer.from(glbOf(fromNumber(3), TOKYO)));
});

test('GLB の並びが glTF 2.0 の決まりに合っている', () => {
  const file = glbOf(fromNumber(8), TOKYO), view = new DataView(file.buffer), json = jsonOf(file);
  assert.equal(view.getUint32(8, true), file.length);
  assert.deepEqual(json.meshes.map((m) => m.name), ['wood', 'leaf', 'flower', 'pot', 'stand'].filter((name) => json.meshes.some((m) => m.name === name)));
  const bin = 20 + view.getUint32(12, true) + 8;
  assert.equal(json.buffers[0].byteLength, file.length - bin);
  for (const { primitives: [{ attributes, indices }] } of json.meshes) {
    const { count } = json.accessors[attributes.POSITION], index = json.accessors[indices], part = json.bufferViews[index.bufferView];
    assert.equal(json.accessors[attributes.NORMAL].count, count);
    assert.equal(json.accessors[attributes.COLOR_0].count, count);
    assert.equal(index.count % 3, 0);
    for (let i = 0; i < index.count; i++) assert.ok(view.getUint32(bin + part.byteOffset + i * 4, true) < count);
  }
});

test('同じ番号と同じ日々からは、いつでも同じ木が育つ', () => {
  const [a, b] = [1, 2].map(() => buildMesh(grow(express(fromNumber(77)), TOKYO)));
  assert.deepEqual(a.position, b.position);
  assert.deepEqual(a.color, b.color);
});

test('過去の芽は、未来の天気に影響されない', () => {
  const sp = express(fromNumber(12)), other = [...TOKYO.slice(0, 120), ...yearIn('reykjavik').slice(120)];
  assert.deepEqual(grow(sp, TOKYO, 120).shoots, grow(sp, other, 120).shoots);
});

test('冬を過ごさなかった桜は咲かない', () => {
  const sp = express(fromNumber(1, { kind: 'sakura' }));
  assert.ok(grow(sp, TOKYO).flowers.length > 60);
  assert.equal(grow(sp, yearIn('singapore')).flowers.length, 0);
  assert.equal(grow(express(fromNumber(1, { kind: 'kuromatsu' })), TOKYO).flowers.length, 0);
});

test('樹形ごとの決まりを守る', () => {
  for (let n = 1; n <= 12; n++) {
    const of = (style, kind = 'goyomatsu') => { const sp = express(fromNumber(n, { style, kind })), s = skeletonOf(sp); return { sp, ...s, trunks: s.tubes.filter((t) => t.kind === 'trunk'), low: Math.min(...s.sites.map((site) => site.point[1])), top: Math.max(...s.sites.map((site) => site.point[1])) }; };
    const end = (t) => t.points[t.points.length - 1];
    const straight = of('chokkan'), informal = of('moyogi'), hanging = of('kengai'), half = of('hankengai'), literati = of('bunjin'), blown = of('fukinagashi');
    assert.ok(Math.hypot(end(straight.trunks[0])[0], end(straight.trunks[0])[2]) < 0.12 * straight.sp.height, '直幹はまっすぐ');
    assert.ok(Math.hypot(end(informal.trunks[0])[0], end(informal.trunks[0])[2]) < 0.25 * informal.sp.height, '模様木の先は根元の真上へ戻る');
    assert.ok(hanging.low < -0.36 * hanging.sp.height, '懸崖は鉢の底より下へ垂れる');
    assert.ok(half.low > hanging.low, '半懸崖は懸崖ほど垂れない');
    assert.ok(literati.low > 0.3 * literati.top, '文人木の下枝は高い');
    const side = Math.sign(end(blown.trunks[0])[0]), lee = blown.sites.filter((s) => s.point[0] * side > 0).length;
    assert.ok(lee > 0.85 * YEAR_DAYS, '吹き流しの枝は一方へなびく');
    assert.equal(of('sokan').trunks.length, 2);
    assert.equal(of('kabudachi').trunks.length, 5);
    assert.equal(of('yoseue').trunks.length, 7);
  }
});

test('葉棚は中心から外へ育つ', () => {
  for (const { high } of skeletonOf(express(fromNumber(20))).sites.slice(0, 5)) assert.ok(high > 0.6);
  const { sites } = skeletonOf(express(fromNumber(20))), mean = (list) => list.reduce((sum, s) => sum + s.high, 0) / list.length;
  assert.ok(mean(sites.slice(0, 60)) > mean(sites.slice(150, 210)) && mean(sites.slice(150, 210)) > mean(sites.slice(-60)));
});

test('符号は往復し、こわれた符号は受け取らない', () => {
  for (let n = 1; n <= 300; n++) assert.deepEqual(decode(encode(fromNumber(n))), fromNumber(n));
  for (const bad of ['', 'abc', 'A'.repeat(23), 'A'.repeat(25), `${'A'.repeat(23)}!`, null, 42]) assert.equal(decode(bad), null);
});

test('樹種を変えても樹形は残り、樹形を変えても葉は残る', () => {
  for (const [i, kind] of KIND_NAMES.entries()) {
    const genes = fromNumber(i + 1, { kind });
    assert.equal(kindOf(genes), kind);
    for (const style of STYLES) {
      const other = withStyle(genes, style);
      assert.equal(express(other).style, style);
      assert.equal(kindOf(other), kind);
      assert.equal(express(withKind(other, 'momiji', 9)).style, style);
    }
  }
});

test('子どもは、遺伝子を親からそのまま受けつぐか、少しだけ変わる', () => {
  const mother = fromNumber(10), father = fromNumber(20);
  let kept = 0;
  for (let seed = 0; seed < 200; seed++) {
    const genes = child(mother, father, seed, 0.5);
    assert.deepEqual(decode(encode(genes)), genes);
    kept += genes.filter((v, i) => v === mother[i] || v === father[i]).length;
  }
  assert.ok(kept / (200 * GENES.length) > 0.65);
  assert.deepEqual(child(mother, mother, 1, 0.5), child(mother, null, 1, 0.5));
});

test('葉を引くと、その日だけが、そうなるはずだった天気に変わる', () => {
  const sp = express(fromNumber(33, { kind: 'momiji' })), wanted = TOKYO.map((day, i) => (i === 200 ? makeDay({ ...day, rain: 0.9, wind: 0.6 }) : day));
  const [leaf] = grow(sp, wanted).shoots[200].leaves, target = arc(leaf.base, leaf.dir, leaf.bend, leaf.length, 1).point;
  const days = pullLeaf(sp, TOKYO, grow(sp, TOKYO).shoots[200], target);
  assert.ok(Math.abs(days[200].rain - 0.9) < 0.12 && Math.abs(days[200].wind - 0.6) < 0.12, JSON.stringify(days[200]));
  days.forEach((day, i) => { if (i !== 200) assert.equal(day, TOKYO[i]); });
});

test('こわれたデータや、よそのデータは断る', () => {
  const genes = fromNumber(4), file = glbOf(genes, TOKYO), mesh = buildMesh(grow(express(genes), TOKYO));
  assert.throws(() => parseGLB(new Uint8Array(4)), /label/);
  assert.throws(() => parseGLB(file.slice(0, 30)), /shape/);
  assert.throws(() => parseGLB(file.slice(0, file.length >> 1)), /shape/);
  const specimen = specimenOf(mesh, encode(genes), START);
  assert.throws(() => read({ ...specimen, leaf: specimen.leaf.slice(3) }), /shape/);
  assert.throws(() => read({ ...specimen, leaf: specimen.leaf.map(() => NaN) }), /shape/);
  assert.throws(() => read({ ...specimen, code: 'x' }), /label/);
});

test('日本語と英語の言葉がそろっている', async () => {
  const shape = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, shape(v)])) : typeof value);
  assert.deepEqual(shape(TEXT.ja), shape(TEXT.en));
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const [name, text] of Object.entries(TEXT)) {
    for (const [, key] of html.matchAll(/data-(?:t|label)="(\w+)"/g)) assert.equal(typeof text[key], 'string', `${name}: ${key}`);
    for (const kind of KIND_NAMES) assert.ok(text.kinds[kind]);
    for (const style of STYLES) assert.ok(text.styles[style] && text.about_[style]);
  }
});

test('天候の記録は、どの町も365日ぶんある', () => {
  assert.equal(PLACES.length, 8);
  for (const place of PLACES) assert.equal(place.days.length, 365);
});

test('枝は上だけでなく横にも下にも分かれ、どの芽も枝でつながっている', () => {
  for (const [i, style] of STYLES.entries()) {
    const { twigs, sites, tubes } = skeletonOf(express(fromNumber(i + 1, { style })));
    const rises = twigs.map(({ line }) => unit(sub(line[2], line[0]))[1]), share = (f) => rises.filter(f).length / rises.length;
    assert.ok(share((y) => y > 0.8) < 0.3, `${style}: 真上へ立つ枝 ${share((y) => y > 0.8)}`);
    assert.ok(share((y) => abs(y) < 0.5) > 0.35, `${style}: 横へ伸びる枝 ${share((y) => abs(y) < 0.5)}`);
    if (style !== 'hokidachi') assert.ok(share((y) => y < -0.1) > 0.12, `${style}: 下へ伸びる枝 ${share((y) => y < -0.1)}`);
    const reached = new Set(tubes.flatMap((t) => t.points)), ends = new Map(twigs.map((t) => [t.line[2], t.when[1]]));
    for (const t of twigs) assert.ok(reached.has(t.line[0]) || ends.has(t.line[0]), `${style}: 宙に浮いた枝`);
    for (const t of twigs) assert.ok(t.when[1] <= 1 && t.when[0] < t.when[1] && !(ends.get(t.line[0]) > t.when[0] + 1e-9), `${style}: 親より先に伸びる枝`);
    for (const site of sites) assert.ok(ends.has(site.point), `${style}: 枝のない芽`);
  }
});

test('筆の情報は雨の日ほどぬれていて、3Dデータには書き出さない', () => {
  const genes = fromNumber(43, { kind: 'momiji' }), body = grow(express(genes), TOKYO), mesh = buildMesh(body), { leaf } = mesh.parts;
  const wets = [];
  for (let i = leaf.vertex; i < leaf.vertex + leaf.vertices; i++) wets.push(mesh.brush[i * 4]);
  const wettest = Math.max(...TOKYO.map((d) => d.rain)), driest = Math.min(...TOKYO.map((d) => d.rain));
  assert.equal(mesh.brush.length, (mesh.position.length / 3) * 4);
  assert.equal(Math.max(...new Set(wets)), Math.floor(255 * Math.min(1, 0.16 + 0.95 * wettest)));
  assert.equal(Math.min(...new Set(wets)), Math.floor(255 * (0.16 + 0.95 * driest)));

  const glb = glbOf(genes, TOKYO), long = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + long)));
  for (const { primitives: [{ attributes }] } of json.meshes) assert.deepEqual(Object.keys(attributes).sort(), ['COLOR_0', 'NORMAL', 'POSITION']);
});

test('MP4: 目次が先にあり、コマの数・長さ・置き場所が合っている', () => {
  const samples = Array.from({ length: 45 }, (_, i) => ({ data: Uint8Array.from({ length: 10 + i }, () => i), key: i % 30 === 0 }));
  const file = toMP4({ width: 1600, height: 1200, fps: 30, description: Uint8Array.of(1, 100, 0, 40), samples, color: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709' } });
  const at = new DataView(file.buffer), name = (i) => String.fromCharCode(...file.subarray(i + 4, i + 8)), find = (tag) => file.findIndex((_, i) => name(i) === tag);
  const top = [];
  for (let i = 0; i < file.length; i += at.getUint32(i)) top.push(name(i));
  assert.deepEqual(top, ['ftyp', 'moov', 'mdat']);
  assert.equal(at.getUint32(find('mvhd') + 24) / at.getUint32(find('mvhd') + 20), 1.5);
  assert.equal(at.getUint32(find('stsz') + 16), 45);
  assert.deepEqual([at.getUint32(find('stss') + 12), at.getUint32(find('stss') + 16), at.getUint32(find('stss') + 20)], [2, 1, 31]);
  assert.equal(at.getUint32(find('stco') + 16), find('mdat') + 8);
});
