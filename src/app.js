// 画面。状態は state ひとつ。変えたら changed() を呼ぶと、次のコマで作り直して描く。
import { PLACES } from './places.js';
import { TEXT } from './i18n.js';
import { KIND_NAMES, STYLES, encode, decode, fromNumber, child, express, kindOf, withKind, withStyle } from './genes.js';
import { LANES, SIGNED, NEUTRAL, makeDay, fromWeather, dateAt, isoDate, daysBetween } from './day.js';
import { grow } from './grow.js';
import { buildMesh } from './mesh.js';
import { read } from './read.js';
import { toGLB, parseGLB } from './glb.js';
import { pullLeaf } from './pull.js';
import { arc } from './leaf.js';
import { Stage } from './stage.js';
import { LOOKS } from './brush.js';
import { openRecorder } from './movie.js';
import { Ribbon } from './ribbon.js';
import { clamp, lerp } from './math.js';
import { YEAR_DAYS } from './skeleton.js';

const $ = (id) => document.getElementById(id);
const NUMBERS = 999999, THUMB = 256;
const STORE = 'suisaibonsai.mine', SHELF = 'suisaibonsai.shelf', LOOK = 'suisaibonsai.look';
const SITE = 'https://852wa.github.io/suisAIbonsAI/';
const FIRST = 'I-4tFii2RMFgjdWDCDS-mDJJ';                            // 開いたとき最初に見せる木
const ANGLE = { yaw: 3.538, pitch: 0.554 };                         // 最初に見る向き。少し上から見下ろす
const still = matchMedia('(prefers-reduced-motion: reduce)');
const t = () => TEXT[state.language];

const state = {
  language: (navigator.language || 'ja').startsWith('ja') ? 'ja' : 'en',
  genes: decode(FIRST), number: null,
  kind: null, style: null, // 「新しい盆栽を生む」で変えずにおく樹種と樹形
  place: 'tokyo', start: '2025-01-01', days: [],
  original: null,          // 書き換える前の日々
  weather: null,           // 実際の記録(町のときだけ)
  selected: -1,
  now: null,               // 育っている途中の日。null なら最後まで
  birth: 1,                // 幹と枝の伸びぐあい
  reveal: null,            // 読み取りの途中の日
  past: [],                // 元に戻すための控え
  tab: 'children', litter: 1, partner: null, shelf: [],
};
const view = { ...ANGLE, zoom: 1, bounds: null, goal: null, goalOf: '', spin: true, look: LOOKS[0], soak: 1 };      // soak: 絵のにじみの進みぐあい

const ribbon = new Ribbon($('ribbon'));
let stage, handle = null, body = null;
let stale = true;                                                  // 体を作り直す必要がある
let jobs = [];                                                     // 小さな絵を描く仕事。1コマに1枚ずつ片づける

// --- 日々と生まれつきを入れかえる -----------------------------------------------

function setDays({ place, start, days, weather = null, selected = -1 }) {
  Object.assign(state, { place, start, days, weather, selected, original: place === 'mine' ? null : days, past: [] });
  stop();
  changed({ thumbs: true });
}

function usePlace(id) {
  const p = PLACES.find((place) => place.id === id);
  setDays({ place: id, start: `${p.year}-01-01`, days: p.days.map(fromWeather), weather: p.days });
}

