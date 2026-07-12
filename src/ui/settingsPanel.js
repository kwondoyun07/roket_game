// MovementSettingsUI.cs 이식 — Tab으로 설정+튜토리얼 패널, 열려 있는 동안 일시정지.

import { settings, saveSettings } from "../data/settings.js";
import { TUTORIAL_TEXT } from "../data/tuning.js";
import { input } from "../core/input.js";
import { time } from "../core/time.js";

const ACCENT = "#ffd940";

export class SettingsPanel {
  constructor(uiRoot, { checkpointManager } = {}) {
    this.checkpointManager = checkpointManager;
    this.open = false;
    this.entries = [];

    this.wrap = document.createElement("div");
    this.wrap.className = "panel";
    this.wrap.style.cssText =
      "position:absolute;top:30px;left:30px;display:none;gap:20px;flex-direction:row;font-size:15px;";

    this.panel = this.buildScrollPanel(440);
    this.tutorial = this.buildScrollPanel(420);
    this.wrap.append(this.panel.outer, this.tutorial.outer);
    uiRoot.appendChild(this.wrap);

    this.addTitle(this.panel.content, "SETTINGS  (Tab)");
    this.addToggle("Camera follow mode", "followHeading");
    this.addToggle("Align heading to camera", "alignHeadingToCamera");
    this.addToggle("Align all axes", "alignAllAxes");
    this.addToggle("Mouse free-look (LMB)", "mouseFreeLook");
    this.addToggle("Camera free by default", "cameraFreeByDefault");
    this.addToggle("Latch turn axis", "latchTurnAxis");
    this.addToggle("Chain-lock steering", "chainLatchSteering");
    this.addToggle("Per-axis latch", "perAxisLatch");
    this.addToggle("Turn relative to camera when facing it", "cameraRelativeYaw");
    this.addToggle("Aerodynamics", "aeroEnabled");
    this.addToggle("Invert pitch", "invertPitch");
    this.addToggle("Invert yaw", "invertYaw");
    this.addToggle("Combo text", "comboTextVisible");
    this.addToggle("Retro pixel filter", "retroFilter");
    this.addToggle("Enemy missiles", "enemyMissiles");
    this.addToggle("Checkpoints", "checkpointsEnabled", (v) => {
      this.checkpointManager?.setEnabled(v);
    });
    this.addSlider("Thrust", 15, 50, "thrustForce");
    this.addSlider("Rotation speed", 100, 300, "turnSpeed");

    this.addTitle(this.tutorial.content, "TUTORIAL");
    const tut = document.createElement("div");
    tut.style.cssText = "white-space:pre-wrap;line-height:1.5;font-size:14px;";
    tut.textContent = TUTORIAL_TEXT;
    this.tutorial.content.appendChild(tut);
  }

  buildScrollPanel(width) {
    const outer = document.createElement("div");
    outer.style.cssText = `width:${width}px;max-height:78vh;background:rgba(0,0,0,0.72);overflow-y:auto;padding:16px;border:1px solid rgba(255,255,255,0.15);`;
    const content = document.createElement("div");
    content.style.cssText = "display:flex;flex-direction:column;gap:8px;";
    outer.appendChild(content);
    return { outer, content };
  }

  addTitle(parent, text) {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText = `font-size:22px;font-weight:bold;color:${ACCENT};margin-bottom:6px;`;
    parent.appendChild(el);
  }

  addToggle(label, prop, onChange) {
    const btn = document.createElement("button");
    btn.style.cssText =
      "background:rgba(255,255,255,0.08);border:none;color:#fff;padding:10px 14px;text-align:left;cursor:pointer;font:inherit;";
    const render = () => {
      const v = settings[prop];
      btn.innerHTML = `${label}:  <b style="color:${v ? "#5bff8c" : "#ff6b6b"}">${v ? "ON" : "OFF"}</b>`;
    };
    btn.onclick = () => {
      settings[prop] = !settings[prop];
      onChange?.(settings[prop]);
      render();
      saveSettings();
    };
    this.entries.push(render);
    render();
    this.panel.content.appendChild(btn);
  }

  addSlider(label, min, max, prop) {
    const wrap = document.createElement("div");
    const lab = document.createElement("div");
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = min;
    slider.max = max;
    slider.step = "any";
    slider.style.cssText = `width:100%;accent-color:${ACCENT};`;
    const render = () => {
      slider.value = settings[prop];
      lab.textContent = `${label}: ${Math.round(settings[prop])}`;
    };
    slider.oninput = () => {
      settings[prop] = parseFloat(slider.value);
      lab.textContent = `${label}: ${Math.round(settings[prop])}`;
      saveSettings();
    };
    this.entries.push(render);
    render();
    wrap.append(lab, slider);
    this.panel.content.appendChild(wrap);
  }

  setOpen(value) {
    this.open = value;
    this.wrap.style.display = value ? "flex" : "none";
    time.paused = value;
    if (value) {
      input.releaseLock();
      for (const r of this.entries) r();
    } else {
      input.requestLock();
    }
  }

  /** 매 프레임 */
  update() {
    if (input.justPressed("Tab")) this.setOpen(!this.open);
    // 패널이 닫혀 있을 때: 포인터락이 풀려 있으면 일시정지 (Esc 이탈·시작 전 안전 처리)
    // allowUnlockedPlay는 자동화 테스트용 우회 플래그.
    if (!this.open) {
      time.paused = !input.pointerLocked && !this.allowUnlockedPlay;
    }
  }
}
