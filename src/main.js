// 부트스트랩 — 모든 모듈 배선 + 메인 루프.
// 루프 구조: 렌더 프레임마다 update류 → time.advance가 고정 50Hz 스텝 실행 → 카메라/FX/UI → 렌더.

import * as THREE from "three";
import { loadLevel } from "./level.js";
import { CollisionWorld } from "./physics/colliders.js";
import { integrateRocket } from "./physics/world.js";
import { RocketController } from "./rocket/controller.js";
import { applyAerodynamics } from "./rocket/aerodynamics.js";
import { applyGroundBoost } from "./rocket/groundBoost.js";
import { CameraRig } from "./camera/rig.js";
import { CameraShake } from "./camera/shake.js";
import { SpeedFov } from "./camera/speedFov.js";
import { Launcher } from "./game/launcher.js";
import { CheckpointManager } from "./game/checkpoints.js";
import { GameTimer } from "./game/timer.js";
import { FuelUsage } from "./game/fuel.js";
import { Targets } from "./game/target.js";
import { EnemySpawners } from "./game/enemyMissile.js";
import { ComboTracker } from "./game/comboTracker.js";
import { RetroPass } from "./fx/retroPass.js";
import { particleViewHeight } from "./fx/particles.js";
import { RocketFx, BurstFx, MissileFx } from "./fx/presets.js";
import { SpeedLines } from "./fx/speedLines.js";
import { AudioManager } from "./audio/audioManager.js";
import { Hud } from "./ui/hud.js";
import { ComboHud } from "./ui/comboHud.js";
import { CheckpointIndicator } from "./ui/checkpointIndicator.js";
import { SettingsPanel } from "./ui/settingsPanel.js";
import { DevMode } from "./ui/devMode.js";
import { input } from "./core/input.js";
import { time } from "./core/time.js";
import { events } from "./core/events.js";
import { loadSettings, settings } from "./data/settings.js";
import { IMPACT_JUICE, LAUNCHER, RETRO } from "./data/tuning.js";
import { clamp01, inverseLerp } from "./core/math.js";