function today() {
  const now = new Date();
  return isoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function useMine() {
  let saved = null;
  try { saved = checkBackup(JSON.parse(localStorage.getItem(STORE))); } catch { /* まだ何もない */ }
  if (saved) Object.assign(state, { genes: saved.genes, number: null });
  setDays({ place: 'mine', start: saved?.start ?? today(), days: saved?.days ?? [makeDay(NEUTRAL)], selected: (saved?.days.length ?? 1) - 1 });
}

const backupOf = () => ({ suisaibonsai: 1, code: encode(state.genes), start: state.start, days: state.days });
function checkBackup(data) {
  const genes = decode(data?.code);
  if (!genes || !/^\d{4}-\d{2}-\d{2}$/.test(data.start) || Number.isNaN(Date.parse(data.start))
    || !Array.isArray(data.days) || !data.days.length || data.days.length > YEAR_DAYS) throw new Error('backup');
  return { genes, start: data.start, days: data.days.map(makeDay) };
}
function keepMine() {
  if (state.place !== 'mine') return;
  try { localStorage.setItem(STORE, JSON.stringify(backupOf())); } catch { say(t().noStore); }
}

const remember = () => { state.past.push({ genes: state.genes, number: state.number, days: state.days }); if (state.past.length > 200) state.past.shift(); };

/** 生まれつきを変える。quick なら育つところを省く */
function setGenes(genes, number = null, quick = false) {
  Object.assign(state, { genes, number });
  history.replaceState(null, '', `#${encode(genes)}`);
  keepMine();
  changed({ thumbs: true });
  showForms();
  if (!quick) sproutAgain();
}

function editDay(index, values, first) {
  if (first) remember();
  const days = state.days.slice();
  days[index] = makeDay({ ...days[index], ...values });
  state.days = days;
  changed();
}

function editDone() {
  keepMine();
  changed({ thumbs: true });
  if (!state.original) return;
  const n = state.days.filter((d, i) => LANES.some((lane) => Math.abs(d[lane] - state.original[i][lane]) > 0.002)).length;
  say(n ? t().changed(n) : t().hint);
}

function undo() {
  const back = state.past.pop();
  if (!back) return;
  stop();
  Object.assign(state, back);
  showForms();
  keepMine();
  changed({ thumbs: true });
}

// --- 描く ------------------------------------------------------------------------

function changed({ thumbs = false } = {}) {
  stale = true;
  if (thumbs) queueThumbs();
}

function rebuild() {
  stale = false;
  const sp = express(state.genes), total = state.days.length;
  const mark = state.reveal !== null ? Math.floor(state.reveal) : state.selected;
  const now = state.now ?? total;
  body = grow(sp, state.days, now, state.birth);
  const mesh = buildMesh(body, { mark }), key = sp.code + state.place + total;
  handle = stage.upload(mesh, handle);
  if (now >= total && state.birth >= 1) Object.assign(view, { goal: mesh.bounds, goalOf: key });
  else if (view.goalOf !== key) Object.assign(view, { goal: buildMesh(grow(sp, state.days)).bounds, goalOf: key });      // 育っている間は、育ちきった姿に合わせて構える

  ribbon.draw(state.days, {
    start: state.start, selected: state.selected, original: state.original, upto: state.reveal ?? total, now,
    monthName: t().month, laneNames: LANES.map((lane) => t().lanes[lane]),
  });
  renderCard();
  const when = state.now === null ? state.start.slice(0, 4) : t().date(dateAt(state.start, Math.min(total - 1, Math.floor(now))));
  $('caption').textContent = `${t().kinds[kindOf(state.genes)]}・${t().styles[sp.style]}　${placeName()}　${when}`;
  $('undo').disabled = !state.past.length;
  $('play').textContent = moving ? t().stop : t().play;
  if (document.activeElement !== $('seed')) $('seed').value = state.number ?? '';
}

let last = 0, drawn = '', settled = '';
function frame(time) {
  requestAnimationFrame(frame);
  const step = Math.min(50, time - last);
  last = time;
  if (filming) return;                                                // 録画中は film() が1コマずつ描く
  moving?.(time);
  if (stale) { rebuild(); drawn = ''; }
  const job = !moving && jobs.shift();
  if (job) { job(); drawn = ''; }

  // 木の大きさが変わったら、目はなめらかに追いかける
  const { goal } = view, k = view.bounds ? 1 - Math.exp(-step / 130) : 1;
  view.bounds = { lo: goal.lo.map((v, i) => lerp(view.bounds?.lo[i] ?? v, v, k)), hi: goal.hi.map((v, i) => lerp(view.bounds?.hi[i] ?? v, v, k)) };
  const painted = view.look !== 'solid';
  if (view.spin && !painted && !still.matches && !held) view.yaw += step * 0.00016;
  const pose = [view.yaw, view.pitch, view.zoom, ...view.bounds.lo, ...view.bounds.hi].map((v) => v.toFixed(4)).join();
  if (painted) {                                                     // 動かしている間は乾いた筆で、止めると紙に水がしみていく
    const before = view.soak;
    view.soak = pose === settled || still.matches ? Math.min(1, before + step / 1500) : Math.max(0.3, before - step / 200);
    if (view.soak !== before) drawn = '';
  }
  settled = pose;
  if (pose === drawn) return;                                        // 何も動いていなければ描かない
  drawn = pose;
  paint();
}

function paint() {
  stage.draw(handle, view);
  const chosen = state.reveal === null && body.shoots[state.selected];              // 選んだ芽を囲む輪
  $('ring').hidden = !chosen;
  if (chosen) { const [x, y] = stage.project(tipOf(chosen)); $('ring').style.transform = `translate(${x}px, ${y}px)`; }
}

function renderCard() {
  const index = state.selected, day = state.days[index];
  $('card').hidden = !day;
  $('mine').hidden = state.place !== 'mine';
  if (!day) return;
  $('date').textContent = t().date(dateAt(state.start, index));
  $('previous').disabled = index === 0;
  $('next').disabled = index === state.days.length - 1;
  $('record').textContent = state.weather && state.original[index] === day ? t().record(state.weather[index]) : '';
  $('trace').textContent = tracesOf(day, index).slice(0, 3).join(state.language === 'ja' ? '' : ' ');
  for (const lane of LANES) { const input = $(`lane-${lane}`); if (Number(input.value) !== day[lane]) input.value = day[lane]; }
  if (document.activeElement !== $('note')) $('note').value = day.note ?? '';
}

/** その日に体へ残ったことを、目立つ順に言葉にする */
function tracesOf(day, index) {
  const w = t().traces;
  const found = [
    [0.3 - day.sun, w.dark], [day.sun - 0.7, w.bright], [-day.side - 0.3, w.morning], [day.side - 0.3, w.evening],
    [day.rain - 0.35, w.wet], [day.wind - 0.35, w.windWest], [-day.wind - 0.35, w.windEast], [0.34 - day.warm, w.cold], [day.warm - 0.86, w.hot],
  ].filter(([strength]) => strength > 0).sort((a, b) => b[0] - a[0]).map(([, text]) => text);
  if (body.flowers.some((f) => f.index === index)) found.unshift(w.bloom);
  return found.length ? found : [t().calm];
}

const placeName = (id = state.place) => (id === 'mine' || id === 'opened' ? t()[id] : PLACES.find((p) => p.id === id)[state.language]);
const say = (text) => { $('status').textContent = text; };

// --- 小さな絵: 子ども・町ちがい・棚 --------------------------------------------------

function paintThumb(canvas, genes, days) {
  canvas.width = canvas.height = THUMB;
  jobs.push(() => {
    if (!canvas.isConnected) return;
    const mesh = buildMesh(grow(express(genes), days)), temporary = stage.upload(mesh);
    const size = Math.min(THUMB, $('view').width, $('view').height);
    stage.draw(temporary, { ...ANGLE, zoom: 1, bounds: mesh.bounds, look: view.look }, [0, 0, size, size]);
    canvas.getContext('2d').drawImage($('view'), 0, $('view').height - size, size, size, 0, 0, THUMB, THUMB);
    stage.release(temporary);
  });
}

let waiting = 0;
function queueThumbs() {
  clearTimeout(waiting);
  waiting = setTimeout(drawThumbs, 120);
}

function drawThumbs() {
  jobs = [];
  const children = state.tab === 'children';
  $('tab-children').setAttribute('aria-pressed', String(children));
  $('tab-places').setAttribute('aria-pressed', String(!children));
  $('breeding').hidden = !children;
  $('partner').textContent = state.partner ? t().partnerSet : t().partnerNone;
  const thumb = (label, genes, days, act) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', onclick: act });
    const canvas = document.createElement('canvas');
    button.append(canvas);
    button.setAttribute('aria-label', label.text);
    if (label.show) button.append(Object.assign(document.createElement('span'), { textContent: label.text }));
    return { button, start: () => paintThumb(canvas, genes, days) };
  };
  const list = children
    ? Array.from({ length: 8 }, (_, i) => {
      const genes = child(state.genes, state.partner, state.litter * 97 + i, Number($('change').value));
      return thumb({ text: `${t().children} ${i + 1}` }, genes, state.days, () => { remember(); state.litter++; setGenes(genes); });
    })
    : PLACES.map((p) => thumb({ text: p[state.language], show: true }, state.genes, p.days.map(fromWeather), () => { usePlace(p.id); showPlaces(); }));
  $('thumbs').replaceChildren(...list.map((item) => item.button));
  list.forEach((item) => item.start());
  drawShelf();
}

