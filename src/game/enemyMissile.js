// MissileSpawner.cs + EnemyMissile.cs 이식.
// 스폰 → 수직 임펄스 + 중력 낙하(1.0s) → 점화 → 유도(90°/s, 타겟 4m 이내에서 유도 중단) → 충돌 시 폭발.

import * as THREE from "three";
import { ENEMY, EXPLOSION, GRAVITY, ROCKET } from "../data/tuning.js";
import { events } from "../core/events.js";
import { settings } from "../data/settings.js";
import { explodeRocket } from "../physics/world.js";

const UP = new THREE.Vector3(0, 1, 0);
const _to = new THREE.Vector3();
const _rel = new THREE.Vector3();

// 지오메트리/머티리얼은 모듈 공유 (미사일마다 생성하면 dispose 누수)
const _bodyMat = new THREE.MeshStandardMaterial({ color: 0x8a1f1f, roughness: 0.5 });
const _tipMat = new THREE.MeshStandardMaterial({ color: 0x2b2b30, roughness: 0.4 });
const _bodyGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.2, 10);
const _tipGeo = new THREE.ConeGeometry(0.18, 0.45, 10);
const _finGeo = new THREE.BoxGeometry(0.5, 0.3, 0.03);

function buildMissileMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(_bodyGeo, _bodyMat);
  const tip = new THREE.Mesh(_tipGeo, _tipMat);
  tip.position.y = 0.82;
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(_finGeo, _tipMat);
    fin.position.y = -0.5;
    fin.rotation.y = (i * Math.PI) / 2;
    fin.translateZ(0.14);
    group.add(fin);
  }
  group.add(body, tip);
  return group;
}

class Missile {
  constructor(scene, pos, quat) {
    this.object = buildMissileMesh();
    this.object.position.copy(pos);
    this.object.quaternion.copy(quat);
    scene.add(this.object);
    this.velocity = UP.clone().applyQuaternion(quat).multiplyScalar(ENEMY.initialLaunchForce);
    this.up = UP.clone().applyQuaternion(quat);
    this.activated = false;
    this.lostTarget = false;
    this.timer = 0;
    this.life = 0;
    this.dead = false;
  }

  fixedStep(dt, rocket, world, scene) {
    this.life += dt;
    if (!this.activated) {
      this.timer += dt;
      if (this.timer >= ENEMY.activationDelay) {
        this.activated = true;
        events.emit("missileIgnited", this);
      } else {
        this.velocity.y += GRAVITY * dt;
        this.object.position.addScaledVector(this.velocity, dt);
        this.up.copy(this.velocity).normalize();
        this.object.quaternion.setFromUnitVectors(UP, this.up);
        return;
      }
    }

    // 유도 (Vector3.RotateTowards 대응 — 벡터 유도 회전이라 미러 자동 일관)
    const targetPos = rocket.object.position;
    if (!this.lostTarget && rocket.alive) {
      const dist = this.object.position.distanceTo(targetPos);
      if (dist <= ENEMY.stopHomingDistance) {
        this.lostTarget = true;
      } else {
        _to.copy(targetPos).sub(this.object.position).normalize();
        const maxRad = THREE.MathUtils.degToRad(ENEMY.turnSpeed) * dt;
        const angle = this.up.angleTo(_to);
        if (angle > 1e-6) {
          const t = Math.min(1, maxRad / angle);
          this.up.lerp(_to, t).normalize(); // 소각도 근사: RotateTowards와 동일 거동
        }
        this.object.quaternion.setFromUnitVectors(UP, this.up);
      }
    }
    this.velocity.copy(this.up).multiplyScalar(ENEMY.flightSpeed);
    this.object.position.addScaledVector(this.velocity, dt);

    // 지형/구조물 충돌
    const contact = world.sphereContact(this.object.position, ENEMY.missileRadius);
    if (contact) {
      this.explode(scene);
      return;
    }
    // 로켓 명중
    if (rocket.alive && !rocket.kinematic) {
      const d = this.object.position.distanceTo(rocket.object.position);
      if (d < ENEMY.missileRadius + ROCKET.radius) {
        _rel.copy(this.velocity).sub(rocket.velocity);
        const point = this.object.position.clone();
        this.explode(scene);
        if (_rel.length() >= EXPLOSION.crashSpeed) explodeRocket(rocket, point);
        return;
      }
    }
    if (this.life > 60 || this.object.position.y < -60) this.remove(scene);
  }

  explode(scene) {
    if (this.dead) return;
    events.emit("exploded", this.object.position.clone());
    this.remove(scene);
  }

  remove(scene) {
    this.dead = true;
    scene.remove(this.object);
  }
}

export class EnemySpawners {
  constructor(scene, spawners, rocket, world) {
    this.scene = scene;
    this.spawners = spawners.map((s) => ({ ...s, timer: 0 }));
    this.rocket = rocket;
    this.world = world;
    this.missiles = [];
  }

  reset() {
    for (const m of this.missiles) m.remove(this.scene);
    this.missiles = [];
    for (const s of this.spawners) s.timer = 0;
  }

  fixedStep(dt) {
    // 기본 비활성 (원본 씬의 EnemyMissileLauncher가 비활성 = 레퍼런스에 적 미사일 없음).
    // 설정에서 켠 경우에도 발사대 조준 중(kinematic)에는 스폰하지 않는다.
    if (!settings.enemyMissiles) {
      if (this.missiles.length) this.reset();
      return;
    }
    if (!this.rocket.kinematic && this.rocket.alive) {
      for (const s of this.spawners) {
        s.timer += dt;
        if (s.timer >= ENEMY.spawnInterval) {
          s.timer = 0;
          this.missiles.push(new Missile(this.scene, s.pos, s.quat));
          events.emit("missileSpawned", s);
        }
      }
    }
    for (const m of this.missiles) {
      if (!m.dead) m.fixedStep(dt, this.rocket, this.world, this.scene);
    }
    this.missiles = this.missiles.filter((m) => !m.dead);
  }
}
