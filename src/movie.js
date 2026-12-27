// 録画。描いた絵を1コマずつ受け取って、動画ファイルにする。
//   H.264 で圧縮できるブラウザ … MP4。1コマずつ数えるので、遅い機械でもコマ落ちしない
//   できないブラウザ         … ブラウザの録画機能にまかせる(WebM になることがある)
import { toMP4 } from './mp4.js';

const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
const BITRATE = 12e6;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** @returns {Promise<{ add(k): Promise<void>, finish(): Promise<Blob>, cancel(): void }>} */
export async function openRecorder(canvas, fps) {
  const { width, height } = canvas;
  if (globalThis.VideoEncoder) {
    for (const codec of CODECS) {
      const config = { codec, width, height, framerate: fps, bitrate: BITRATE, avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(config)).supported) return encoder(canvas, fps, config); } catch { /* 次の形式 */ }
    }
  }
  if (globalThis.MediaRecorder && canvas.captureStream) {
    const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((name) => MediaRecorder.isTypeSupported(name));
    if (type) return tape(canvas, fps, type);
  }
  throw new Error('movie');
}

function encoder(canvas, fps, config) {
  const samples = [];
  let head = null, broken = null;
  const machine = new VideoEncoder({
    output(chunk, info) {
      if (info?.decoderConfig?.description) head = info.decoderConfig;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === 'key' });
    },
    error(error) { broken = error; },
  });
  machine.configure(config);
  return {
    async add(k) {
      const frame = new VideoFrame(canvas, { timestamp: Math.round((k * 1e6) / fps), duration: Math.round(1e6 / fps) });
      machine.encode(frame, { keyFrame: k % (fps * 2) === 0 });
      frame.close();
      while (machine.encodeQueueSize > 6 && !broken) await pause(4);          // 圧縮が追いつくのを待つ
      if (broken) throw broken;
    },
    async finish() {
      await machine.flush();
      machine.close();
      if (broken || !head) throw broken ?? new Error('movie');
      const { description, colorSpace } = head;
      const bytes = ArrayBuffer.isView(description) ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength) : new Uint8Array(description);
      return new Blob([toMP4({ width: config.width, height: config.height, fps, description: bytes, samples, color: colorSpace ?? {} })], { type: 'video/mp4' });
    },
    cancel() { if (machine.state !== 'closed') machine.close(); },
  };
}

function tape(canvas, fps, type) {
  const parts = [], recorder = new MediaRecorder(canvas.captureStream(fps), { mimeType: type, videoBitsPerSecond: BITRATE });
  const stopped = new Promise((done) => { recorder.onstop = done; });
  recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
  recorder.start();
  return {
    async add() { /* 流れている絵を、そのまま録っている */ },
    async finish() { recorder.stop(); await stopped; return new Blob(parts, { type: type.split(';')[0] }); },
    cancel() { if (recorder.state !== 'inactive') recorder.stop(); },
  };
}