function drawShelf() {
  const items = state.shelf.map((code) => {
    const genes = decode(code), box = document.createElement('div'), row = Object.assign(document.createElement('div'), { className: 'row' });
    const open = Object.assign(document.createElement('button'), { type: 'button', onclick: () => { remember(); setGenes(genes); } });
    open.setAttribute('aria-label', `${t().shelf} ${code}`);
    const canvas = document.createElement('canvas');
    open.append(canvas);
    const mate = Object.assign(document.createElement('button'), { type: 'button', textContent: t().mate });
    const chosen = state.partner && encode(state.partner) === code;
    mate.setAttribute('aria-pressed', String(Boolean(chosen)));
    mate.onclick = () => { state.partner = chosen ? null : genes; state.tab = 'children'; drawThumbs(); };
    const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: '×' });
    remove.setAttribute('aria-label', t().remove);
    remove.onclick = () => { if (chosen) state.partner = null; setShelf(state.shelf.filter((c) => c !== code)); };
    row.append(mate, remove);
    box.append(open, row);
    return { box, start: () => paintThumb(canvas, genes, state.days) };
  });
  $('shelf').replaceChildren(...(items.length ? items.map((i) => i.box) : [Object.assign(document.createElement('p'), { className: 'empty', textContent: t().shelfEmpty })]));
  items.forEach((i) => i.start());
}
function setShelf(codes) {
  state.shelf = codes.slice(0, 24);
  try { localStorage.setItem(SHELF, JSON.stringify(state.shelf)); } catch { /* 棚は、このページを閉じるまで残る */ }
  drawThumbs();
}

