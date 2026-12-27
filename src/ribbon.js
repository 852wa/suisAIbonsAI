// 日々の帯。1日ずつ左から右へ並べる。なぞると書き換わり、上の目盛りを引くと時間が動く。
import { LANES, SIGNED, dateAt } from './day.js';
import { clamp } from './math.js';

const HEAD = 22, LANE = 21, GAP = 6, LEFT = 58, RIGHT = 6;
export const RIBBON_HEIGHT = HEAD + LANES.length * (LANE + GAP);
const INK = '#1c1c1c', FAINT = 'rgba(0,0,0,.18)', MARK = '#c9c9c9';
const FONT = '"Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", system-ui, sans-serif';

export class Ribbon {
  constructor(canvas) { this.canvas = canvas; }

  resize(width, ratio) {
    this.width = width;
    this.ratio = ratio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(RIBBON_HEIGHT * ratio);
    this.canvas.style.height = `${RIBBON_HEIGHT}px`;
  }

  column(count) { return Math.min(22, (this.width - LEFT - RIGHT) / count); }

  draw(days, { start, selected = -1, upto = days.length, now = days.length, original = null, monthName, laneNames }) {
    const ctx = this.canvas.getContext('2d'), step = this.column(days.length), end = LEFT + step * days.length;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, RIBBON_HEIGHT);
    const w = Math.max(0.8, step * 0.78);

    if (selected >= 0) {
      ctx.fillStyle = MARK;
      ctx.fillRect(LEFT + selected * step - 1, HEAD - 5, Math.max(3, step + 1), RIBBON_HEIGHT - HEAD + 5);
    }
    ctx.font = `600 11px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    let month = -1;
    for (let i = 0; i < days.length; i++) {
      const date = dateAt(start, i);
      if (date.getUTCMonth() === month) continue;
      month = date.getUTCMonth();
      ctx.fillStyle = FAINT;
      ctx.fillRect(LEFT + i * step - 0.5, 2, 1, RIBBON_HEIGHT);
      ctx.fillStyle = INK;
      if (end - (LEFT + i * step) > 26) ctx.fillText(monthName(date), LEFT + i * step + 4, 12);
    }

    LANES.forEach((lane, row) => {
      const top = HEAD + row * (LANE + GAP), signed = SIGNED[lane];
      const zero = signed ? top + LANE / 2 : lane === 'rain' ? top : top + LANE;
      ctx.fillStyle = FAINT;
      ctx.fillRect(LEFT, zero - 0.5, end - LEFT, 1);
      ctx.fillStyle = INK;
      for (let i = 0; i < Math.min(days.length, upto); i++) {
        ctx.globalAlpha = i < now ? 1 : 0.28;
        const v = days[i][lane];
        ctx.fillRect(LEFT + i * step, zero, w, signed ? (-v * LANE) / 2 : lane === 'rain' ? v * LANE : -v * LANE);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'right';
      ctx.fillText(laneNames[row], LEFT - 8, top + LANE / 2 + 4);
    });

    if (original) {                                               // 書き換えた日のしるし
      ctx.fillStyle = '#8a8a8a';
      days.forEach((day, i) => {
        if (original[i] && LANES.some((lane) => Math.abs(original[i][lane] - day[lane]) > 0.002)) ctx.fillRect(LEFT + i * step, HEAD - 5, w, 3);
      });
    }
    if (now < days.length) {
      ctx.fillStyle = INK;
      ctx.fillRect(LEFT + now * step - 1, 0, 2, RIBBON_HEIGHT);
    }
  }

  /** 画面の位置から、どの日のどの段かを調べる。lane が null なら、上の目盛り */
  hit(x, y, count) {
    const index = clamp(Math.floor((x - LEFT) / this.column(count)), 0, count - 1);
    const lane = y < HEAD - 4 ? null : LANES[clamp(Math.floor((y - HEAD) / (LANE + GAP)), 0, LANES.length - 1)];
    return { index, lane, value: lane && this.valueAt(lane, y) };
  }

  valueAt(lane, y) {
    const v = clamp((y - HEAD - LANES.indexOf(lane) * (LANE + GAP)) / LANE);
    return SIGNED[lane] ? 1 - 2 * v : lane === 'rain' ? v : 1 - v;
  }
}
