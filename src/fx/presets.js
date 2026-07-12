// 파티클 이미터 프리셋 배선 — 로켓 추진/차지/부스트/에어번, 폭발, 체크포인트, 미사일 트레일.

import * as THREE from "three";
import { Emitter } from "./particles.js";
import { events } from "../core/events.js";
import { AIR_BURN } from "../data/tuning.js";
import { clamp01, inverseLerp } from "../core/math.js";

const _tail = new THREE.Vector3();
const _down = new THREE.Vector3();
const _c = new THREE.Color();
const _cold = new THREE.Color(...AIR_BURN.coldColor);
const _mid = new THREE.Color(...AIR_BURN.midColor);
const _hot = new THREE.Color(...AIR_BURN.hotColor);

export class RocketFx {
  constructor(scene, rocket) {
    this.rocket = rocket;

    this.thrust = new Emitter(scene, {
      max: 512, rate: 220, lifetime: [0.25, 0.5], size: [0.55, 0.08],
      colorStart: new THREE.Color(1, 0.75, 0.3), colorEnd: new THREE.Color(0.9, 0.2, 0.05),
      alphaStart: 0.95, alphaEnd: 0, speed: [9, 14], spread: 0.16, drag: 1.2,
    });

    this.charge = new Emitter(scene, {
      max: 256, rate: 160, lifetime: [0.3, 0.55], size: [0.35, 0.05],
      colorStart: new THREE.Color(0.55, 0.8, 1), colorEnd: new THREE.Color(1, 1, 1),
      alphaStart: 0.9, alphaEnd: 0, speed: [3, 6], spread: 0.9, drag: 3,
    });

    this.boost = new Emitter(scene, {
      max: 768, rate: 500, lifetime: [0.35, 0.7], size: [1.1, 0.15],
      colorStart: new THREE.Color(1, 0.9, 0.5), colorEnd: new THREE.Color(1, 0.25, 0.05),
      alphaStart: 1, alphaEnd: 0, speed: [16, 26], spread: 0.22, drag: 1,
    });

    this.airBurn = new Emitter(scene, {
      max: 1024, rate: 0, lifetime: [0.12, 0.3], size: [0.5, 0.05],
      colorStart: _cold.clone(), colorEnd: _cold.clone(),
      alphaStart: 0.5, alphaEnd: 0, speed: [1, 3], spread: 0.6, drag: 2,
    });
    this.airBurnShown = 0;

    events.on("boostChargeStart", () => (this.charge.enabled = true));
    events.on("boostIgnite", () => {
      this.charge.enabled = false;
      this.boost.enabled = true;
    });
    events.on("boostEnd", () => (this.boost.enabled = false));
    events.on("rocketDestroyed", () => {
      this.thrust.enabled = false;
      this.boost.enabled = false;
      this.charge.enabled = false;
    });
  }

  reset() {
    for (const e of [this.thrust, this.charge, this.boost, this.airBurn]) {
      e.enabled = false;
      e.clear();
    }
  }

  update(dt) {
    const r = this.rocket;
    // 꼬리 위치 (기수 반대 방향 0.65유닛)
    _down.copy(r.noseDir).negate();
    _tail.copy(r.object.position).addScaledVector(_down, 0.65);

    this.thrust.enabled = r.alive && r.isThrusting && !r.kinematic;
    for (const e of [this.thrust, this.boost]) {
      e.origin.copy(_tail);
      e.direction.copy(_down);
      e.inheritVel.copy(r.velocity).multiplyScalar(0.4);
    }
    this.charge.origin.copy(_tail);
    this.charge.direction.copy(_down);
    this.charge.inheritVel.copy(r.velocity);

    // 에어번: 속도 100→300 램프, 색 흰→노랑→빨강 (VelocityAlignedBurn)
    const speed = r.speed;
    const target = Math.pow(clamp01(inverseLerp(AIR_BURN.startSpeed, AIR_BURN.fullSpeed, speed)), AIR_BURN.curve);
    this.airBurnShown += (target - this.airBurnShown) * (1 - Math.exp(-10 * dt));
    const t = this.airBurnShown;
    this.airBurn.opts.rate = AIR_BURN.maxEmission * t;
    this.airBurn.enabled = r.alive && t > 0.01;
    if (t < 0.5) _c.lerpColors(_cold, _mid, t * 2);
    else _c.lerpColors(_mid, _hot, (t - 0.5) * 2);
    this.airBurn.setColors(_c, _c);
    // 기수(진행 방향 앞)에서 방출, 속도 반대로 흘려보냄
    this.airBurn.origin.copy(r.object.position).addScaledVector(r.noseDir, 0.8);
    if (speed > 0.5) {
      this.airBurn.direction.copy(r.velocity).normalize().negate();
    }
    this.airBurn.inheritVel.copy(r.velocity).multiplyScalar(0.85);

    this.thrust.update(dt);
    this.charge.update(dt);
    this.boost.update(dt);
    this.airBurn.update(dt);
  }
}

