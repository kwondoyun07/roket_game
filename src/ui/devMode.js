// 데브모드 — 발사대 회전 중심 튜닝 도구.
// 콘솔에서 __game.dev() 로 토글. 켜면:
//   · 카메라를 고정 시점으로 전환 (포탑이 축을 중심으로 도는 게 그대로 보임)
//   · 회전축 시각화 (마젠타 = 요 축, 시안 = 피치 축, 노랑 = 발사대 중심)
//   · 방향키로 선택된 피벗을 "화면 기준"으로 이동 (Shift = ×10), 1/2 키로 요/피치 선택
//   · 패널의 [복사] 버튼으로 tuning.js에 붙여넣을 값 클립보드 복사

import * as THREE from "three";
import { LAUNCHER } from "../data/tuning.js";

const STEP = 0.01;
const _right = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export class DevMode {
  constructor(uiRoot, launcher, camera) {
    this.launcher = launcher;
    this.camera = camera;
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
    if (v) {
      // 자유 궤도 카메라 초기값: 발사대를 살짝 위에서 내려다봄
      const p = this.launcher.root.position;
      this.cam = { target: new THREE.Vector3(p.x, p.y + 1, p.z), yaw: 0, pitch: -85, dist: 13 };
      this.computeCam();
      this.render();
    } else if (window.__debugCam) {
      window.__debugCam = null;
    }
    console.log(v ? "[dev] ON — WASDQE 카메라 이동, JLIK 궤도, ZX 줌 / 방향키 피벗, 1·2·3 대상" : "[dev] OFF");
  }

  computeCam() {
    const c = this.cam;
    const yr = (c.yaw * Math.PI) / 180;
    const pr = (c.pitch * Math.PI) / 180;
    const fx = Math.cos(pr) * Math.sin(yr);
    const fy = Math.sin(pr);
    const fz = Math.cos(pr) * Math.cos(yr);
    window.__debugCam = {
      pos: [c.target.x - fx * c.dist, c.target.y - fy * c.dist, c.target.z - fz * c.dist],
      look: [c.target.x, c.target.y, c.target.z],
    };
  }

  handleCamKey(e) {
    const c = this.cam;
    if (!c) return false;
    const m = e.shiftKey ? 3 : 1;
    const pan = 0.6 * m, hgt = 0.6 * m, zoom = 1.2 * m, ang = 4 * m;
    const yr = (c.yaw * Math.PI) / 180;
    const fG = new THREE.Vector3(Math.sin(yr), 0, Math.cos(yr)); // 화면 전방(수평)
    const right = new THREE.Vector3(Math.cos(yr), 0, -Math.sin(yr)); // 화면 오른쪽
    switch (e.code) {
      case "KeyW": c.target.addScaledVector(fG, pan); break;
      case "KeyS": c.target.addScaledVector(fG, -pan); break;
      case "KeyD": c.target.addScaledVector(right, pan); break;
      case "KeyA": c.target.addScaledVector(right, -pan); break;
      case "KeyE": c.target.y += hgt; break;
      case "KeyQ": c.target.y -= hgt; break;
      case "KeyZ": c.dist = Math.max(1.5, c.dist - zoom); break;
      case "KeyX": c.dist += zoom; break;
      case "KeyL": c.yaw += ang; break;
      case "KeyJ": c.yaw -= ang; break;
      case "KeyI": c.pitch = Math.min(89, c.pitch + ang); break;
      case "KeyK": c.pitch = Math.max(-89, c.pitch - ang); break;
      default: return false;
    }
    this.computeCam();
    return true;
  }

  onKey(e) {
    if (!this.enabled) return;
    // 카메라 이동 키 먼저 (WASDQE/JLIK/ZX)
    if (this.handleCamKey(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const yaw = LAUNCHER.yawPivotOffset;
    const pitch = LAUNCHER.pitchPivotOffset;
    const turret = LAUNCHER.turretOffset;
    const step = (e.shiftKey ? 10 : 1) * STEP;
    let handled = true;

    // 화면 기준 축 (카메라 오른쪽/전방을 수평면에 투영)
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _right.y = 0;
    _right.normalize();
    this.camera.getWorldDirection(_fwd);
    _fwd.y = 0;
    _fwd.normalize();
    // 화면 기준 [x, z] 평면 이동 헬퍼 (요/포탑 공용)
    const moveXZ = (arr) => {
      if (e.code === "ArrowLeft") { arr[0] -= _right.x * step; arr[1] -= _right.z * step; }
      else if (e.code === "ArrowRight") { arr[0] += _right.x * step; arr[1] += _right.z * step; }
      else if (e.code === "ArrowUp") { arr[0] += _fwd.x * step; arr[1] += _fwd.z * step; }
      else if (e.code === "ArrowDown") { arr[0] -= _fwd.x * step; arr[1] -= _fwd.z * step; }
      else return false;
      return true;
    };

    if (e.code === "Digit1") this.target = "yaw";
    else if (e.code === "Digit2") this.target = "pitch";
    else if (e.code === "Digit3") this.target = "turret";
    else if (this.target === "yaw") handled = moveXZ(yaw);
    else if (this.target === "turret") handled = moveXZ(turret);
    else {
      // 피치 피벗 [y, z]: ↑↓ = 높이, ←→ = 포신 앞뒤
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
    const t = this.fmt(LAUNCHER.turretOffset);
    const sel = (name) => (this.target === name ? "▶" : "&nbsp;");
    this.panel.innerHTML = `
      <div style="color:#ff33ff;font-weight:bold;margin-bottom:6px;">DEV MODE — 회전 중심 튜닝 (고정 카메라)</div>
      <div>${sel("yaw")} <span style="color:#ff33ff">1. 요(좌우) 피벗</span> = ${y}</div>
      <div>${sel("pitch")} <span style="color:#33ffff">2. 피치(상하) 피벗</span> = ${p}</div>
      <div>${sel("turret")} <span style="color:#33ff55">3. 포탑 위치</span> = ${t}</div>
      <div style="opacity:0.75;margin-top:6px;">
        <b>피벗</b> 방향키 이동 · Shift ×10 · 1/2/3 대상 선택<br/>
        <b>카메라</b> WASD 이동 · Q/E 하강/상승 · Z/X 줌 · J/L 좌우회전 · I/K 상하회전<br/>
        <span style="color:#ffd940">노랑</span>=발사대 중심 ·
        <span style="color:#33ff55">초록</span>=포탑 중심 ·
        <span style="color:#ff33ff">마젠타</span>=요 축 ·
        <span style="color:#33ffff">시안</span>=피치 축<br/>
        포탑(초록)을 발사대(노랑)에 맞추고, 축(마젠타)도 노랑에 맞추면 완전 중심 회전
      </div>
      <button id="dev-copy" style="margin-top:8px;font:inherit;padding:3px 10px;cursor:pointer;background:#222;color:#fff;border:1px solid #666;">tuning.js 값 복사</button>
      <button id="dev-close" style="margin-top:8px;margin-left:6px;font:inherit;padding:3px 10px;cursor:pointer;background:#222;color:#fff;border:1px solid #666;">닫기</button>
    `;
    this.panel.querySelector("#dev-copy").onclick = () => {
      const text =
        `  yawPivotOffset: ${this.fmt(LAUNCHER.yawPivotOffset)},\n` +
        `  pitchPivotOffset: ${this.fmt(LAUNCHER.pitchPivotOffset)},\n` +
        `  turretOffset: ${this.fmt(LAUNCHER.turretOffset)},`;
      navigator.clipboard?.writeText(text);
      console.log("[dev] 클립보드에 복사됨:\n" + text);
    };
    this.panel.querySelector("#dev-close").onclick = () => this.setEnabled(false);
  }
}
