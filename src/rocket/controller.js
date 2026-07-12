// RocketController.cs 이식. 기수(noseDir)는 로켓 로컬 +Y.
// 회전은 키네마틱(MoveRotation 대응), 병진은 힘 적분 → world.integrate에서 처리.

import * as THREE from "three";
import { ROCKET, FIXED_DT, GRAVITY } from "../data/tuning.js";
import { settings } from "../data/settings.js";
import { events } from "../core/events.js";
import { input } from "../core/input.js";
import { computeYawAxis, flatten } from "./steering.js";

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _camF = new THREE.Vector3();
const _camR = new THREE.Vector3();

export class RocketController {
  /**
   * @param {THREE.Object3D} object 로켓 루트
   * @param {THREE.Camera} camera 조향 기준 카메라
   * @param {object} cameraRig followHeading 상태 참조용
   */
  constructor(object, camera, cameraRig) {
    this.object = object;
    this.camera = camera;
    this.cameraRig = cameraRig;

    this.velocity = new THREE.Vector3();
    this.accel = new THREE.Vector3(); // 이번 스텝에 누적된 가속도
    this.noseDir = new THREE.Vector3(0, 1, 0);
    this.kinematic = true;   // 발사 전
    this.enabled = false;    // 발사 전 조종 비활성 (원본: missileController.enabled=false)
    this.alive = true;

    this.isThrusting = false;
    this.thrustLocked = false;
    this.superBoosting = false;
    this.boostState = "idle"; // idle | charging | boosting
    this.boostTimer = 0;
    this.nextBoostReadyTime = 0; // scaled 시간 기준 누적
    this.gameTime = 0;

    // 조향 래치 상태
    this.latchedForward = new THREE.Vector3(0, 0, 1);
    this.latchedRight = new THREE.Vector3(1, 0, 0);
    this.latchedYawAxis = new THREE.Vector3(0, 1, 0);
    this.latchedYawSign = 1;
    this.pressYawAxis = new THREE.Vector3(0, 1, 0);
    this.yawWasHeldForAxis = false;
    this.wasSteering = false;
    this.wasPitching = false;
    this.wasYawing = false;

    // 카메라 정렬 상태
    this.prevCamYaw = 0;
    this.camYawInitialized = false;
    this.prevCamRot = new THREE.Quaternion();
    this.camRotInitialized = false;
  }

  get speed() {
    return this.velocity.length();
  }

  get isBoosting() {
    return this.superBoosting;
  }

  resetTo(position, quaternion) {
    this.object.position.copy(position);
    this.object.quaternion.copy(quaternion);
    this.noseDir.copy(UP).applyQuaternion(quaternion);
    this.velocity.set(0, 0, 0);
    this.accel.set(0, 0, 0);
    this.touchingIds = new Set();
    this.alive = true;
    this.kinematic = true;
    this.enabled = false;
    this.isThrusting = false;
    this.thrustLocked = false;
    this.superBoosting = false;
    this.boostState = "idle";
    this.nextBoostReadyTime = 0;
    this.gameTime = 0;
    this.camYawInitialized = false;
    this.camRotInitialized = false;
    this.wasSteering = this.wasPitching = this.wasYawing = false;
    this.yawWasHeldForAxis = false;
    this.object.visible = true;
  }

  syncOrientationToTransform() {
    this.noseDir.copy(UP).applyQuaternion(this.object.quaternion);
  }

  lockThrustUntilRelease() {
    this.thrustLocked = true;
  }

  /** 렌더 프레임마다 (Update 대응): 부스트 키·추진 잠금 해제 */
  update() {
    const space = input.pressed("Space");
    if (this.thrustLocked && !space) this.thrustLocked = false;
    if (!this.enabled || !this.alive) {
      this.isThrusting = false;
      return;
    }
    if (
      input.justPressed("ShiftLeft") &&
      !this.superBoosting &&
      this.boostState === "idle" &&
      this.gameTime >= this.nextBoostReadyTime
    ) {
      this.boostState = "charging";
      this.boostTimer = 0;
      events.emit("boostChargeStart");
    }
    this.isThrusting = (space && !this.thrustLocked) || this.superBoosting;
  }

