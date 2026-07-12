// SpeedFOV.cs 이식 — 속도 기반 FOV + 부스트 럼블 + 펀치.

import * as THREE from "three";
import { SPEED_FOV } from "../data/tuning.js";
import { events } from "../core/events.js";
import { time } from "../core/time.js";
import { clamp01, lerp, moveTowards } from "../core/math.js";

export class SpeedFov {
  constructor(camera, rocket) {
    this.camera = camera;
    this.rocket = rocket;
    this.punch = 0;
    this.shownFov = SPEED_FOV.baseFov;
    camera.fov = SPEED_FOV.baseFov;
    camera.updateProjectionMatrix();
    events.on("fovPunch", (deg) => (this.punch += deg));
  }

  update(unscaledDt) {
    const speed = this.rocket ? this.rocket.speed : 0;
    const thrusting = this.rocket?.isThrusting ?? false;
    const t = Math.pow(clamp01(speed / Math.max(0.01, SPEED_FOV.speedForMaxFov)), SPEED_FOV.speedCurve);
    let target = lerp(SPEED_FOV.baseFov, SPEED_FOV.maxFov, t);
    if (thrusting) {
      target += SPEED_FOV.boostBonus;
      if (SPEED_FOV.rumbleAmplitude > 0) {
        target += Math.sin(time.unscaledElapsed * SPEED_FOV.rumbleSpeed) * SPEED_FOV.rumbleAmplitude;
      }
    }
    target += this.punch;
    this.shownFov = lerp(this.shownFov, target, 1 - Math.exp(-SPEED_FOV.responsiveness * unscaledDt));
    this.camera.fov = this.shownFov;
    this.camera.updateProjectionMatrix();
    this.punch = moveTowards(this.punch, 0, SPEED_FOV.punchDecay * unscaledDt);
  }
}