// --- 時間 ----------------------------------------------------------------------------

let moving = null;
function animate(milliseconds, step, done) {
  const began = performance.now();
  moving = (time) => {
    const p = clamp((time - began) / milliseconds);
    if (p >= 1) moving = null;
    step(p);
    stale = true;
    if (p >= 1) done?.();
  };
}
function stop() { moving = null; state.now = state.reveal = null; state.birth = 1; stale = true; }
function playYear(milliseconds) {
  stop();
  const total = state.days.length;
  animate(milliseconds, (p) => { state.now = p < 1 ? 0.6 + p * (total - 0.6) : null; });
}
/** 生まれる場面。幹が立ち、枝が張り、そこへ1年ぶんの芽が吹く */
function sproutAgain(milliseconds = 3600) {
  view.spin = true;
  stop();
  if (still.matches) return;
  const total = state.days.length;
  animate(milliseconds, (p) => live(p, total));
}
/** 生まれてから1年が過ぎるまでの、p(0〜1)のときの姿 */
function live(p, total) {
  state.birth = clamp(p / 0.5);
  state.now = p < 1 ? Math.max(0, (p - 0.42) / 0.58) ** 1.2 * total : null;
}

/** 読み取った日々を、最初の日から順に見せる */
function reveal(message) {
  stop();
  say('');
  if (still.matches) { say(message); return; }
  const total = state.days.length;
  animate(3000, (p) => { state.reveal = p < 1 ? p * total : null; }, () => say(message));
}

// --- 舞台の操作 ------------------------------------------------------------------------

let held = null;
const fingers = new Map();
const spot = (event) => { const box = event.currentTarget.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };

/** 指した所の芽。重なっていれば手前 */
function leafAt([x, y]) {
  let best = null, score = Infinity;
  for (const shoot of body.shoots) {
    const [px, py, depth] = stage.project(shoot.tip), far = Math.hypot(px - x, py - y);
    if (far < 22 && far * 0.12 + depth * 9 < score) { score = far * 0.12 + depth * 9; best = shoot; }
  }
  return best;
}
const tipOf = ({ leaves: [leaf] }) => arc(leaf.base, leaf.dir, leaf.bend, leaf.length, 1).point;

function setupStage() {
  const canvas = $('view');
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    const at = spot(event);
    fingers.set(event.pointerId, at);
    canvas.setPointerCapture(event.pointerId);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      held = { kind: 'pinch', span: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: view.zoom };
      return;
    }
    const chosen = !moving && body.shoots[state.selected], ring = chosen && stage.project(tipOf(chosen));
    held = chosen && Math.hypot(ring[0] - at[0], ring[1] - at[1]) < 24
      ? { kind: 'leaf', node: chosen, tip: tipOf(chosen), at, days: state.days, moved: false }
      : { kind: 'turn', node: !moving && leafAt(at), at, yaw: view.yaw, pitch: view.pitch, moved: false };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!held) return;
    const at = spot(event);
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, at);
    if (held.kind === 'pinch') {
      if (fingers.size < 2) return;
      const [a, b] = [...fingers.values()];
      view.zoom = clamp((held.zoom * Math.hypot(a[0] - b[0], a[1] - b[1])) / held.span, 0.6, 5);
      return;
    }
    const dx = at[0] - held.at[0], dy = at[1] - held.at[1];
    if (!held.moved && Math.hypot(dx, dy) < 4) return;
    if (held.kind === 'leaf') {
      if (!held.moved) remember();
      state.days = pullLeaf(express(state.genes), held.days, held.node, stage.slide(held.tip, dx, dy));
      stale = true;
    } else {
      view.spin = false;
      view.yaw = held.yaw - dx * 0.008;
      view.pitch = clamp(held.pitch + dy * 0.006, -0.12, 1.35);
    }
    held.moved = true;
  });
  const release = (event) => {
    fingers.delete(event.pointerId);
    if (!held) return;
    if (held.kind === 'leaf' && held.moved) editDone();
    if (held.kind === 'turn' && !held.moved && event.type === 'pointerup') {
      state.selected = held.node ? held.node.index : -1;
      if (held.node) view.spin = false;
      stale = true;
    }
    held = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    view.zoom = clamp(view.zoom * Math.exp(-event.deltaY * 0.0012), 0.6, 5);
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[event.key];
    if (!move) return;
    event.preventDefault();
    view.spin = false;
    view.yaw += move[0];
    view.pitch = clamp(view.pitch + move[1], -0.12, 1.35);
  });
}

