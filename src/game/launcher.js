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
      // 두 개의 독립 보정:
      //   turretOffset  = 포탑(회전부) 휴지 위치를 옮김 (몸체를 베이스 중심으로 이동)
      //   yawPivotOffset = 회전축(피벗)을 옮김 (P 주위로 Δθ 회전한 위치로 노드를 이동)
      const [tx, tz] = LAUNCHER.turretOffset;
      const [ox, oz] = LAUNCHER.yawPivotOffset;
      const rest = new THREE.Vector3(
        this.yawPos0.x + tx / this.rootScale, this.yawPos0.y, this.yawPos0.z + tz / this.rootScale,
      );
      if (ox !== 0 || oz !== 0 || tx !== 0 || tz !== 0) {
        const pivot = new THREE.Vector3(
          this.yawPos0.x + ox / this.rootScale, this.yawPos0.y, this.yawPos0.z + oz / this.rootScale,
        );
        const dq = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(this.yaw - this.initialYaw),
        );
        this.yawPart.position.copy(rest).sub(pivot).applyQuaternion(dq).add(pivot);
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

  // ---- 회전 중심 시각화 (튜닝용 디버그) ----
  setPivotVizVisible(visible) {
    if (!this.viz && visible) this.createPivotViz();
    if (this.viz) this.viz.group.visible = visible;
  }

  createPivotViz() {
    const scene = this.root.parent;
    if (!scene) return;
    const mkLine = (color) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
      line.renderOrder = 999;
      line.frustumCulled = false;
      return line;
    };
    const mkDot = (color) => {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 12, 8),
        new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }),
      );
      dot.renderOrder = 999;
      return dot;
    };
    this.viz = {
      group: new THREE.Group(),
      yawLine: mkLine(0xff33ff),     // 마젠타 세로선 = 요(좌우) 회전축
      yawDot: mkDot(0xff33ff),
      pitchLine: mkLine(0x33ffff),   // 시안 가로선 = 피치(상하) 회전축
      pitchDot: mkDot(0x33ffff),
      baseLine: mkLine(0xffd940),    // 노란 세로선 = 발사대(베이스) 기하 중심
      baseDot: mkDot(0xffd940),
      turretLine: mkLine(0x33ff55),  // 초록 세로선 = 포탑(회전부) 몸체 중심
      turretDot: mkDot(0x33ff55),
    };
    this.viz.group.add(
      this.viz.yawLine, this.viz.yawDot,
      this.viz.pitchLine, this.viz.pitchDot,
      this.viz.baseLine, this.viz.baseDot,
      this.viz.turretLine, this.viz.turretDot,
    );
    this.viz.group.visible = false;
    scene.add(this.viz.group);

    // 발사대 베이스(polySurface5, 회전하지 않음)의 월드 바운딩박스 중심 — 정적이라 1회 계산
    const base = findNode(this.root, "polySurface5") ?? this.root;
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(base);
    this.baseCenter = box.getCenter(new THREE.Vector3());
    const pos = this.viz.baseLine.geometry.attributes.position;
    pos.setXYZ(0, this.baseCenter.x, this.baseCenter.y - 1, this.baseCenter.z);
    pos.setXYZ(1, this.baseCenter.x, this.baseCenter.y + 6, this.baseCenter.z);
    pos.needsUpdate = true;
    this.viz.baseDot.position.set(this.baseCenter.x, this.baseCenter.y + 1.67, this.baseCenter.z);

    // 포탑(pCube10 서브트리) 몸체 중심 — 현재 자세에서 1회 계산해 기준점으로 저장.
    // 이후 turretOffset 변화량만큼 평행이동해 표시(회전 시 드리프트 없음).
    const turretBox = new THREE.Box3().setFromObject(this.yawPart);
    this.turretCenter0 = turretBox.getCenter(new THREE.Vector3());
    this.turretOffset0 = [...LAUNCHER.turretOffset];
  }

  /** 매 프레임 (표시 중일 때만 비용 발생) */
  updatePivotViz() {
    if (!this.viz || !this.viz.group.visible) return;
    this.root.updateMatrixWorld(true);

    // 요 축: 루트 로컬 피벗 → 월드 세로선
    const [ox, oz] = LAUNCHER.yawPivotOffset;
    const yawPivot = new THREE.Vector3(
      this.yawPos0.x + ox / this.rootScale, this.yawPos0.y, this.yawPos0.z + oz / this.rootScale,
    );
    this.root.localToWorld(yawPivot);
    let pos = this.viz.yawLine.geometry.attributes.position;
    pos.setXYZ(0, yawPivot.x, yawPivot.y - 1, yawPivot.z);
    pos.setXYZ(1, yawPivot.x, yawPivot.y + 6, yawPivot.z);
    pos.needsUpdate = true;
    this.viz.yawDot.position.set(yawPivot.x, yawPivot.y + 1.67, yawPivot.z); // 총구 높이에 점

    // 피치 축: pCube10 로컬 피벗 → 월드, 축 방향 = pCube10의 X축 (요를 따라 회전)
    const [py, pz] = LAUNCHER.pitchPivotOffset;
    const pitchPivot = new THREE.Vector3(
      this.pitchPos0.x, this.pitchPos0.y + py / this.rootScale, this.pitchPos0.z + pz / this.rootScale,
    );
    this.yawPart.localToWorld(pitchPivot);
    const xAxis = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(this.yawPart.getWorldQuaternion(new THREE.Quaternion()));
    pos = this.viz.pitchLine.geometry.attributes.position;
    pos.setXYZ(0, pitchPivot.x - xAxis.x * 2.5, pitchPivot.y - xAxis.y * 2.5, pitchPivot.z - xAxis.z * 2.5);
    pos.setXYZ(1, pitchPivot.x + xAxis.x * 2.5, pitchPivot.y + xAxis.y * 2.5, pitchPivot.z + xAxis.z * 2.5);
    pos.needsUpdate = true;
    this.viz.pitchDot.position.copy(pitchPivot);

    // 포탑 중심: 기준점 + turretOffset 변화량 (월드 단위 X/Z 평행이동)
    const tc = this.turretCenter0;
    const tcx = tc.x + (LAUNCHER.turretOffset[0] - this.turretOffset0[0]);
    const tcz = tc.z + (LAUNCHER.turretOffset[1] - this.turretOffset0[1]);
    pos = this.viz.turretLine.geometry.attributes.position;
    pos.setXYZ(0, tcx, this.baseCenter.y - 1, tcz);
    pos.setXYZ(1, tcx, this.baseCenter.y + 6, tcz);
    pos.needsUpdate = true;
    this.viz.turretDot.position.set(tcx, this.baseCenter.y + 1.5, tcz);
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