export class BurstFx {
  constructor(scene) {
    this.explosionFire = new Emitter(scene, {
      max: 1024, rate: 0, lifetime: [0.4, 1.1], size: [2.6, 0.3],
      colorStart: new THREE.Color(1, 0.85, 0.4), colorEnd: new THREE.Color(0.9, 0.15, 0.02),
      alphaStart: 1, alphaEnd: 0, speed: [6, 22], spread: Math.PI, drag: 2.2, gravity: 2,
    });
    this.explosionSmoke = new Emitter(scene, {
      max: 512, rate: 0, lifetime: [1.0, 2.2], size: [1.2, 3.2],
      colorStart: new THREE.Color(0.25, 0.24, 0.23), colorEnd: new THREE.Color(0.08, 0.08, 0.08),
      alphaStart: 0.55, alphaEnd: 0, speed: [2, 8], spread: Math.PI, drag: 1.5, gravity: 1.5,
      blending: THREE.NormalBlending,
    });
    this.checkpoint = new Emitter(scene, {
      max: 512, rate: 0, lifetime: [0.4, 0.9], size: [0.5, 0.05],
      colorStart: new THREE.Color(0.4, 0.85, 1), colorEnd: new THREE.Color(0.2, 0.4, 1),
      alphaStart: 1, alphaEnd: 0, speed: [4, 10], spread: Math.PI, drag: 2,
    });

    events.on("exploded", (pos) => this.explode(pos));
    events.on("checkpointPassed", (cp) => {
      this.checkpoint.origin.copy(cp.pos);
      this.checkpoint.direction.set(0, 1, 0);
      this.checkpoint.burst(80);
    });
  }

  explode(pos) {
    this.explosionFire.origin.copy(pos);
    this.explosionFire.direction.set(0, 1, 0);
    this.explosionFire.inheritVel.set(0, 0, 0);
    this.explosionFire.burst(220);
    this.explosionSmoke.origin.copy(pos);
    this.explosionSmoke.direction.set(0, 1, 0);
    this.explosionSmoke.burst(90);
  }

  reset() {
    this.explosionFire.clear();
    this.explosionSmoke.clear();
    this.checkpoint.clear();
  }

  update(dt) {
    this.explosionFire.update(dt);
    this.explosionSmoke.update(dt);
    this.checkpoint.update(dt);
  }
}

export class MissileFx {
  constructor(scene, enemies) {
    this.enemies = enemies;
    this.trail = new Emitter(scene, {
      max: 1024, rate: 0, lifetime: [0.3, 0.7], size: [0.45, 0.06],
      colorStart: new THREE.Color(1, 0.7, 0.3), colorEnd: new THREE.Color(0.5, 0.5, 0.5),
      alphaStart: 0.9, alphaEnd: 0, speed: [1, 2], spread: 0.3, drag: 1,
    });
    this._accum = 0;
  }

  reset() {
    this.trail.clear();
  }

  update(dt) {
    // 활성화된 미사일 꼬리에서 방출 (이미터 하나를 돌려씀).
    // 총 방출은 260/s 예산으로 클램프하고 미사일들에 라운드로빈 분배.
    this._accum += 260 * dt;
    let budget = Math.floor(this._accum);
    const act = this.enemies.missiles.filter((m) => m.activated && !m.dead);
    if (act.length > 0 && budget > 0) {
      this._accum -= budget;
      this._rr = (this._rr ?? 0) % act.length;
      while (budget > 0) {
        const m = act[this._rr];
        this.trail.origin.copy(m.object.position).addScaledVector(m.up, -0.8);
        this.trail.direction.copy(m.up).negate();
        this.trail.burst(1);
        budget--;
        this._rr = (this._rr + 1) % act.length;
      }
    } else if (this._accum > 4) {
      this._accum = 4; // 미사일 없을 때 예산 누적 방지
    }
    this.trail.update(dt);
  }
}