function setupRibbon() {
  const canvas = $('ribbon');
  let brush = null;                                                 // { lane, index, value, from, painted }。lane が null なら時間を引いている
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    const at = spot(event), hit = ribbon.hit(...at, state.days.length);
    stop();
    canvas.setPointerCapture(event.pointerId);
    brush = { ...hit, from: at, painted: false };
    if (hit.lane) state.selected = hit.index; else scrub(hit.index);
    stale = true;
  });
  const scrub = (index) => { state.now = index >= state.days.length - 1 ? null : index + 1; stale = true; };
  canvas.addEventListener('pointermove', (event) => {
    if (!brush) return;
    const at = spot(event), { index } = ribbon.hit(...at, state.days.length);
    if (!brush.lane) { scrub(index); return; }
    if (!brush.painted && Math.hypot(at[0] - brush.from[0], at[1] - brush.from[1]) < 3) return;       // 押しただけなら選ぶだけ
    if (!brush.painted) remember();
    const { lane } = brush, value = ribbon.valueAt(lane, at[1]), days = state.days.slice(), step = index < brush.index ? -1 : 1;
    for (let i = brush.index; ; i += step) {                         // 速くなぞっても、間の日を抜かさない
      const share = index === brush.index ? 1 : (i - brush.index) / (index - brush.index);
      days[i] = makeDay({ ...days[i], [lane]: lerp(brush.value, value, share) });
      if (i === index) break;
    }
    Object.assign(brush, { index, value, painted: true });
    Object.assign(state, { days, selected: index });
    stale = true;
  });
  const release = () => { if (brush?.painted) editDone(); brush = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageUp: -30, PageDown: 30 }[event.key];
    if (!by) return;
    event.preventDefault();
    select(state.selected < 0 ? 0 : state.selected + by);
  });
}
function select(index) { state.selected = clamp(index, 0, state.days.length - 1); stale = true; }

/** つまみ。矢印キーの幅は step に任せず決める */
function slider(id, low, act, done) {
  const input = Object.assign(document.createElement('input'), { id, type: 'range', min: low, max: 1, step: 'any' });
  let first = true;
  input.addEventListener('input', () => { act(Number(input.value), first); first = false; });
  input.addEventListener('change', () => { first = true; done(); });
  input.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04 }[event.key];
    if (!by) return;
    event.preventDefault();
    input.value = Number(input.value) + by;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  });
  return input;
}

function setupCard() {
  for (const lane of LANES) {
    const label = Object.assign(document.createElement('label'), { htmlFor: `lane-${lane}` });
    label.dataset.lane = lane;
    $('sliders').append(label, slider(`lane-${lane}`, SIGNED[lane] ? -1 : 0, (value, first) => editDay(state.selected, { [lane]: value }, first), editDone));
  }
  $('previous').onclick = () => select(state.selected - 1);
  $('next').onclick = () => select(state.selected + 1);
  $('note').addEventListener('input', () => {
    const days = state.days.slice();
    days[state.selected] = makeDay({ ...days[state.selected], note: $('note').value });
    state.days = days;
    keepMine();
  });
  $('today').onclick = () => {
    const missing = daysBetween(state.start, today()) + 1 - state.days.length;
    if (missing <= 0) { say(t().already); select(state.days.length - 1); return; }
    if (state.days.length + missing > YEAR_DAYS) { say(t().full); return; }
    const days = [...state.days, ...Array.from({ length: missing }, () => makeDay(NEUTRAL))];      // 書かなかった日は、ふつうの日
    setDays({ place: 'mine', start: state.start, days, selected: days.length - 1 });
    keepMine();
  };
  $('backup').onclick = () => download(new Blob([JSON.stringify(backupOf())], { type: 'application/json' }), 'json');
  $('fresh').onclick = () => {
    if (!confirm(t().freshAsk)) return;
    setDays({ place: 'mine', start: today(), days: [makeDay(NEUTRAL)], selected: 0 });
    keepMine();
  };
}

