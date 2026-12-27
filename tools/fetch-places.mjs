// 町の天気の記録を Open-Meteo から取り、src/places.js を作り直す。
//   node tools/fetch-places.mjs [年]
// 町を足すときは PLACES に1行加えて実行するだけでよい。アプリ本体は通信しない。
import { writeFile } from 'node:fs/promises';

const YEAR = Number(process.argv[2] ?? 2025);
const PLACES = [
  ['tokyo', '東京', 'Tokyo', 35.69, 139.69],
  ['sapporo', '札幌', 'Sapporo', 43.06, 141.35],
  ['naha', '那覇', 'Naha', 26.21, 127.68],
  ['singapore', 'シンガポール', 'Singapore', 1.35, 103.82],
  ['reykjavik', 'レイキャビク', 'Reykjavik', 64.15, -21.94],
  ['london', 'ロンドン', 'London', 51.51, -0.13],
  ['cairo', 'カイロ', 'Cairo', 30.04, 31.24],
  ['sydney', 'シドニー', 'Sydney', -33.87, 151.21],
];

const HOURLY = 'shortwave_radiation,precipitation,temperature_2m,wind_speed_10m,wind_direction_10m';
const round = (v, digits) => Number(v.toFixed(digits));

async function fetchPlace([id, ja, en, lat, lon]) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}`
    + `&start_date=${YEAR}-01-01&end_date=${YEAR}-12-31&hourly=${HOURLY}&timezone=auto`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${id}: ${response.status} ${await response.text()}`);
  const { hourly: h } = await response.json();

  const days = [];
  for (let start = 0; start < h.time.length; start += 24) {
    const hours = Array.from({ length: 24 }, (_, i) => start + i).filter((i) => h.temperature_2m[i] !== null);
    if (hours.length < 24) throw new Error(`${id}: ${h.time[start]} に欠けた時刻があります`);

    // 日の当たった重心。朝に多ければ負、夕に多ければ正。南中の前後で分ける。
    const light = hours.map((i) => h.shortwave_radiation[i]);
    const total = light.reduce((a, b) => a + b, 0);
    days.push({ hours, light, total });
  }

  // 時計と太陽のずれ(経度・夏時間)は町ごとに違うので、前後15日の重心を「南中」とみなす。
  const centroid = (d) => d.light.reduce((a, v, hour) => a + v * hour, 0);
  return {
    id, ja, en,
    days: days.map((d, n) => {
      const near = days.slice(Math.max(0, n - 15), n + 16);
      const noon = near.reduce((a, x) => a + centroid(x), 0) / Math.max(1, near.reduce((a, x) => a + x.total, 0));
      const lean = d.total > 0 ? centroid(d) / d.total - noon : 0;
      const windiest = d.hours.reduce((a, b) => (h.wind_speed_10m[b] > h.wind_speed_10m[a] ? b : a));
      return [
        round(d.total * 0.0036, 1),                                                    // 日射 MJ/m²
        round(lean, 2),                                                                // 重心のずれ(時間)
        round(d.hours.reduce((a, i) => a + h.precipitation[i], 0), 1),                 // 雨 mm
        Math.round(h.wind_speed_10m[windiest]),                                        // 最大風速 km/h
        Math.round(h.wind_direction_10m[windiest]),                                    // その風向き °
        round(d.hours.reduce((a, i) => a + h.temperature_2m[i], 0) / 24, 1),           // 平均気温 ℃
      ];
    }),
  };
}

const places = [];
for (const place of PLACES) {
  places.push(await fetchPlace(place));
  console.log(place[0], places.at(-1).days.length, '日');
}

const body = places.map(({ id, ja, en, days }) =>
  `  { id: '${id}', ja: '${ja}', en: '${en}', year: ${YEAR}, days: ${JSON.stringify(days)} },`).join('\n');
await writeFile(new URL('../src/places.js', import.meta.url), `// tools/fetch-places.mjs が作るファイル。手で直さない。
// Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0. 1時間ごとの値を1日ごとに集計し直した。
// 1日 = [日射 MJ/m², 日の重心のずれ(時間・朝が負), 雨 mm, 最大風速 km/h, 風向き °, 平均気温 ℃]
export const PLACES = [
${body}
];
`);
