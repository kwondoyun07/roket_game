// 데브모드 — 발사대 회전 중심 튜닝 도구.
// 콘솔에서 __game.dev() 로 토글. 켜면:
//   · 회전축 시각화 (마젠타 세로선 = 요 축, 시안 가로선 = 피치 축)
//   · 방향키로 선택된 피벗 이동 (Shift = ×10), 1/2 키로 요/피치 선택
//   · 패널의 [복사] 버튼으로 tuning.js에 붙여넣을 값 클립보드 복사

import { LAUNCHER } from "../data/tuning.js";

const STEP = 0.01;

export class DevMode {
  constructor(uiRoot, launcher) {
    this.launcher = launcher;
    this.enabled = false;
    this.target = "yaw"; // "yaw" | "pitch"

    this.panel = document.createElement("div");
    this.panel.className = "panel";
    this.panel.style.cssText =
      "position:absolute;bottom:16px;left:16px;display:none;background:rgba(10,10,14,0.85);" +
      "border:1px solid #ff33ff;padding:12px 14px;font:13px/1.6 Consolas,monospace;color:#fff;z-index:80;";
    uiRoot.appendChild(this.panel);

    window.addEventListener("keydown", (e) => this.onKey(e), { capture: true });
  }

  setEnabled(v) {
    this.enabled = v;
    this.panel.style.display = v ? "block" : "none";
    this.launcher.setPivotVizVisible(v);
    if (v) this.render();
    console.log(v ? "[dev] ON — 방향키로 피벗 이동, 1=요 2=피치, Shift=×10" : "[dev] OFF");
  }

  onKey(e) {
    if (!this.enabled) return;
    const yaw = LAUNCHER.yawPivotOffset;
    const pitch = LAUNCHER.pitchPivotOffset;
    const step = (e.shiftKey ? 10 : 1) * STEP;
    let handled = true;

    if (e.code === "Digit1") this.target = "yaw";
    else if (e.code === "Digit2") this.target = "pitch";
    else if (this.target === "yaw") {
      // 요 피벗 [x, z]: ←→ = x, ↑↓ = z
      if (e.code === "ArrowLeft") yaw[0] -= step;
      else if (e.code === "ArrowRight") yaw[0] += step;
      else if (e.code === "ArrowUp") yaw[1] -= step;
      else if (e.code === "ArrowDown") yaw[1] += step;
      else handled = false;
    } else {
      // 피치 피벗 [y, z]: ↑↓ = y(높이), ←→ = z(앞뒤)
      if (e.code === "ArrowUp") pitch[0] += step;
      else if (e.code === "ArrowDown") pitch[0] -= step;
      else if (e.code === "ArrowLeft") pitch[1] -= step;
      else if (e.code === "ArrowRight") pitch[1] += step;
      else handled = false;
    }
    if (!handled) return;
    e.preventDefault();
    e.stopPropagation();
    this.launcher.applyAim();
    if (!this.launcher.fired) this.launcher.snapRocketToMuzzle();
    this.render();
  }

  fmt(arr) {
    return `[${arr.map((v) => +v.toFixed(3)).join(", ")}]`;
  }

  render() {
    const y = this.fmt(LAUNCHER.yawPivotOffset);
    const p = this.fmt(LAUNCHER.pitchPivotOffset);
    const sel = (t) => (this.target === t ? "▶" : "&nbsp;");
    this.panel.innerHTML = `
      <div style="color:#ff33ff;font-weight:bold;margin-bottom:6px;">DEV MODE — 회전 중심 튜닝</div>
      <div>${sel("yaw")} <span style="color:#ff33ff">1. 요(좌우) 피벗 [x, z]</span> = ${y}</div>
      <div>${sel("pitch")} <span style="color:#33ffff">2. 피치(상하) 피벗 [y, z]</span> = ${p}</div>
      <div style="opacity:0.75;margin-top:6px;">방향키: 이동 · Shift: ×10 · 1/2: 대상 선택</div>
      <button id="dev-copy" style="margin-top:8px;font:inherit;padding:3px 10px;cursor:pointer;background:#222;color:#fff;border:1px solid #666;">tuning.js 값 복사</button>
      <button id="dev-close" style="margin-top:8px;margin-left:6px;font:inherit;padding:3px 10px;cursor:pointer;background:#222;color:#fff;border:1px solid #666;">닫기</button>
    `;
    this.panel.querySelector("#dev-copy").onclick = () => {
      const text = `  yawPivotOffset: ${this.fmt(LAUNCHER.yawPivotOffset)},\n  pitchPivotOffset: ${this.fmt(LAUNCHER.pitchPivotOffset)},`;
      navigator.clipboard?.writeText(text);
      console.log("[dev] 클립보드에 복사됨:\n" + text);
    };
    this.panel.querySelector("#dev-close").onclick = () => this.setEnabled(false);
  }
}