// --- 標本 ---------------------------------------------------------------------------------

function download(blob, extension, part = '') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `suisaibonsai-${kindOf(state.genes)}-${express(state.genes).style}-${state.place}${part}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
const wholeMesh = () => buildMesh(grow(express(state.genes), state.days));

async function openFile(file) {
  if (!file) return;
  if (/\.json$/i.test(file.name)) {
    let saved;
    try { saved = checkBackup(JSON.parse(await file.text())); } catch { say(t().badBackup); return; }
    if (localStorage.getItem(STORE) && !confirm(t().replaceAsk)) return;
    Object.assign(state, { genes: saved.genes, number: null });
    setDays({ place: 'mine', start: saved.start, days: saved.days, selected: saved.days.length - 1 });
    keepMine();
    showPlaces();
    return;
  }
  try {
    const found = read(parseGLB(new Uint8Array(await file.arrayBuffer())));
    if (found.days.length > YEAR_DAYS) throw new Error('shape');
    Object.assign(state, { genes: found.genes, number: null });
    setDays({ place: 'opened', start: found.start, days: found.days });
    showPlaces();
    reveal(t().readFile(found.days.length));
  } catch (error) {
    say(error.message === 'label' ? t().notOurs : t().badShape);
  }
}

function reread() {
  const code = encode(state.genes);
  const { days } = read(parseGLB(toGLB(wholeMesh(), { code, start: state.start })));
  const worst = 100 * Math.max(...days.flatMap((d, i) => LANES.map((lane) => Math.abs(d[lane] - state.days[i][lane]) / (SIGNED[lane] ? 2 : 1))));
  reveal(t().readDone(days.length, Math.max(0.01, worst).toFixed(2)));
}

function savePicture() {
  const canvas = $('view'), [w, h] = [canvas.width, canvas.height], k = 2400 / Math.max(w, h);
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  stage.draw(handle, { ...view, soak: 1 });
  canvas.toBlob((blob) => download(blob, 'png'));
  canvas.width = w;
  canvas.height = h;
  drawn = '';
}

// --- 動画 -----------------------------------------------------------------------------------

const MOVIE = { fps: 30, grow: 8, rest: 2.5 };                       // 育つ秒数と、育ちきって水がしみていく秒数
const SHAPES = { '16:9': [1920, 1080], '1:1': [1080, 1080], '9:16': [1080, 1920] };
let filming = null, reel = null;                                    // 録画中の合図と、できた動画
const tick = () => new Promise((done) => requestAnimationFrame(done));

function showShapes(open) {
  const menu = $('shapes'), button = $('film');
  menu.hidden = !open;
  button.setAttribute('aria-expanded', open);
  if (open) menu.classList.toggle('fromleft', button.getBoundingClientRect().right - $('stage').getBoundingClientRect().left < menu.offsetWidth);
}
function fillShapes() {
  $('shapes').replaceChildren(...Object.entries(SHAPES).map(([shape, [w, h]]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button' }), icon = document.createElement('i'), k = 32 / Math.max(w, h, 1500);
    Object.assign(icon.style, { width: `${w * k}px`, height: `${h * k}px` });
    button.append(icon, t().shapes[shape]);
    button.onclick = () => { showShapes(false); film(shape); };
    return button;
  }));
}

/** いま見えている設定のまま、生まれる場面をもう一度流し、1コマずつ録画する。shape は SHAPES のどれか */
async function film(shape) {
  if (filming) return;
  stop();
  const run = filming = { cut: false }, canvas = $('view'), { fps, grow: growing, rest } = MOVIE, total = state.days.length, { selected } = state;
  const [width, height] = SHAPES[shape], short = Math.min(width, height), ratio = short / 640;
  const board = Object.assign(document.createElement('canvas'), { width, height, className: 'board' });
  const ink = board.getContext('2d', { alpha: false }), others = document.querySelectorAll('.masthead, .left, .right, .bar, .foot, #ribbon, #looks, #view');
  let recorder = null, blob = null;
  state.selected = -1;
  others.forEach((element) => { element.inert = true; });
  $('filmed').textContent = t().filming(0);
  $('filming').hidden = false;
  $('ring').hidden = true;
  try {
    recorder = await openRecorder(board, fps);
    Object.assign(canvas, { width, height });
    $('filming').before(board);
    const frames = Math.round((growing + rest) * fps), began = performance.now();
    for (let i = 0; i < frames && !run.cut; i++) {
      do await tick(); while (performance.now() - began < (i * 1000) / fps - 5);
      const p = Math.min(1, i / (growing * fps));
      live(p, total);
      if (view.spin && view.look === 'solid' && !still.matches) view.yaw += 0.16 / fps;
      view.soak = 0.55 + 0.45 * clamp((i / fps - growing) / (rest * 0.7));
      if (i <= growing * fps) rebuild();
      view.bounds = view.goal;
      stage.draw(handle, { ...view, ratio });
      ink.drawImage(canvas, 0, 0);
      ink.font = `500 ${Math.round(short * 0.032)}px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`;
      ink.fillStyle = '#1c1c1c';
      ink.fillText($('caption').textContent, short * 0.04, height - short * 0.045);
      await recorder.add(i);
      $('filmed').textContent = t().filming(Math.round((100 * (i + 1)) / frames));
    }
    if (run.cut) recorder.cancel(); else blob = await recorder.finish();
  } catch {
    recorder?.cancel();
    say(t().noMovie);
  }
  filming = null;
  board.remove();
  state.selected = selected;
  others.forEach((element) => { element.inert = false; });
  $('filming').hidden = true;
  stop();
  resize();
  if (blob) showMovie(blob, shape);
}

function showMovie(blob, shape) {
  const mp4 = blob.type === 'video/mp4', link = `${SITE}${view.look === LOOKS[0] ? '' : `?look=${view.look}`}#${encode(state.genes)}`;
  reel = { blob, shape, saved: false, link, extension: mp4 ? 'mp4' : 'webm', text: t().postText(t().kinds[kindOf(state.genes)], t().styles[express(state.genes).style]) };
  $('reel').src = URL.createObjectURL(blob);
  $('post').disabled = !mp4;
  $('movienote').textContent = mp4 ? '' : t().webmNote;
  $('movie').showModal();
  $('reel').play().catch(() => { /* 押せば再生できる */ });
}

