// 타이머(우상단), 연료, 체크포인트 진행 표시.

import { settings } from "../data/settings.js";

export class Hud {
  constructor(uiRoot, timer, fuel, checkpoints) {
    this.timer = timer;
    this.fuel = fuel;
    this.checkpoints = checkpoints;

    this.el = document.createElement("div");
    this.el.style.cssText = "position:absolute;top:14px;right:18px;text-align:right;font-size:22px;";
    this.el.className = "pixel-text";
    this.timerEl = document.createElement("div");
    this.fuelEl = document.createElement("div");
    this.fuelEl.style.cssText = "font-size:16px;opacity:0.9;margin-top:4px;";
    this.progressEl = document.createElement("div");
    this.progressEl.style.cssText = "font-size:16px;color:#8fffb0;margin-top:4px;";
    this.el.append(this.timerEl, this.fuelEl, this.progressEl);
    uiRoot.appendChild(this.el);
  }

  update() {
    this.timerEl.textContent = this.timer.format();
    this.fuelEl.textContent = `Fuel used: ${Math.floor(this.fuel.used)}`;
    this.progressEl.textContent = settings.checkpointsEnabled
      ? `Collected: ${this.checkpoints.passed}/${this.checkpoints.total}`
      : "";
  }
}
