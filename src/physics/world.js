// 로켓 병진 적분 + 충돌 해소. Unity(PhysX) 대응:
//  - 반발 없음(기본 bounciness 0) → 법선 속도 성분 제거
//  - 기본 머티리얼 마찰(dynamicFriction 0.6) → 접선 속도를 Coulomb 마찰로 감쇠
//  - ContinuousDynamic 충돌 감지 → 이동거리가 반경을 넘으면 서브스텝으로 나눠 터널링 방지
//  - 충돌 이벤트는 OnCollisionEnter처럼 "콜라이더별" 접촉 시작에만 1회 발생

import * as THREE from "three";
import { ROCKET, EXPLOSION } from "../data/tuning.js";
import { events } from "../core/events.js";

const _n = new THREE.Vector3();
const FRICTION = 0.6; // PhysX 기본 PhysicMaterial dynamicFriction

export function integrateRocket(rocket, world, dt) {
  if (rocket.kinematic || !rocket.alive) return;
  rocket.velocity.addScaledVector(rocket.accel, dt);

  const prevTouching = rocket.touchingIds ?? new Set();
  const touching = new Set();

  // 연속 충돌 감지: 한 스텝 이동거리를 반경 이하 조각으로 나눔
  const dist = rocket.velocity.length() * dt;
  const maxStep = ROCKET.radius * 0.75;
  const nSub = Math.min(16, Math.max(1, Math.ceil(dist / maxStep)));
  const subDt = dt / nSub;

  for (let s = 0; s < nSub; s++) {
    rocket.object.position.addScaledVector(rocket.velocity, subDt);
    // 관통 해소 (서브스텝당 최대 3회, 반복마다 가장 깊은 접촉 하나씩)
    for (let i = 0; i < 3; i++) {
      const contact = world.sphereContact(rocket.object.position, ROCKET.radius);
      if (!contact) break;
      const impactSpeed = rocket.velocity.length();
      // 이 프레임에 처음 접촉한 콜라이더인가 (이전 프레임·이번 프레임 통틀어)
      const isNew = !prevTouching.has(contact.id) && !touching.has(contact.id);
      touching.add(contact.id);

      _n.copy(contact.normal);
      rocket.object.position.addScaledVector(_n, contact.depth + 1e-4);
      const vn = rocket.velocity.dot(_n);
      if (vn < 0) {
        rocket.velocity.addScaledVector(_n, -vn); // 법선 성분 제거 (반발 0)
        // Coulomb 마찰: 접선 속도를 μ·|vn| 만큼 감쇠
        const vt = rocket.velocity.length();
        if (vt > 1e-5) {
          const drop = Math.min(vt, FRICTION * -vn);
          rocket.velocity.multiplyScalar((vt - drop) / vt);
        }
      }

      if (isNew) {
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