function keepMovie() {
  download(reel.blob, reel.extension, `-${reel.shape.replace(':', 'x')}`);
  reel.saved = true;
}

/** スマホでは共有の画面から動画ごと X へ渡す。パソコンでは動画を保存して、X の投稿画面を開く(ウェブから動画は添付できないため) */
async function postMovie() {
  const file = new File([reel.blob], `suisaibonsai.${reel.extension}`, { type: reel.blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${reel.text}\n${reel.link}` }); } catch { /* やめた */ }
    return;
  }
  open(`https://x.com/intent/post?${new URLSearchParams({ text: reel.text, url: reel.link })}`, '_blank', 'noopener');
  if (!reel.saved) keepMovie();
  $('movienote').textContent = t().postNote;
}

// --- はじめる --------------------------------------------------------------------------------

function setLook(look) {
  view.look = LOOKS.includes(look) ? look : LOOKS[0];
  view.soak = 0.3;
  drawn = '';
  $('looks').replaceChildren(...LOOKS.map((name) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: t().looks[name] });
    button.setAttribute('aria-pressed', String(name === view.look));
    button.onclick = () => {
      try { localStorage.setItem(LOOK, name); } catch { /* このページを閉じるまで */ }
      setLook(name);
      queueThumbs();
      say(name === 'solid' ? t().hint : t().painted);
    };
    return button;
  }));
}

function showPlaces() {
  const ids = [...PLACES.map((p) => p.id), 'mine', ...(state.place === 'opened' ? ['opened'] : [])];
  $('places').replaceChildren(...ids.map((id) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: placeName(id) });
    button.dataset.id = id;
    button.setAttribute('aria-pressed', String(id === state.place));
    button.onclick = () => {
      if (id === 'opened') return;
      if (id === 'mine') useMine(); else usePlace(id);
      showPlaces();
      say(t().hint);
    };
    return button;
  }));
}

/** 樹種と樹形。下線はいまの木、塗りつぶしは「新しい盆栽を生む」でも変えないもの */
function showForms() {
  const now = { kinds: kindOf(state.genes), styles: express(state.genes).style };
  for (const [box, names, field, change] of [['kinds', KIND_NAMES, 'kind', withKind], ['styles', STYLES, 'style', withStyle]]) {
    $(box).replaceChildren(...names.map((name) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: t()[box][name], title: t().about_[name] ?? '' });
      button.setAttribute('aria-pressed', String(state[field] === name));
      button.toggleAttribute('data-now', now[box] === name);
      button.onclick = () => {
        state[field] = state[field] === name ? null : name;
        if (state[field] && now[box] !== name) { remember(); setGenes(change(state.genes, name, Math.floor(Math.random() * NUMBERS))); } else showForms();
        say(state[field] ? t().fixed(t()[box][name]) : t().freed);
      };
      return button;
    }));
  }
}

