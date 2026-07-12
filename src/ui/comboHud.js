// ComboHUD.cs 이식 — 트릭 팝업(팝인→홀드→떠오르며 페이드), 배수 표시, 점수.
// 애니메이션은 unscaled 시간 (슬로모/히트스톱 중에도 실시간 — 원본과 동일).

import { events } from "../core/events.js";
import { settings } from "../data/settings.js";
import { easeOutBack } from "../core/math.js";

const TRICK_COLOR = "#ffd940";
const BANK_COLOR = "#59ff8c";
const BAIL_COLOR = "#ff5959";

export class ComboHud {
  constructor(uiRoot) {
    this.root = uiRoot;

    this.scoreEl = document.createElement("div");
    this.scoreEl.className = "pixel-text";
    this.scoreEl.style.cssText =
      "position:absolute;top:14px;left:18px;font-size:24px;color:#fff;transition:transform 0.09s;";
    this.scoreEl.textContent = "SCORE   0";
    uiRoot.appendChild(this.scoreEl);

    this.multEl = document.createElement("div");
    this.multEl.className = "pixel-text";
    this.multEl.style.cssText =
      "position:absolute;top:20%;left:50%;transform:translateX(-50%);font-size:40px;color:#ffd940;text-align:center;display:none;";
    uiRoot.appendChild(this.multEl);

    this.popups = [];

    events.on("trick", ({ label, gained, multiplier, pending }) => {
      this.spawnPopup(`${label}   +${gained}`, TRICK_COLOR, 30);
      this.setCombo(multiplier, pending);
    });
    events.on("bank", ({ amount, total }) => {
      this.spawnPopup(`BANKED   +${amount.toLocaleString()}`, BANK_COLOR, 34);
      this.setScore(total);
      this.hideCombo();
    });
    events.on("bail", () => this.spawnPopup("BAILED!", BAIL_COLOR, 34));
    events.on("comboEnded", () => this.hideCombo());
    events.on("comboReset", () => {
      this.setScore(0);
      this.hideCombo();
    });
  }

  setCombo(multiplier, pending) {
    if (!settings.comboTextVisible) return;
    this.multEl.style.display = "block";
    this.multEl.innerHTML = `x${multiplier}<br/><span style="font-size:24px">${pending.toLocaleString()}</span>`;
    this.punch(this.multEl, 0.35);
  }

  hideCombo() {
    this.multEl.style.display = "none";
  }

  setScore(total) {
    this.scoreEl.textContent = `SCORE   ${total.toLocaleString()}`;
    this.punch(this.scoreEl, 0.3);
  }

  punch(el, strength) {
    el.animate(
      [
        { transform: `${el === this.multEl ? "translateX(-50%) " : ""}scale(1)` },
        { transform: `${el === this.multEl ? "translateX(-50%) " : ""}scale(${1 + strength})` },
        { transform: `${el === this.multEl ? "translateX(-50%) " : ""}scale(1)` },
      ],
      { duration: 180 },
    );
  }

  spawnPopup(text, color, size) {
    if (!settings.comboTextVisible) return;
    const el = document.createElement("div");
    el.className = "pixel-text";
    const jx = (Math.random() * 2 - 1) * 100;
    const jy = (Math.random() * 2 - 1) * 30;
    const tilt = (Math.random() * 2 - 1) * 7;
    el.style.cssText = `position:absolute;top:calc(38% + ${jy}px);left:calc(50% + ${jx}px);transform:translate(-50%,-50%);font-size:${size}px;color:${color};white-space:nowrap;`;
    el.textContent = text;
    this.root.appendChild(el);
    this.popups.push({ el, t: 0, tilt, jy });
  }

  clearPopups() {
    for (const p of this.popups) p.el.remove();
    this.popups = [];
  }

  /** unscaled dt */
  update(dt) {
    const POP = 0.22, HOLD = 0.55, FADE = 0.55;
    for (const p of [...this.popups]) {
      p.t += dt;
      const { el } = p;
      if (p.t < POP) {
        const k = p.t / POP;
        el.style.transform = `translate(-50%,-50%) scale(${easeOutBack(k).toFixed(3)}) rotate(${(p.tilt * (1 - k)).toFixed(1)}deg)`;
      } else if (p.t < POP + HOLD) {
        el.style.transform = "translate(-50%,-50%) scale(1)";
      } else if (p.t < POP + HOLD + FADE) {
        const k = (p.t - POP - HOLD) / FADE;
        el.style.transform = `translate(-50%, calc(-50% - ${(k * 110).toFixed(0)}px)) scale(${(1 + 0.15 * k).toFixed(3)})`;
        el.style.opacity = (1 - k).toFixed(2);
      } else {
        el.remove();
        this.popups.splice(this.popups.indexOf(p), 1);
      }
    }
  }
}