  /** 고정 스텝 (FixedUpdate 대응). world.integrate 전에 호출. */
  fixedStep(dt) {
    this.gameTime += dt;
    this.accel.set(0, 0, 0);
    if (!ROCKET.zeroGravity && !this.kinematic) this.accel.y += GRAVITY;
    if (!this.enabled || !this.alive) return;

    // 슈퍼부스트 상태 머신 (원본 코루틴 대응, scaled 시간)
    if (this.boostState === "charging") {
      this.boostTimer += dt;
      if (this.boostTimer >= ROCKET.boostChargeTime) {
        this.boostState = "boosting";
        this.boostTimer = 0;
        this.superBoosting = true;
        events.emit("boostIgnite");
        events.emit("fovPunch", ROCKET.boostFovPunch);
        events.emit("trauma", ROCKET.boostShockwave);
      }
    } else if (this.boostState === "boosting") {
      this.boostTimer += dt;
      if (this.boostTimer >= ROCKET.boostDuration) {
        this.boostState = "idle";
        this.superBoosting = false;
        this.nextBoostReadyTime = this.gameTime + ROCKET.boostCooldown;
        events.emit("boostEnd");
      }
    }

    // --- 조향 입력 ---
    let yaw = 0;
    let pitch = 0;
    if (input.pressed("KeyA")) yaw -= 1;
    if (input.pressed("KeyD")) yaw += 1;
    if (input.pressed("KeyS")) pitch -= 1;
    if (input.pressed("KeyW")) pitch += 1;
    if (settings.invertPitch) pitch = -pitch;
    if (settings.invertYaw) yaw = -yaw;

    const camQ = this.camera.quaternion;
    this.camera.getWorldDirection(_camF); // 카메라가 보는 방향 (Unity forward)
    _camR.set(1, 0, 0).applyQuaternion(camQ);

    const pitching = Math.abs(pitch) > 1e-4;
    const yawing = Math.abs(yaw) > 1e-4;
    const steering = pitching || yawing;

    if (yawing && !this.wasYawing) {
      if (settings.cameraRelativeYaw) {
        const nose2 = flatten(this.noseDir);
        const camF2 = flatten(_camF);
        this.latchedYawSign = nose2.dot(camF2) >= 0 ? 1 : -1;
      } else {
        this.latchedYawSign = 1;
      }
    }

    if (!settings.chainLatchSteering) {
      this.captureForward(_camF);
      this.captureRight(_camR);
    } else if (settings.perAxisLatch) {
      if (pitching && !this.wasPitching) this.captureRight(_camR);
      if (yawing && !this.wasYawing) {
        this.captureForward(_camF);
        this.latchedYawAxis = computeYawAxis(this.noseDir, this.latchedForward, this.latchedYawSign, settings.tipThroughCenter);
      }
    } else if (steering && !this.wasSteering) {
      this.captureForward(_camF);
      this.captureRight(_camR);
      this.latchedYawAxis = computeYawAxis(this.noseDir, this.latchedForward, this.latchedYawSign, settings.tipThroughCenter);
    }
    this.wasSteering = steering;
    this.wasPitching = pitching;
    this.wasYawing = yawing;

    if (yawing && !this.yawWasHeldForAxis) {
      this.pressYawAxis = computeYawAxis(this.noseDir, this.latchedForward, this.latchedYawSign, settings.tipThroughCenter);
    }
    this.yawWasHeldForAxis = yawing;

    if (steering) {
      // 월드가 X축 미러이므로 입력 스칼라 각도로 도는 회전은 부호 반전이 Φ-일관 변환이다.
      const stepDeg = settings.turnSpeed * dt;
      if (pitching) {
        this.noseDir.applyAxisAngle(this.latchedRight, -THREE.MathUtils.degToRad(pitch * stepDeg));
      }
      if (yawing) {
        const axis = settings.latchYawAxisWhileHeld
          ? this.pressYawAxis
          : settings.latchTurnAxis
            ? this.latchedYawAxis
            : computeYawAxis(this.noseDir, this.latchedForward, this.latchedYawSign, settings.tipThroughCenter);
        if (axis.lengthSq() > 1e-5) {
          this.noseDir.applyAxisAngle(_v.copy(axis).normalize(), -THREE.MathUtils.degToRad(yaw * stepDeg));
        }
      }
      this.noseDir.normalize();
    }

    // --- 카메라 정렬 (followHeading 중엔 비활성 — 순환 방지) ---
    const freeLookHeld = input.mousePressed(0) && input.pointerLocked;
    const camIsFree = settings.mouseFreeLook && (settings.cameraFreeByDefault ? !freeLookHeld : freeLookHeld);
    const align = settings.alignHeadingToCamera && !settings.followHeading;
    if (align && settings.alignAllAxes) {
      if (this.camRotInitialized && !camIsFree) {
        _q.copy(camQ).multiply(this.prevCamRot.clone().invert());
        this.noseDir.applyQuaternion(_q).normalize();
      }
      this.prevCamRot.copy(camQ);
      this.camRotInitialized = true;
      this.camYawInitialized = false;
    } else if (align) {
      const f2 = new THREE.Vector3(_camF.x, 0, _camF.z);
      if (f2.lengthSq() > 1e-4) {
        const targetYaw = Math.atan2(f2.x, f2.z) * THREE.MathUtils.RAD2DEG;
        if (this.camYawInitialized && !camIsFree) {
          let d = targetYaw - this.prevCamYaw;
          d = ((d + 540) % 360) - 180;
          this.noseDir.applyAxisAngle(UP, THREE.MathUtils.degToRad(d)).normalize();
        }
        this.prevCamYaw = targetYaw;
        this.camYawInitialized = true;
      }
      this.camRotInitialized = false;
    } else {
      this.camYawInitialized = false;
      this.camRotInitialized = false;
    }

    // MoveRotation(FromToRotation(up, noseDir)) 대응
    this.object.quaternion.setFromUnitVectors(UP, this.noseDir);

    // --- 추력 ---
    if (input.pressed("Space") && !this.thrustLocked && !this.kinematic) {
      this.accel.addScaledVector(this.noseDir, settings.thrustForce / ROCKET.mass);
    }
    if (this.superBoosting && !this.kinematic) {
      this.accel.addScaledVector(this.noseDir, ROCKET.boostAcceleration);
    }
  }

  captureForward(camF) {
    this.latchedForward.set(camF.x, 0, camF.z);
    if (this.latchedForward.lengthSq() > 1e-8) this.latchedForward.normalize();
  }

  captureRight(camR) {
    this.latchedRight.set(camR.x, 0, camR.z);
    if (this.latchedRight.lengthSq() > 1e-8) this.latchedRight.normalize();
  }
}
