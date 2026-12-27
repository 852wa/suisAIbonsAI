// 標本を GLB(3Dデータ)に書き出し、読み込む。Blender などでそのまま開ける。
// 日々の値は書かない。形そのものが記録なので、保存のための別の形式は要らない。

const JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
const FLOAT = 5126, UBYTE = 5121, UINT = 5125;
const LABEL = /^suisAIbonsAI ([\w-]{24}) (\d{4}-\d{2}-\d{2})$/;

export function toGLB(mesh, { code, start }) {
  const json = {
    asset: { version: '2.0', generator: 'suisAIbonsAI' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: `suisAIbonsAI ${code} ${start}`, children: [] }],
    materials: [
      { name: 'wood', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.9 } },
      { name: 'leaf', doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.55 } },
      { name: 'flower', doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.6 } },
      { name: 'pot', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.4 } },
      { name: 'stand', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.5 } },
    ],
    meshes: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }],
  };
  const chunks = [];
  let size = 0;
  const accessor = (data, componentType, type, width, extra = {}) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, target: type === 'SCALAR' ? 34963 : 34962 });
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType, type, count: data.length / width, ...extra });
    const padded = new Uint8Array((bytes.length + 3) & ~3);
    padded.set(bytes);
    chunks.push(padded);
    size += padded.length;
    return json.accessors.length - 1;
  };

  ['wood', 'leaf', 'flower', 'pot', 'stand'].forEach((name, material) => {
    const { vertex, vertices, index, indices } = mesh.parts[name];
    if (!indices) return;
    const position = mesh.position.slice(vertex * 3, (vertex + vertices) * 3);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    position.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
    // glTF の頂点色は線形なので、画面の色から直す
    const color = mesh.color.slice(vertex * 4, (vertex + vertices) * 4)
      .map((v, i) => (i % 4 === 3 ? 255 : Math.round(255 * linear(v / 255))));
    json.meshes.push({
      name,
      primitives: [{
        material,
        attributes: {
          POSITION: accessor(position, FLOAT, 'VEC3', 3, { min: lo, max: hi }),
          NORMAL: accessor(mesh.normal.slice(vertex * 3, (vertex + vertices) * 3), FLOAT, 'VEC3', 3),
          COLOR_0: accessor(color, UBYTE, 'VEC4', 4, { normalized: true }),
        },
        indices: accessor(mesh.index.slice(index, index + indices).map((v) => v - vertex), UINT, 'SCALAR', 1),
      }],
    });
    json.nodes.push({ name, mesh: json.meshes.length - 1 });
    json.nodes[0].children.push(json.nodes.length - 1);
  });
  json.buffers[0].byteLength = size;

  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = (text.length + 3) & ~3, total = 12 + 8 + jsonLength + 8 + size;
  const file = new Uint8Array(total), view = new DataView(file.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true); view.setUint32(16, JSON_CHUNK, true);
  file.fill(0x20, 20, 20 + jsonLength);
  file.set(text, 20);
  let offset = 20 + jsonLength;
  view.setUint32(offset, size, true); view.setUint32(offset + 4, BIN_CHUNK, true);
  offset += 8;
  for (const chunk of chunks) { file.set(chunk, offset); offset += chunk.length; }
  return file;
}
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** GLB から標本を取り出す。使うのは名札と、葉の座標だけ */
export function parseGLB(file) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('label');
  const jsonLength = view.getUint32(12, true);
  if (20 + jsonLength + 8 > file.byteLength || view.getUint32(8, true) > file.byteLength) throw new Error('shape');      // 途中で切れている
  let json;
  try { json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jsonLength))); } catch { throw new Error('shape'); }
  const label = (json.nodes ?? []).map((n) => LABEL.exec(n.name ?? '')).find(Boolean);
  if (!label) throw new Error('label');
  const bin = 20 + jsonLength + 8;

  const positions = (name) => {
    const mesh = (json.meshes ?? []).find((m) => m.name === name);
    const accessor = json.accessors?.[mesh?.primitives?.[0]?.attributes?.POSITION];
    const part = json.bufferViews?.[accessor?.bufferView];
    if (!part || accessor.componentType !== FLOAT || accessor.type !== 'VEC3') throw new Error('shape');
    const from = bin + (part.byteOffset ?? 0) + (accessor.byteOffset ?? 0), stride = part.byteStride ?? 12;
    if (from + stride * (accessor.count - 1) + 12 > file.byteLength) throw new Error('shape');
    const out = new Float32Array(accessor.count * 3);
    for (let i = 0; i < out.length; i++) out[i] = view.getFloat32(from + Math.floor(i / 3) * stride + (i % 3) * 4, true);
    return out;
  };
  return { code: label[1], start: label[2], leaf: positions('leaf') };
}
