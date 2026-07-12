// MissileLauncher.cs 이식 — 발사 전 마우스 조준, Space로 발사.

import * as THREE from "three";
import { LAUNCHER } from "../data/tuning.js";
import { input } from "../core/input.js";
import { events } from "../core/events.js";
import { clamp } from "../core/math.js";

const _muzzlePos = new THREE.Vector3();
const _muzzleQuat = new THREE.Quaternion();
const _up = new THREE.Vector3();

function findNode(root, name) {
  let found = null;
  root.traverse((o) => {
    if (!found && o.name === name) found = o;
  });
  return found;
}

export class Launcher {
  constructor(launcherRoot, rocket, cameraRig) {
    this.root = launcherRoot;
    this.rocket = rocket;
    this.rig = cameraRig;
    this.yawPart = findNode(launcherRoot, "pCube10");
    this.pitchPart = findNode(launcherRoot, "Pitch");
    this.muzzle = findNode(launcherRoot, "Muzzle") ?? this.pitchPart;
    // 원본은 씬의 초기 로컬 오일러에서 시작 (yaw는 이미 미러 변환된 값으로 추출)
    const e = new THREE.Euler().setFromQuaternion(this.yawPart?.quaternion ?? new THREE.Quaternion(), "YXZ");
    this.initialYaw = THREE.MathUtils.radToDeg(e.y);
    const ep = new THREE.Euler().setFromQuaternion(this.pitchPart?.quaternion ?? new THREE.Quaternion(), "XYZ");
    this.initialPitch = THREE.MathUtils.radToDeg(ep.x);
    // 피벗 보정용: 초기 로컬 위치와 루트 스케일 (오프셋은 월드 단위로 지정)
    this.yawPos0 = this.yawPart ? this.yawPart.position.clone() : new THREE.Vector3();
    this.pitchPos0 = this.pitchPart ? this.pitchPart.position.clone() : new THREE.Vector3();
    this.rootScale = launcherRoot.scale.x || 1;
    this.yaw = this.initialYaw;
    this.pitch = this.initialPitch;
    this.fired = false;
    this.rig.launcherAim = () => this.rocket.object.quaternion;
  }

  reset() {
    this.fired = false;
    this.yaw = this.initialYaw;
    this.pitch = this.initialPitch;
    this.applyAim();
    this.rig.isOnLauncher = true;
    this.snapRocketToMuzzle();
  }

  applyAim() {
    // X 미러 월드: yaw 각도는 미러 변환된 좌표계에서 직접 누적 (마우스 부호는 update에서 처리),
    // pitch(X축 회전)는 미러 불변.
    if (this.yawPart) {
      this.yawPart.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(this.yaw));
      // 피벗 보정: 회전축을 LAUNCHER.yawPivotOffset(월드 단위 [x,z])만큼 옮긴다.
      // 노드 원점 대신 P 주위로 Δθ 회전한 위치로 노드를 이동시키는 방식 — 휴지 자세(Δθ=0)는 불변.
      const [ox, oz] = LAUNCHER.yawPivotOffset;
      if (ox !== 0 || oz !== 0) {
        const pivot = new THREE.Vector3(
          this.yawPos0.x + ox / this.rootScale, this.yawPos0.y, this.yawPos0.z + oz / this.rootScale,
        );
        const dq = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(this.yaw - this.initialYaw),
        );
        this.yawPart.position.copy(this.yawPos0).sub(pivot).applyQuaternion(dq).add(pivot);
      } else {
        this.yawPart.position.copy(this.yawPos0);
      }
    }
    if (this.pitchPart) {
      this.pitchPart.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(this.pitch));
      // 피치 회전 중심 보정 (yaw와 동일한 방식, X축 회전이므로 [y, z] 평면에서 이동)
      const [py, pz] = LAUNCHER.pitchPivotOffset;
      if (py !== 0 || pz !== 0) {
        const pivot = new THREE.Vector3(
          this.pitchPos0.x, this.pitchPos0.y + py / this.rootScale, this.pitchPos0.z + pz / this.rootScale,
        );
        const dq = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(this.pitch - this.initialPitch),
        );
        this.pitchPart.position.copy(this.pitchPos0).sub(pivot).applyQuaternion(dq).add(pivot);
      } else {
        this.pitchPart.position.copy(this.pitchPos0);
      }
    }
  }

  snapRocketToMuzzle() {
    this.root.updateMatrixWorld(true);
    this.muzzle.getWorldPosition(_muzzlePos);
    this.muzzle.getWorldQuaternion(_muzzleQuat);
    this.rocket.object.position.copy(_muzzlePos);
    this.rocket.object.quaternion.copy(_muzzleQuat);
  }

  /** 렌더 프레임마다 (발사 전만 의미 있음) */
  update() {
    if (this.fired) return;
    if (input.pointerLocked) {
      // 미러 좌표계: 원본 yaw += 를 -= 로 (마우스 오른쪽 = 화면상 오른쪽 조준, 원본과 동일)
      this.yaw -= input.mouseDelta.x * LAUNCHER.aimSensitivity;
      this.pitch -= input.mouseDelta.y * LAUNCHER.aimSensitivity;
      this.pitch = clamp(this.pitch, LAUNCHER.minPitch, LAUNCHER.maxPitch); // 원본과 동일한 절대 클램프
      this.applyAim();
      this.snapRocketToMuzzle();
    }
    if (input.justPressed("Space")) this.launch();
  }

  launch() {
    this.fired = true;
    this.rocket.kinematic = false;
    this.rocket.enabled = true;
    this.rocket.syncOrientationToTransform();
    this.rocket.lockThrustUntilRelease();
    // 임펄스 30 (질량 1): 기수 방향 초기 속도
    _up.set(0, 1, 0).applyQuaternion(this.rocket.object.quaternion);
    this.rocket.velocity.copy(_up.multiplyScalar(LAUNCHER.launchForce));
    this.rig.isOnLauncher = false;
    events.emit("launched");
    events.emit("fovPunch", LAUNCHER.launchFovPunch);
    events.emit("trauma", LAUNCHER.launchTrauma);
  }
}
