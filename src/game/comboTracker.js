// ComboTracker.cs 이식 — 회전 트릭(FLIP/SPIN/ROLL) + 근접 통과, 배수/뱅크/베일.

import * as THREE from "three";
import { COMBO } from "../data/tuning.js";
import { events } from "../core/events.js";
import { time } from "../core/time.js";
import { clamp01, lerp } from "../core/math.js";

const _dq = new THREE.Quaternion();
const _inv = new THREE.Quaternion();
const _axis = new THREE.Vector3();

/** 델타 쿼터니언 → 로컬 각변위 벡터(도). 원본 TrackRotation의 수식. (테스트 대상) */
export function localAngularDelta(prevQuat, curQuat) {
  _dq.copy(curQuat).multiply(_inv.copy(prevQuat).invert());
  // angle-axis 추출
  let angle = 2 * Math.acos(Math.min(1, Math.abs(_dq.w)));
  const s = Math.sqrt(Math.max(0, 1 - _dq.w * _dq.w));
  if (s < 1e-9 || !isFinite(angle)) return new THREE.Vector3();
  _axis.set(_dq.x / s, _dq.y / s, _dq.z / s);
  if (_dq.w < 0) _axis.negate(); // 최단 회전으로 정규화
  let deg = THREE.MathUtils.radToDeg(angle);
  if (deg > 180) deg -= 360;
  const worldVec = _axis.multiplyScalar(deg);
  return worldVec.applyQuaternion(_inv.copy(curQuat).invert());
}

export class ComboTracker {
  constructor(rocket, world) {
    this.rocket = rocket;
    this.world = world;
    this.prevRot = new THREE.Quaternion();
    this.spinAccum = new THREE.Vector3();
    this.multiplier = 0;
    this.pendingScore = 0;
    this.totalScore = 0;
    this.comboTimer = 0;
    this.comboActive = false;
    this.nearby = new Map(); // colliderId -> minDistance
    events.on("rocketCollision", () => this.bail());
  }

  reset() {
    this.prevRot.copy(this.rocket.object.quaternion);
    this.spinAccum.set(0, 0, 0);
    this.multiplier = 0;
    this.pendingScore = 0;
    this.totalScore = 0;
    this.comboTimer = 0;
    this.comboActive = false;
    this.nearby.clear();
    events.emit("comboReset");
  }

  fixedStep(dt) {
    if (!this.rocket.alive || this.rocket.kinematic) {
      this.prevRot.copy(this.rocket.object.quaternion);
      return;
    }
    this.trackRotation();
    this.trackNearMisses();
    this.tickCombo(dt);
  }

  trackRotation() {
    const cur = this.rocket.object.quaternion;
    const local = localAngularDelta(this.prevRot, cur);
    this.prevRot.copy(cur);
    if (!isFinite(local.x)) return;
    this.spinAccum.add(local);
    this.countTurns("x", "FLIP!", COMBO.flipPoints);
    this.countTurns("z", "SPIN!", COMBO.spinPoints);
    this.countTurns("y", "ROLL!", COMBO.rollPoints);
  }

  countTurns(axis, label, points) {
    while (Math.abs(this.spinAccum[axis]) >= 360) {
      this.spinAccum[axis] -= 360 * Math.sign(this.spinAccum[axis]);
      this.addTrick(label, points);
    }
  }

  trackNearMisses() {
    const speed = this.rocket.speed;
    const pos = this.rocket.object.position;
    const stillNear = speed >= COMBO.nearMissMinSpeed
      ? this.world.nearbyColliders(pos, COMBO.nearMissRadius)
      : new Map();
    for (const [id, info] of stillNear) {
      const prev = this.nearby.get(id);
      if (prev === undefined || info.distance < prev) this.nearby.set(id, info.distance);
    }
    for (const [id, minDist] of [...this.nearby]) {
      if (!stillNear.has(id)) {
        this.nearby.delete(id);
        this.resolveNearMiss(minDist);
      }
    }
  }

  resolveNearMiss(minDistance) {
    const closeness = 1 - clamp01(minDistance / COMBO.nearMissRadius);
    if (closeness < 0.15) return;
    const basePoints = Math.round(lerp(50, 250, closeness));
    const label = closeness > 0.8 ? "INSANE FLYBY!" : closeness > 0.5 ? "CLOSE CALL!" : "FLYBY!";
    this.addTrick(label, basePoints);
  }

  addTrick(label, basePoints) {
    if (!this.comboActive) {
      this.comboActive = true;
      this.multiplier = 0;
      this.pendingScore = 0;
    }
    this.multiplier++;
    const gained = basePoints * this.multiplier;
    this.pendingScore += gained;
    this.comboTimer = COMBO.comboDuration;
    events.emit("trick", { label, gained, multiplier: this.multiplier, pending: this.pendingScore });
    events.emit("trauma", COMBO.traumaPerTrick + (this.multiplier - 1) * COMBO.traumaPerMultiplier);
    if (COMBO.hitStopEveryNthMultiplier > 0 && this.multiplier % COMBO.hitStopEveryNthMultiplier === 0) {
      time.hitStop(COMBO.hitStopDuration, COMBO.hitStopTimeScale);
    }
  }

  tickCombo(dt) {
    if (!this.comboActive) return;
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.bank();
  }

  bank() {
    this.totalScore += this.pendingScore;
    events.emit("bank", { amount: this.pendingScore, total: this.totalScore });
    events.emit("trauma", COMBO.bankTrauma);
    this.resetCombo();
  }

  bail() {
    if (this.comboActive && this.pendingScore > 0) {
      events.emit("bail");
    }
    events.emit("trauma", COMBO.bailTrauma);
    time.hitStop(COMBO.hitStopDuration * 1.5, COMBO.hitStopTimeScale);
    this.resetCombo();
  }

  resetCombo() {
    this.comboActive = false;
    this.multiplier = 0;
    this.pendingScore = 0;
    this.comboTimer = 0;
    this.spinAccum.set(0, 0, 0);
    this.nearby.clear();
    events.emit("comboEnded");
  }
}
