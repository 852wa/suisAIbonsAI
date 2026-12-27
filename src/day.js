// 1日。植物に届くのはこの5つだけ。
//   sun  0〜1   光の量
//   side -1〜1  光の来た側(負 = 左・朝、正 = 右・夕)
//   rain 0〜1   雨
//   wind -1〜1  風(正 = 右へ吹く)
//   warm 0〜1   暖かさ
import { clamp, exp, sin, abs, PI } from './math.js';

export const LANES = ['sun', 'side', 'rain', 'wind', 'warm'];
export const SIGNED = { side: true, wind: true };
export const NEUTRAL = Object.freeze({ sun: 0.5, side: 0, rain: 0.25, wind: 0, warm: 0.6 });

export function makeDay(values = {}) {
  const day = {};
  for (const lane of LANES) {
    const v = Number(values[lane] ?? NEUTRAL[lane]);
    day[lane] = clamp(Number.isFinite(v) ? v : NEUTRAL[lane], SIGNED[lane] ? -1 : 0, 1);
  }
  if (values.note) day.note = String(values.note).slice(0, 400);
  return day;
}

/** 気象の記録 [日射, 重心のずれ, 雨, 風速, 風向き, 気温] を1日に直す */
export function fromWeather([mj, lean, mm, kmh, from, celsius]) {
  const across = sin((from * PI) / 180);           // 東風なら 1。東を左に見る向き(南向き)なので右へ吹く
  return makeDay({
    sun: mj / 30,
    side: lean / 0.8,
    rain: 1 - exp(-mm / 12),
    wind: (kmh / 45) * (across < 0 ? -1 : 1) * (0.4 + 0.6 * abs(across)),
    warm: (celsius + 8) / 40,
  });
}

const DAY_MS = 86400000;
/** 'YYYY-MM-DD' を時差の影響を受けない日付として扱う */
export const parseDate = (iso) => new Date(`${iso}T00:00:00Z`);
export const isoDate = (date) => date.toISOString().slice(0, 10);
export const dateAt = (startIso, index) => new Date(parseDate(startIso).getTime() + index * DAY_MS);
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / DAY_MS);

