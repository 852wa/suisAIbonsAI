// H.264 のコマを、1本の MP4 にまとめる。目次(moov)を先に置くので、どこで開いてもすぐ再生でき、長さも正しく出る。
const SCALE = 1000;                                                 // 1コマを SCALE 目盛りで数える

const u16 = (...values) => values.flatMap((v) => [(v >> 8) & 255, v & 255]);
const u32 = (...values) => values.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const zeros = (n) => new Array(n).fill(0);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
/** 箱。長さ・名前・中身 */
const box = (name, ...parts) => join([u32(8 + parts.reduce((n, p) => n + p.length, 0)), text(name), ...parts]);
/** 版と旗の付いた箱 */
const full = (name, flags, ...parts) => box(name, u32(flags), ...parts);

const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6 }, TRANSFER = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, SPACE = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 };

/**
 * @param description  avcC の中身(VideoEncoder が最初のコマといっしょに渡す)
 * @param samples      [{ data, key }] コマの並び。key はそこから再生を始められるコマ
 * @param color        VideoColorSpace
 */
export function toMP4({ width, height, fps, description, samples, color = {} }) {
  const scale = fps * SCALE, long = samples.length * SCALE, keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const nclx = [...text('nclx'), ...u16(PRIMARIES[color.primaries] ?? 1, TRANSFER[color.transfer] ?? 1, SPACE[color.matrix] ?? 1), color.fullRange ? 128 : 0];
  const picture = box('avc1', zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff),
    box('avcC', description), box('colr', nclx));
  const moov = (offset) => box('moov',
    full('mvhd', 0, u32(0, 0, scale, long, 0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
    box('trak',
      full('tkhd', 3, u32(0, 0, 1, 0, long), zeros(16), MATRIX, u32(width << 16, height << 16)),
      box('mdia',
        full('mdhd', 0, u32(0, 0, scale, long), u16(0x55c4, 0)),
        full('hdlr', 0, u32(0), text('vide'), zeros(12), text('video\0')),
        box('minf',
          full('vmhd', 1, zeros(8)),
          box('dinf', full('dref', 0, u32(1), full('url ', 1))),
          box('stbl',
            full('stsd', 0, u32(1), picture),
            full('stts', 0, u32(1, samples.length, SCALE)),
            full('stss', 0, u32(keys.length, ...keys)),
            full('stsc', 0, u32(1, 1, samples.length, 1)),
            full('stsz', 0, u32(0, samples.length, ...samples.map((s) => s.data.length))),
            full('stco', 0, u32(1, offset)))))));
  const head = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
  const offset = head.length + moov(0).length + 8;
  return join([head, moov(offset), box('mdat', ...samples.map((s) => s.data))]);
}
