// GameTimer.cs 이식 — 최초 Space에 시작, 조건부 정지.

import { input } from "../core/input.js";

export class GameTimer {
  constructor() {
    this.elapsed = 0;
    this.running = false;
    this.started = false;
    this.allowStop = true;
  }

  reset() {
    this.elapsed = 0;
    this.running = false;
    this.started = false;
  }

  /** scaled dt로 매 프레임 */
  update(dt) {
    if (!this.started && input.justPressed("Space")) {
      this.started = true;
      this.running = true;
    }
    if (this.running) this.elapsed += dt;
  }

  stopTimer() {
    if (this.allowStop) this.running = false;
  }

  forceStop() {
    this.running = false;
  }

  format() {
    const m = Math.floor(this.elapsed / 60);
    const s = this.elapsed - m * 60;
    return `${m}:${s.toFixed(2).padStart(5, "0")}`;
  }
}
