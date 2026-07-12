// CameraShake.cs 이식 — 트라우마 기반 셰이크 + 속도 럼블.
// rig가 카메라 자세를 만든 뒤 로컬 오프셋으로 적용한다 (LateUpdate 순서 대응).

import * as THREE from "three";
import { SHAKE } from "../data/tuning.js";
import { events } from "../core/events.js";
import { perlin1, clamp01, inverseLerp } from "../core/math.js";

const _off = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export class CameraShake {
  constructor(camera, rocket) {
    this.camera = camera;
    this.rocket = rocket;
    this.trauma = 0;
    this.rumble = 0;
    this.seed = 13.7;
    this.noiseT = 0;
    events.on("trauma", (amount) => this.addTrauma(amount));
  }

  addTrauma(amount) {
    if (this.trauma <= 0.0001 && this.rumble <= 0.0001) {
      this.seed = Math.random() * 100;
      this.noiseT = 0;
    }
    this.trauma = clamp01(this.trauma + amount);
  }

  sharpNoise(channel) {
    const f = perlin1(this.seed + channel * 37.3 + this.noiseT) * 2 - 1;
    return Math.sign(f) * Math.pow(Math.abs(f), 1 / SHAKE.sharpness);
  }

  /** rig.update 이후, unscaled dt로 호출 */
  apply(unscaledDt) {
    const speed = this.rocket ? this.rocket.speed : 0;
    const t = clamp01(inverseLerp(SHAKE.rumbleStartSpeed, SHAKE.rumbleFullSpeed, speed));
    this.rumble = Math.pow(t, SHAKE.rumbleCurve) * SHAKE.maxRumble;

    const amount = clamp01(Math.pow(this.trauma, SHAKE.traumaExponent) + this.rumble);
    if (amount <= 0.0001) return;

    this.noiseT += SHAKE.frequency * unscaledDt * 0.05; // perlin1 스케일 보정
    _off.set(this.sharpNoise(0), this.sharpNoise(1), 0).multiplyScalar(SHAKE.maxPositionShake * amount);
    _e.set(
      THREE.MathUtils.degToRad(this.sharpNoise(2) * SHAKE.maxRotationShake * amount),
      THREE.MathUtils.degToRad(this.sharpNoise(3) * SHAKE.maxRotationShake * amount),
      THREE.MathUtils.degToRad(this.sharpNoise(4) * SHAKE.maxRotationShake * amount),
    );
    _q.setFromEuler(_e);
    // 카메라 로컬 축 기준 오프셋
    _off.applyQuaternion(this.camera.quaternion);
    this.camera.position.add(_off);
    this.camera.quaternion.multiply(_q);

    this.trauma = Math.max(0, this.trauma - SHAKE.decay * unscaledDt);
  }
}
