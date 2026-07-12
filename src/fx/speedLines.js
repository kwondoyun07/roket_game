// SpeedLines.cs 이식 — 프로시저럴 방사형 스트릭 텍스처를 DOM 오버레이로 표시.
// 원본과 동일한 sin 해시/밀도/샤프니스 알고리즘.

import { SPEED_LINES } from "../data/tuning.js";
import { clamp01, lerp, smoothStep } from "../core/math.js";

function hash(n) {
  const x = Math.sin(n * 12.9898) * 43758.547;
  return x - Math.floor(x);
}

export class SpeedLines {
  constructor(uiRoot, rocket) {
    this.rocket = rocket;
    this.shown = 0;
    const size = SPEED_LINES.textureSize;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x + 0.5) / size - 0.5;
        const ny = (y + 0.5) / size - 0.5;
        const rad = Math.sqrt(nx * nx + ny * ny) * 2;
        const ang = (Math.atan2(ny, nx) / (Math.PI * 2) + 0.5) * SPEED_LINES.lineCount;
        const sector = Math.floor(ang);
        const frac = ang - sector;
        const has = hash(sector) < SPEED_LINES.density ? 1 : 0;
        const sharp = Math.pow(1 - Math.abs(frac - 0.5) * 2, SPEED_LINES.sharpness);
        const inner = smoothStep(lerp(0.15, 0.6, hash(sector + 7.3)), 1, rad);
        const a = clamp01(has * sharp * inner);
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    this.el = document.createElement("div");
    this.el.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:50;background-size:cover;background-position:center;opacity:0;";
    this.el.style.backgroundImage = `url(${canvas.toDataURL()})`;
    uiRoot.appendChild(this.el);
  }

  update(unscaledDt) {
    const speed = this.rocket.speed;
    const thrusting = this.rocket.isThrusting;
    let t = clamp01((speed - SPEED_LINES.startSpeed) / Math.max(0.01, SPEED_LINES.fullSpeed - SPEED_LINES.startSpeed));
    if (thrusting) t = clamp01(t + SPEED_LINES.boostBoost);
    this.shown = lerp(this.shown, t, 1 - Math.exp(-SPEED_LINES.responsiveness * unscaledDt));
    this.el.style.opacity = (this.shown * SPEED_LINES.maxAlpha).toFixed(3);
    const s = 1 + SPEED_LINES.zoomAmount * this.shown;
    this.el.style.transform = `scale(${s.toFixed(3)})`;
  }
}
