// 로켓 병진 적분 + 충돌 해소. Unity(PhysX) 반발 없음(기본 bounciness 0) 근사.

import * as THREE from "three";
import { ROCKET, EXPLOSION } from "../data/tuning.js";
import { events } from "../core/events.js";

const _n = new THREE.Vector3();

export function integrateRocket(rocket, world, dt) {
  if (rocket.kinematic || !rocket.alive) return;
  rocket.velocity.addScaledVector(rocket.accel, dt);
  rocket.object.position.addScaledVector(rocket.velocity, dt);

  // 충돌 (최대 3회 반복 해소). 이벤트는 접촉 시작(Enter)에만 — 원본 OnCollisionEnter 대응.
  let touching = false;
  for (let i = 0; i < 3; i++) {
    const contact = world.sphereContact(rocket.object.position, ROCKET.radius);
    if (!contact) break;
    touching = true;
    const impactSpeed = rocket.velocity.length();
    _n.copy(contact.normal);
    // 관통 해소
    rocket.object.position.addScaledVector(_n, contact.depth + 1e-4);
    const vn = rocket.velocity.dot(_n);
    if (vn < 0) rocket.velocity.addScaledVector(_n, -vn); // 비탄성: 법선 성분 제거

    if (i === 0 && !rocket.wasColliding) {
      events.emit("rocketCollision", {
        impactSpeed,
        point: contact.point.clone(),
        tag: contact.tag,
      });
      if (impactSpeed >= EXPLOSION.crashSpeed) {
        explodeRocket(rocket, contact.point);
        return;
      }
    }
  }
  rocket.wasColliding = touching;
}

export function explodeRocket(rocket, point) {
  if (!rocket.alive) return;
  rocket.alive = false;
  rocket.velocity.set(0, 0, 0);
  rocket.object.visible = false; // hideRocketOnExplode
  events.emit("exploded", point.clone());
  events.emit("rocketDestroyed", point.clone());
}