async function boot() {
  loadSettings();

  const canvas = document.getElementById("game-canvas");
  const uiRoot = document.getElementById("ui-root");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 2, 0.3, 1000);

  const world = new CollisionWorld();
  const handles = await loadLevel(scene, world);

  // ---- 코어 오브젝트 ----
  const rig = new CameraRig(camera, handles.rocket);
  const rocket = new RocketController(handles.rocket, camera, rig);
  rocket.resetTo(
    new THREE.Vector3().fromArray(handles.level.roots.rocket.pos),
    new THREE.Quaternion().fromArray(handles.level.roots.rocket.quat),
  );
  handles.rocket.scale.fromArray(handles.level.roots.rocket.scale);

  const timer = new GameTimer();
  const fuel = new FuelUsage(rocket);
  const launcher = new Launcher(handles.launcher, rocket, rig);
  const checkpoints = new CheckpointManager(handles.checkpoints, rocket, timer);
  const targets = new Targets(handles.rx7s, world, timer);
  const enemies = new EnemySpawners(scene, handles.enemySpawners, rocket, world);
  const combo = new ComboTracker(rocket, world);
  combo.reset();

  const shake = new CameraShake(camera, rocket);
  const speedFov = new SpeedFov(camera, rocket);
  const retro = new RetroPass(renderer);
  const rocketFx = new RocketFx(scene, rocket);
  const burstFx = new BurstFx(scene);
  const missileFx = new MissileFx(scene, enemies);
  const speedLines = new SpeedLines(uiRoot, rocket);
  const audio = new AudioManager(rocket, camera);

  const hud = new Hud(uiRoot, timer, fuel, checkpoints);
  const comboHud = new ComboHud(uiRoot);
  const indicator = new CheckpointIndicator(uiRoot, checkpoints, camera, rocket);
  const panel = new SettingsPanel(uiRoot, { checkpointManager: checkpoints });
  const devMode = new DevMode(uiRoot, launcher, camera);

  // ImpactJuice: 폭발 → 거리 감쇠 트라우마
  events.on("exploded", (pos) => {
    const d = rocket.object.position.distanceTo(pos);
    const falloff = 1 - clamp01(inverseLerp(IMPACT_JUICE.falloffStart, IMPACT_JUICE.falloffEnd, d));
    if (falloff > 0) events.emit("trauma", IMPACT_JUICE.trauma * falloff);
  });

  launcher.reset();
  rig.reset();

  // ---- 재시작 (R) ----
  function restart() {
    rocket.resetTo(
      new THREE.Vector3().fromArray(handles.level.roots.rocket.pos),
      new THREE.Quaternion().fromArray(handles.level.roots.rocket.quat),
    );
    timer.reset();
    fuel.reset();
    checkpoints.reset();
    targets.reset();
    enemies.reset();
    combo.reset();
    launcher.reset();
    rig.reset();
    rocketFx.reset();
    burstFx.reset();
    missileFx.reset();
    // 트랜지언트 연출 상태도 초기화 (원본은 씬 리로드라 전부 리셋됨)
    shake.trauma = 0;
    speedFov.punch = 0;
    time.hitStopRemaining = 0;
    time.slowMoTarget = 1;
    time.slowMoCurrent = 1;
    comboHud.clearPopups();
    events.emit("restart");
  }

  // ---- 시작 오버레이 (포인터락 + 오디오) ----
  const startOverlay = document.getElementById("click-to-start");
  startOverlay.addEventListener("click", async () => {
    startOverlay.style.display = "none";
    if (!panel.open) input.requestLock();
    await audio.init();
  });
  canvas.addEventListener("click", () => {
    if (!panel.open && !input.pointerLocked && startOverlay.style.display === "none") {
      input.requestLock();
    }
  });

  // 레트로 필터 상태에 따라 카메라 종횡비 동기화
  // (필터 ON: 480×240 렌더타깃 비율 2:1 — 원본과 동일 / OFF: 화면 비율 네이티브 렌더)
  function applyViewMode() {
    retro.enabled = settings.retroFilter;
    camera.aspect = retro.enabled ? 2 : window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    particleViewHeight.value = retro.enabled ? RETRO.height : window.innerHeight;
  }
  applyViewMode();

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    applyViewMode();
  });

  // ---- 고정 스텝 ----
  function fixedStep(dt) {
    rocket.fixedStep(dt);
    applyAerodynamics(rocket);
    applyGroundBoost(rocket, world);
    integrateRocket(rocket, world, dt);
    checkpoints.fixedStep();
    enemies.fixedStep(dt);
    combo.fixedStep(dt);
  }

  // ---- 메인 루프 ----
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let rawDt = (now - last) / 1000;
    last = now;
    rawDt = Math.min(rawDt, 0.1);

    panel.update();
    if (retro.enabled !== settings.retroFilter) applyViewMode(); // 설정 패널 토글 반영
    if (input.justPressed("KeyR") && !panel.open) restart();

    // 일시정지(설정 패널·포인터락 이탈·시작 전) 중에는 게임플레이 입력 차단
    const active = !time.paused;
    if (active) {
      launcher.update();
      rocket.update();
    }
    launcher.updatePivotViz();

    const { dt } = time.advance(rawDt, fixedStep);

    if (active) {
      timer.update(dt);
      fuel.update(dt);
    }

    if (window.__debugCam) {
      // 진단용 고정 카메라 (rig 무시)
      const c = window.__debugCam;
      camera.position.set(c.pos[0], c.pos[1], c.pos[2]);
      camera.lookAt(c.look[0], c.look[1], c.look[2]);
    } else {
      rig.update(rawDt);
      shake.apply(rawDt);
      speedFov.update(rawDt);
    }

    rocketFx.update(dt);
    burstFx.update(dt);
    missileFx.update(dt);
    speedLines.update(rawDt);
    audio.update(rawDt);

    hud.update();
    comboHud.update(rawDt);
    indicator.update();

    retro.render(scene, camera);
    input.endFrame();
  }

  input.attach(canvas);
  requestAnimationFrame(frame);

  // 자동화 검증용 디버그 훅
  window.__game = {
    get state() {
      return {
        rocket: {
          pos: rocket.object.position.toArray().map((v) => +v.toFixed(2)),
          vel: rocket.velocity.toArray().map((v) => +v.toFixed(2)),
          speed: +rocket.speed.toFixed(2),
          alive: rocket.alive,
          kinematic: rocket.kinematic,
          thrusting: rocket.isThrusting,
        },
        timer: { elapsed: +timer.elapsed.toFixed(2), running: timer.running },
        checkpoints: { passed: checkpoints.passed, total: checkpoints.total },
        combo: { total: combo.totalScore, pending: combo.pendingScore, mult: combo.multiplier },
        missiles: enemies.missiles.length,
        launcherFired: launcher.fired,
        timeScale: +time.timeScale.toFixed(2),
      };
    },
    restart,
    allowUnlockedPlay(v) {
      panel.allowUnlockedPlay = v;
    },
    get launcherInitialYaw() {
      return launcher.initialYaw;
    },
    /** 발사대 요 피벗 실시간 보정 (월드 단위). 마음에 드는 값을 tuning.js에 적으면 됨. */
    setYawPivot(x, z) {
      LAUNCHER.yawPivotOffset[0] = x;
      LAUNCHER.yawPivotOffset[1] = z;
      launcher.applyAim();
      launcher.snapRocketToMuzzle();
      launcher.setPivotVizVisible(true);
      console.log(`yawPivotOffset = [${x}, ${z}]`);
    },
    /** 발사대 피치(상하) 피벗 실시간 보정 (월드 단위 [y, z]). */
    setPitchPivot(y, z) {
      LAUNCHER.pitchPivotOffset[0] = y;
      LAUNCHER.pitchPivotOffset[1] = z;
      launcher.applyAim();
      launcher.snapRocketToMuzzle();
      launcher.setPivotVizVisible(true);
      console.log(`pitchPivotOffset = [${y}, ${z}]`);
    },
    /** 포탑(회전부) 휴지 위치 실시간 보정 (월드 단위 [x, z]). */
    setTurretOffset(x, z) {
      LAUNCHER.turretOffset[0] = x;
      LAUNCHER.turretOffset[1] = z;
      launcher.applyAim();
      launcher.snapRocketToMuzzle();
      launcher.setPivotVizVisible(true);
      console.log(`turretOffset = [${x}, ${z}]`);
    },
    /** 회전 중심 시각화 토글 — 마젠타=요 축, 시안=피치 축, 노랑=발사대 중심 */
    showPivots(v = true) {
      launcher.setPivotVizVisible(v);
    },
    /** 데브모드 토글: 시각화 + 방향키 피벗 이동 + 튜닝 패널 */
    dev(v = true) {
      devMode.setEnabled(v);
    },
    scene,
    THREE,
    /** 테스트용: 로켓을 지정 위치·속도로 즉시 발사 상태로 만든다. */
    hurl(pos, vel) {
      rocket.alive = true;
      rocket.kinematic = false;
      rocket.enabled = true;
      rocket.object.visible = true;
      rocket.object.position.set(pos[0], pos[1], pos[2]);
      rocket.velocity.set(vel[0], vel[1], vel[2]);
      rocket.touchingIds = new Set();
      launcher.fired = true;
    },
    pillars: () => handles.level.pillars,
    aim(pitchDeg, yawDeg) {
      launcher.pitch = pitchDeg;
      if (yawDeg !== undefined) launcher.yaw = yawDeg;
      launcher.applyAim();
      launcher.snapRocketToMuzzle();
    },
  };
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById("click-to-start");
  if (el) el.textContent = "로드 실패 — 콘솔을 확인하세요: " + e.message;
});
