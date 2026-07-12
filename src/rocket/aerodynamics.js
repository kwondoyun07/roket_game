// RocketAerodynamics.cs 이식 — 속도가 기수 방향으로 휘어지는 유사 양력 + 측면 드래그.

import * as THREE from "three";
import { AERO } from "../data/tuning.js";
import { settings } from "../data/settings.js";

const _vhat = new THREE.Vector3();
const _nose = new THREE.Vector3();
const _redirect = new THREE.Vector3();
const _axial = new THREE.Vector3();
const _lateral = new THREE.Vector3();

export function applyAerodynamics(rocket) {
  if (!settings.aeroEnabled || rocket.kinematic || !rocket.alive) return;
  const vel = rocket.velocity;
  const speed = vel.length();
  if (speed < 0.01) return;

  _vhat.copy(vel).divideScalar(speed);
  _nose.copy(rocket.noseDir);
  if (AERO.bidirectional && _nose.dot(vel) < 0) _nose.negate();

  // 기수 방향에서 진행 방향 성분을 뺀 "재정렬" 벡터
  _redirect.copy(_nose).addScaledVector(_vhat, -_nose.dot(_vhat));
  const dyn = Math.pow(Math.max(0, speed - AERO.minSpeed), AERO.speedPower);
  _redirect.multiplyScalar(AERO.liftStrength * dyn);
  if (_redirect.length() > AERO.maxLiftAccel) _redirect.setLength(AERO.maxLiftAccel);
  rocket.accel.add(_redirect);

  // 축/측면 드래그
  _axial.copy(_nose).multiplyScalar(vel.dot(_nose));
  _lateral.copy(vel).sub(_axial);
  if (AERO.lateralDrag > 0) rocket.accel.addScaledVector(_lateral, -AERO.lateralDrag);
  if (AERO.axialDrag > 0) rocket.accel.addScaledVector(_axial, -AERO.axialDrag);
}