function speak() {
  document.documentElement.lang = state.language;
  for (const element of document.querySelectorAll('[data-t]')) element.textContent = t()[element.dataset.t];
  for (const element of document.querySelectorAll('[data-label]')) element.setAttribute('aria-label', t()[element.dataset.label]);
  for (const element of document.querySelectorAll('[data-lane]')) element.textContent = t().lanes[element.dataset.lane];
  $('language').textContent = t().language;
  $('view').setAttribute('aria-label', t().viewLabel);
  $('ribbon').setAttribute('aria-label', t().ribbonLabel);
  $('key').replaceChildren(...t().key.map(([name, text]) => {
    const box = document.createElement('div');
    box.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: text }));
    return box;
  }));
  showPlaces();
  showForms();
  fillShapes();
  setLook(view.look);
  $('looks').setAttribute('aria-label', t().lookLabel);
  say(t().hint);
  changed({ thumbs: true });
}

function resize() {
  if (filming) return;
  const ratio = Math.min(2, devicePixelRatio || 1), box = $('stage'), canvas = $('view');
  const w = Math.max(THUMB, Math.round(box.clientWidth * ratio)), h = Math.max(THUMB, Math.round(box.clientHeight * ratio));
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  ribbon.resize($('ribbon').clientWidth, ratio);
  rebuild();                                                         // 大きさを変えると絵が消えるので、その場で描き直す
  if (view.bounds) paint();
}

function start() {
  try { stage = new Stage($('view')); } catch { say(t().noGL); return; }
  const address = location.hash.slice(1);
  if (/^\d{1,6}$/.test(address) && Number(address)) Object.assign(state, { genes: fromNumber(address), number: Number(address) });
  else if (decode(address)) Object.assign(state, { genes: decode(address), number: null });
  try { state.shelf = JSON.parse(localStorage.getItem(SHELF)).filter((code) => decode(code)); } catch { /* 空の棚 */ }

  try { view.look = new URLSearchParams(location.search).get('look') ?? localStorage.getItem(LOOK); } catch { /* いつもの水彩 */ }

  setupCard();
  setupStage();
  setupRibbon();
  usePlace('tokyo');
  speak();
  new ResizeObserver(resize).observe($('stage'));
  resize();

  $('language').onclick = () => { state.language = state.language === 'ja' ? 'en' : 'ja'; speak(); };
  const newTree = (n) => { remember(); state.litter = 1; setGenes(fromNumber(n, state), n); };
  $('another').onclick = () => { newTree(1 + Math.floor(Math.random() * NUMBERS)); };
  $('seed').addEventListener('change', () => {
    const n = clamp(Math.trunc(Number($('seed').value)) || 1, 1, NUMBERS);
    newTree(n);
  });
  $('play').onclick = () => { if (moving) stop(); else playYear(16000); };
  $('undo').onclick = undo;
  $('reread').onclick = reread;
  $('save').onclick = () => download(new Blob([toGLB(wholeMesh(), { code: encode(state.genes), start: state.start })], { type: 'model/gltf-binary' }), 'glb');
  $('open').onclick = () => $('file').click();
  $('file').onchange = () => { openFile($('file').files[0]); $('file').value = ''; };
  $('picture').onclick = savePicture;
  $('film').onclick = () => showShapes($('shapes').hidden);
  addEventListener('pointerdown', (event) => { if (!event.target.closest?.('.choose')) showShapes(false); });
  $('cut').onclick = () => { if (filming) filming.cut = true; };
  $('keepmovie').onclick = keepMovie;
  $('post').onclick = postMovie;
  $('closemovie').onclick = () => $('movie').close();
  $('movie').addEventListener('close', () => { URL.revokeObjectURL($('reel').src); $('reel').removeAttribute('src'); reel = null; });
  $('tab-children').onclick = () => { state.tab = 'children'; drawThumbs(); };
  $('tab-places').onclick = () => { state.tab = 'places'; drawThumbs(); };
  $('again').onclick = () => { state.litter++; drawThumbs(); };
  $('change').addEventListener('change', drawThumbs);
  $('keep').onclick = () => { const code = encode(state.genes); setShelf([code, ...state.shelf.filter((c) => c !== code)]); };
  addEventListener('dragover', (event) => event.preventDefault());
  addEventListener('drop', (event) => { event.preventDefault(); openFile(event.dataTransfer.files[0]); });
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('shapes').hidden) { showShapes(false); $('film').focus(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && event.target.tagName !== 'TEXTAREA') { event.preventDefault(); undo(); }
  });
  drawThumbs();
  sproutAgain(5200);
  requestAnimationFrame(frame);
}

start();
