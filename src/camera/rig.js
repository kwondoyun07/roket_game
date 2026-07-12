// RocketCameraController.cs 이식.
// 모드: 발사대 고정 → 마우스 궤도(기본) / follow-heading(C 토글). RMB 슬로모.
// 셰이크는 rig가 최종 자세를 만든 뒤 CameraShake가 로컬 오프셋으로 얹는다.

import * as THREE from "three";
import { CAMERA } from "../data/tuning.js";
import { settings, saveSettings } from "../data/settings.js";
import { input } from "../core/input.js";
import { time } from "../core/time.js";
import { smoothDamp, smoothDampAngle, clamp } from "../core/math.js";

const _target = new THREE.Vector3();
const _look = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _e = new THREE.Euler();

export class CameraRig {
  constructor(camera, targetObject) {
    this.camera = camera;
    this.target = targetObject;
    this.isOnLauncher = true;
    this.launcherAim = null; // 발사대 조준 쿼터니언 공급자 (launcher 모듈이 설정)

    this.currentYaw = 0;
    this.currentPitch = CAMERA.initialPitch;
    this.yawVel = { v: 0 };
    this.distance = clamp(settings.zoom, CAMERA.minDistance, CAMERA.maxDistance);
    this.targetDistance = this.distance;
    this.zoomVel = { v: 0 };
    this.smoothed = new THREE.Vector3();
    this.posVel = new THREE.Vector3();
    this.slowMoActive = false;
  }

  reset() {
    this.isOnLauncher = true;
    this.currentYaw = 0;
    this.currentPitch = CAMERA.initialPitch;
    this.smoothed.copy(this.target.position);
    this.posVel.set(0, 0, 0);
  }

  /** 렌더 프레임마다 (Update+LateUpdate 대응) */
  update(unscaledDt) {
    // C: follow-heading 토글
    if (input.justPressed("KeyC")) {
      settings.followHeading = !settings.followHeading;
      saveSettings();
    }

    // 마우스 궤도 (발사대 모드가 아닐 때, 포인터락 중)
    // X 미러 월드: 원본 yaw+= 를 -=로 (Φ-일관). 시각적으로는 원본과 동일하게 마우스 오른쪽 = 오른쪽 궤도.
    if (!this.isOnLauncher && input.pointerLocked) {
      this.currentYaw -= input.mouseDelta.x * CAMERA.yawSpeed;
      this.currentPitch -= input.mouseDelta.y * CAMERA.pitchSpeed;
      this.currentPitch = clamp(this.currentPitch, CAMERA.minPitch, CAMERA.maxPitch);
    }

    // 휠 줌
    if (input.pointerLocked && Math.abs(input.wheelDelta) > 0.01) {
      this.targetDistance = clamp(
        this.targetDistance - input.wheelDelta * CAMERA.zoomSpeed * 10,
        CAMERA.minDistance,
        CAMERA.maxDistance,
      );
      settings.zoom = this.targetDistance;
      saveSettings();
    }
    this.distance = smoothDamp(this.distance, this.targetDistance, this.zoomVel, CAMERA.zoomSmoothTime, unscaledDt);

    // RMB 슬로모
    const wantSlow = input.mousePressed(2) && input.pointerLocked;
    time.setSlowMo(wantSlow, CAMERA.slowMoTimeScale);
    time.slowMoRampIn = CAMERA.slowMoRampIn;
    time.slowMoRampOut = CAMERA.slowMoRampOut;

    this.lateUpdate(unscaledDt);
  }

  lateUpdate(dt) {
    if (!this.target) return;

    if (this.isOnLauncher && this.launcherAim) {
      // 발사대 고정: 조준 회전 * 피치 오프셋(-70°, X축 회전은 미러 불변) * RotY(π)(three 카메라 -Z 시선 보정)
      const q = this.launcherAim().clone();
      const off = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(THREE.MathUtils.degToRad(CAMERA.launcherRotationOffset[0]), 0, 0),
      );
      q.multiply(off).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
      // 발사 직후 궤도 카메라로 이어지도록 yaw/pitch 동기화 (quatFromYawPitch 역변환)
      _e.setFromQuaternion(q, "YXZ");
      this.currentYaw = THREE.MathUtils.radToDeg(_e.y) - 180;
      this.currentPitch = clamp(-THREE.MathUtils.radToDeg(_e.x), CAMERA.minPitch, CAMERA.maxPitch);
      this.smoothed.copy(this.target.position);
      _look.copy(this.target.position).add(new THREE.Vector3(...CAMERA.lookOffset));
      _fwd.set(0, 0, -1).applyQuaternion(q);
      this.camera.position.copy(_look).addScaledVector(_fwd, -this.distance);
      this.camera.quaternion.copy(q);
      return;
    }

    // 위치 스무딩 (scaled dt — 원본 SmoothDamp는 Time.deltaTime 사용)
    const sdt = Math.max(dt * time.timeScale, 1e-6);
    this.smoothed.x = smoothDamp(this.smoothed.x, this.target.position.x, this._vx ??= { v: 0 }, CAMERA.smoothTime, sdt);
    this.smoothed.y = smoothDamp(this.smoothed.y, this.target.position.y, this._vy ??= { v: 0 }, CAMERA.smoothTime, sdt);
    this.smoothed.z = smoothDamp(this.smoothed.z, this.target.position.z, this._vz ??= { v: 0 }, CAMERA.smoothTime, sdt);
    _look.copy(this.smoothed).add(new THREE.Vector3(...CAMERA.lookOffset));

    if (settings.followHeading) {
      // 기수 수평 방향으로 요를 따라감, 피치 고정 40°
      _fwd.set(0, 1, 0).applyQuaternion(this.target.quaternion); // 로켓 up = 기수
      _fwd.y = 0;
      if (_fwd.lengthSq() > CAMERA.headingDeadzone * CAMERA.headingDeadzone) {
        const targetYaw = Math.atan2(_fwd.x, _fwd.z) * THREE.MathUtils.RAD2DEG;
        this.currentYaw = smoothDampAngle(this.currentYaw, targetYaw, this.yawVel, CAMERA.yawSmoothTime, sdt);
      }
      const q = this.quatFromYawPitch(this.currentYaw, CAMERA.followPitchAngle);
      _fwd.set(0, 0, -1).applyQuaternion(q);
      this.camera.position.copy(_look).addScaledVector(_fwd, -this.distance);
      this.camera.quaternion.copy(q);
    } else {
      const q = this.quatFromYawPitch(this.currentYaw, this.currentPitch);
      _fwd.set(0, 0, -1).applyQuaternion(q);
      this.camera.position.copy(_look).addScaledVector(_fwd, -this.distance);
      this.camera.lookAt(_look);
    }
  }

  /** Unity Quaternion.Euler(pitch, yaw, 0) 대응 — three.js 카메라는 -Z를 본다 */
  quatFromYawPitch(yawDeg, pitchDeg) {
    // Unity: forward(+Z)가 yaw/pitch를 향함. three 카메라는 -Z가 시선이므로 yaw+180 후 pitch 부호 반전.
    return new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(-pitchDeg),
        THREE.MathUtils.degToRad(yawDeg + 180),
        0,
        "YXZ",
      ),
    );
  }
}
