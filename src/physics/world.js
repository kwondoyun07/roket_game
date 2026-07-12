// 로켓 병진 적분 + 충돌 해소. Unity(PhysX) 반발 없음(기본 bounciness 0) 근사.
// 충돌 이벤트는 원본 OnCollisionEnter처럼 "콜라이더별" 접촉 시작에만 발생한다.

import * as THREE from "three";
import { ROCKET, EXPLOSION } from "../data/tuning.js";
import { events } from "../core/events.js";

const _n = new THREE.Vector3();

export function integrateRocket(rocket, world, dt) {
  if (rocket.kinematic || !rocket.alive) return;
  rocket.velocity.addScaledVector(rocket.accel, dt);
  rocket.object.position.addScaledVector(rocket.velocity, dt);

  const prevTouching = rocket.touchingIds ?? new Set();
  const touching = new Set();

  // 충돌 (최대 3회 반복 해소 — 반복마다 가장 깊은 접촉 하나씩)
  for (let i = 0; i < 3; i++) {
    const contact = world.sphereContact(rocket.object.position, ROCKET.radius);
    if (!contact) break;
    touching.add(contact.id);
    const impactSpeed = rocket.velocity.length();
    _n.copy(contact.normal);
    // 관통 해소
    rocket.object.position.addScaledVector(_n, contact.depth + 1e-4);
    const vn = rocket.velocity.dot(_n);
    if (vn < 0) rocket.velocity.addScaledVector(_n, -vn); // 비탄성: 법선 성분 제거

    // 이 콜라이더와의 접촉이 새로 시작됐을 때만 Enter 이벤트 (원본 OnCollisionEnter 대응)
    if (!prevTouching.has(contact.id)) {
      events.emit("rocketCollision", {
        impactSpeed,
        point: contact.point.clone(),
        tag: contact.tag,
      });
      if (impactSpeed >= EXPLOSION.crashSpeed) {
        rocket.touchingIds = touching;
        explodeRocket(rocket, contact.point);
        return;
      }
    }
  }
  rocket.touchingIds = touching;
}

export function explodeRocket(rocket, point) {
  if (!rocket.alive) return;
  rocket.alive = false;
  rocket.velocity.set(0, 0, 0);
  // 사망 시 부스트 상태 동결 방지 (연료 카운터·FX가 계속 도는 버그)
  rocket.superBoosting = false;
  rocket.boostState = "idle";
  rocket.isThrusting = false;
  rocket.object.visible = false; // hideRocketOnExplode
  events.emit("exploded", point.clone());
  events.emit("rocketDestroyed", point.clone());
}
