// 타이머(우상단), 연료, 체크포인트 진행 표시 + 폭발/완주 시 재시작 안내 배너.

import { settings } from "../data/settings.js";
import { events } from "../core/events.js";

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

    // 중앙 재시작 안내 배너 (폭발/완주 시)
    this.banner = document.createElement("div");
    this.banner.className = "pixel-text";
    this.banner.style.cssText =
      "position:absolute;top:38%;left:50%;transform:translate(-50%,-50%);text-align:center;" +
      "display:none;pointer-events:none;line-height:1.5;";
    uiRoot.appendChild(this.banner);

    events.on("rocketDestroyed", () => {
      this.showBanner("CRASHED", "#ff5959");
    });
    events.on("runComplete", () => {
      this.showBanner("FINISHED!", "#59ff8c");
    });
    events.on("restart", () => this.hideBanner());
    events.on("launched", () => this.hideBanner());
  }

  showBanner(title, color) {
    this.banner.innerHTML =
      `<div style="font-size:52px;color:${color}">${title}</div>` +
      `<div style="font-size:24px;color:#fff;margin-top:8px;">Press <span style="color:#ffd940">R</span> to restart</div>`;
    this.banner.style.display = "block";
  }

  hideBanner() {
    this.banner.style.display = "none";
  }

  update() {
    this.timerEl.textContent = this.timer.format();
    this.fuelEl.textContent = `Fuel used: ${Math.floor(this.fuel.used)}`;
    this.progressEl.textContent = settings.checkpointsEnabled
      ? `Collected: ${this.checkpoints.passed}/${this.checkpoints.total}`
      : "";
  }
}
