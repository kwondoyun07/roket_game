// RocketController.cs의 조향 계산부 — 순수 함수로 분리 (단위 테스트 대상).
// 모든 벡터는 three.js Vector3, 각도는 도(deg).

import * as THREE from "three";

const UP = new THREE.Vector3(0, 1, 0);
const _b = new THREE.Vector3();

/**
 * 원본 ComputeYawAxis: 기수가 수직에 가까울수록 world-up 대신 -sign(f)*forward로
 * 축을 기울여 A/D가 "콘"을 돌지 않고 중심을 관통하게 한다.
 */
export function computeYawAxis(nose, latchedForward, latchedYawSign, tipThroughCenter) {
  const f = nose.dot(UP);
  const t = Math.abs(f);
  _b.copy(latchedForward).multiplyScalar(-Math.sign(f) || -1);
  const v = new THREE.Vector3(0, latchedYawSign, 0).lerp(_b, t);
  if (tipThroughCenter) {
    v.addScaledVector(nose, -v.dot(nose));
  }
  return v;
}

/** y=0으로 평탄화 후 정규화. 길이가 거의 0이면 (0,0,0). */
export function flatten(v) {
  const out = new THREE.Vector3(v.x, 0, v.z);
  if (out.lengthSq() > 1e-8) out.normalize();
  else out.set(0, 0, 0);
  return out;
}
