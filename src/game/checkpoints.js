// Checkpoint.cs + CheckpointManager.cs 이식.
// 판정: 이전→현재 위치 선분이 게이트 원판을 통과하면 패스.

import * as THREE from "three";
import { events } from "../core/events.js";
import { settings } from "../data/settings.js";
import { CHECKPOINTS } from "../data/tuning.js";

const _p = new THREE.Vector3();

/** 원본 PassedThroughDisc 그대로 (순수 함수, 테스트 대상) */
export function passedThroughDisc(center, normal, radius, a, b) {
  const d0 = _p.copy(a).sub(center).dot(normal);
  const d1 = new THREE.Vector3().copy(b).sub(center).dot(normal);
  if (d0 * d1 > 0) return false;
  const denom = d0 - d1;
  if (Math.abs(denom) < 1e-8) return false;
  const t = d0 / denom;
  if (t < 0 || t > 1) return false;
  const hit = new THREE.Vector3().copy(a).lerp(b, t).sub(center);
  hit.addScaledVector(normal, -hit.dot(normal));
  return hit.lengthSq() <= radius * radius;
}

export class CheckpointManager {
  /**
   * @param {Array} checkpoints level.js가 만든 {object,pos,normal,radius,passed}
   * @param {object} rocket
   * @param {object} timer
   */
  constructor(checkpoints, rocket, timer) {
    this.checkpoints = checkpoints;
    this.rocket = rocket;
    this.timer = timer;
    this.lastPos = new THREE.Vector3();
    this.hasLast = false;
    this.targetDestroyed = false;
    this.completed = false;
    events.on("targetDestroyed", ({ primary }) => {
      if (primary && !this.targetDestroyed) {
        this.targetDestroyed = true;
        this.tryComplete();
      }
    });
    this.applyEnabledState();
  }

  get total() {
    return this.checkpoints.length;
  }

  get passed() {
    return this.checkpoints.filter((c) => c.passed).length;
  }

  get allPassed() {
    return this.passed >= this.total;
  }

  get remaining() {
    return this.checkpoints.filter((c) => !c.passed);
  }

  reset() {
    for (const c of this.checkpoints) {
      c.passed = false;
      c.object.visible = settings.checkpointsEnabled;
    }
    this.hasLast = false;
    this.targetDestroyed = false;
    this.completed = false;
    this.applyEnabledState();
  }

  applyEnabledState() {
    for (const c of this.checkpoints) c.object.visible = settings.checkpointsEnabled && !c.passed;
    this.timer.allowStop = !settings.checkpointsEnabled;
  }

  setEnabled(value) {
    settings.checkpointsEnabled = value;
    this.applyEnabledState();
    this.tryComplete();
  }

  fixedStep() {
    if (!settings.checkpointsEnabled || !this.rocket.alive) return;
    const pos = this.rocket.object.position;
    if (!this.hasLast) {
      this.lastPos.copy(pos);
      this.hasLast = true;
      return;
    }
    for (const c of this.checkpoints) {
      if (c.passed) continue;
      if (passedThroughDisc(c.pos, c.normal, c.radius, this.lastPos, pos)) {
        c.passed = true;
        c.object.visible = false;
        events.emit("checkpointPassed", c);
        if (this.allPassed) events.emit("allCheckpointsPassed");
        this.tryComplete();
      }
    }
    this.lastPos.copy(pos);
  }

  tryComplete() {
    if (this.completed) return;
    const cpOk = !settings.checkpointsEnabled || this.allPassed;
    const targetOk = !CHECKPOINTS.requireTarget || this.targetDestroyed;
    if (cpOk && targetOk) {
      this.completed = true;
      this.timer.allowStop = true;
      this.timer.forceStop();
      events.emit("runComplete");
    }
  }
}
