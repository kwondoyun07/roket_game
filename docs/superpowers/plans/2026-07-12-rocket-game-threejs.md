# Flying Thing three.js 재작성 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unity 게임 "Flying thing"을 원본과 동일한 조작감·게임플레이로 Vite + three.js 웹앱으로 재작성한다.

**Architecture:** 고정 50Hz 물리 스텝 + 가변 렌더 루프. 원본 C# 스크립트(디컴파일)를 모듈별로 1:1 이식하고, 씬에서 추출한 튜닝 값을 `src/data/tuning.js` 한 곳에 모은다. 렌더는 480×240 렌더타깃 → NearestFilter 업스케일(레트로 룩). UI는 DOM 오버레이.

**Tech Stack:** three.js, three-mesh-bvh, Vite, vitest(순수 로직 단위 테스트), WebAudio. 에셋 추출은 Python(UnityPy, trimesh).

**참고 자료:**
- 스펙: `docs/superpowers/specs/2026-07-12-rocket-game-threejs-design.md`
- 디컴파일 원본: 스크래치패드 `decompiled/*.cs` (RocketController.cs 등 43개)
- 씬 덤프: 스크래치패드 `scene_dump.json`, `mb_dump.txt`, `extra_dump.txt`

---

## 튜닝 값 (씬 추출, 최종본 — 코드 기본값이 아니라 이 값을 쓸 것)

| 모듈 | 파라미터 | 값 |
|---|---|---|
| 물리 | gravity | (0, -9.81, 0), fixedDelta 0.02s |
| Rocket | 시작 pos/rot | (-16.61193, 2.67695, -139.62172) / quat(0.65914, 0.25599, -0.25599, 0.65914), scale 1.5657 |
| RocketController | thrustForce | 25 (질량 1 → force) |
| | turnSpeed | 220 °/s |
| | zeroGravity | false (중력 켜짐) |
| | boostChargeTime / boostDuration / boostAcceleration / boostCooldown | 1.8s / 1.0s / 200 / 2s |
| | boostFovPunch / boostShockwave | 16 / 0.8 |
| | boosterFadeIn/Out | 0.08 / 0.35 |
| | boosterMinPitch/MaxPitch/pitchAtSpeed | 1.6 / 3.0 / 150 |
| | 조향 토글 | alignHeadingToCamera=1, alignAllAxes=1, mouseFreeLook=1, cameraFreeByDefault=0, chainLatchSteering=1, perAxisLatch=0, cameraRelativeYaw=1, tipThroughCenter=1, latchYawAxisWhileHeld=1, latchTurnAxis=1, invertPitch=0, invertYaw=0 |
| RocketAerodynamics | liftStrength/minSpeed/speedPower/maxLiftAccel | 0.003 / 6 / 2 / 50 |
| | lateralDrag/axialDrag/bidirectional | 0.1 / 0 / true |
| GroundProximityBoost | threshold/boostMultiplier/rampPower/onlyWhileThrusting | 4 / 1.6 / 1.5 / true, rearPoint=(0,-0.412,0) 로컬 |
| RocketExplosion | crashSpeed / explosionLifetime | 10 / 10s |
| FuelUsage | thrustBurnRate / boostBurnRate | 5 / 15 |
| ComboTracker | nearMissRadius/nearMissMinSpeed | 1.0 / 10 |
| | comboDuration / flip/spin/roll 점수 | 2.5s / 100/100/120 |
| | traumaPerTrick/PerMultiplier | 0.3 / 0.03 |
| | hitStopEveryNth/Duration/TimeScale | 5 / 0.1 / 0.1 |
| | bankTrauma / bailTrauma | 0.5 / 0.65 |
| Camera (rig) | lookOffset/smoothTime/distance(min..max) | (0,1,0) / 0.01 / 6 (4..25) |
| | yawSpeed/pitchSpeed/minPitch/maxPitch | 0.1 / 0.1 / -50 / 89 |
| | zoomSpeed/zoomSmoothTime | 0.1 / 0.08 |
| | slowMo scale/rampIn/rampOut | 0.25 / 0.12 / 0.2 |
| | followPitchAngle/yawSmoothTime/headingDeadzone | 40 / 0.3 / 0.15 |
| | launcherRotationOffset | (-70, 0, 0) |
| CameraShake (Main Camera) | maxPos/maxRot/freq/decay/exp/sharp | 0.35 / 6 / 30 / 3.5 / 1.6 / 2.5 |
| | rumbleStart/Full/max/curve | 20 / 300 / 0.048 / 1.5 |
| SpeedFOV | base/max/speedForMax/boostBonus/curve/resp | 60 / 70 / 150 / 0 / 0.7 / 6 |
| | rumbleAmp/rumbleSpeed/punchDecay | 0.5 / 34 / 8 |
| ImpactJuice | trauma/falloffStart/falloffEnd/fovPunch | 1.0 / 20 / 120 / 0 |
| MissileLauncher | launchForce/aimSensitivity/minPitch/maxPitch | 30 / 0.12 / -60 / 10 |
| | launchFovPunch/launchTrauma | 14 / 0.6 |
| MissileSpawner ×2 | spawnInterval/initialLaunchForce | 5s / 25 (위로) |
| EnemyMissile | stopHomingDistance/turnSpeed/activationDelay/flightSpeed | 4 / 90°/s / 1.0s / 30 |
| Target(RX-7) ×2 | hitRadius / 위치 | 6 / (-75.4,-2.63,-87.8), (188.15567,-2.63,-173.10858) |
| CheckpointManager | requireTarget=true, targetRadius | 6 (타겟 = 첫 번째 RX-7) |
| Checkpoint ×5 | hitRadius 3, 부모 (-39.65195,-13.8332,-87.00529) + 로컬: (0.74,33.11,-9.97)·(28.9,68.7,8.8)·(31.79,26.3,5.12) [셋 다 yaw≈89.0°: quat(0,0.70091,0,0.71325)], (31.96,18.08,-28.18)·(10.79,45.43,-14.87) [무회전] |
| GameTimer | boostKey=Space, showHundredths | true |
| DynamicWindAudio | minSpeed/maxSpeed/minVol/maxVol/minPitch/maxPitch | 10 / 150 / 0.2 / 6(→1로 클램프) / 0.8 / 2.0 |
| VelocityAlignedBurn(airBurn) | start/full/curve/maxEmission | 100 / 300 / 1.6 / 1000, 색 흰→(1,0.9,0.3)→(1,0.25,0.1) |
| SpeedLines | start/full/boostBoost/maxAlpha/zoom | 32 / 85 / 0.35 / 0.5 / 0.12 (기본값; 씬 미확인 → 코드 기본값 사용) |
| 레트로 | 렌더타깃 480×240, NearestFilter | 배경색 rgb(0, 0.123, 0.185) |
| 레벨 | 바닥 | box, pos(-3,-710,63), scale(522.5625,1415.07275,700.00665) → 윗면 y≈-2.46 |
| | 기둥 100개 | scale(1,131.52159,1), y=4.74, 좌표는 level.json |
| | Directional Light | intensity 2, quat(0.40822,-0.23457,0.10938,0.87543) |
| 키 | Space 추진·발사·타이머시작 / WASD 조향 / LShift 부스트 / C 카메라모드 / R 재시작 / P 스킨 / Tab 설정 / LMB 프리룩 / RMB 슬로모 / 휠 줌 | |

**설정 패널 항목** (원본 MovementSettingsUI): Camera follow mode, Align heading to camera, Align all axes, Mouse free-look(LMB), Camera free by default, Latch turn axis, Chain-lock steering, Per-axis latch, Turn relative to camera when facing it, Aerodynamics, Invert pitch, Invert yaw, Combo text, Checkpoints, Thrust 슬라이더(15..50), Rotation speed 슬라이더(100..300). localStorage 키: `settings.*` (원본 PlayerPrefs 키 그대로).

**튜토리얼 텍스트** (원본 그대로): "WASD - Rotation (relative to the camera)\nSpace - Thrust\nShift - Power boost\nRMB - Slow Mo\nLMB - Rotate camera without rotating the rocket\nTAB - Settings\n..." (mb_dump.txt 78-80행 참고)

---

## 파일 구조

```
roket_game/
├─ index.html                    # 캔버스 + UI 오버레이 루트, 픽셀 폰트 로드
├─ package.json  vite.config.js  vitest 설정 포함
├─ public/assets/
│  ├─ models/ rocket.glb, rx7.glb, launcher.glb, structure.glb
│  ├─ audio/  booster.wav, charge.wav, boost.wav, explosion.wav, wind.wav,
│  │          launch1.wav, launch2.wav, checkpoint.wav, spawn.wav …
│  ├─ textures/ grid_black.png, grid_darkgray.png
│  └─ level.json                 # 기둥/체크포인트/스포너/타겟/시작 트랜스폼
├─ tools/ (Python)
│  ├─ export_assets.py           # 메시→GLB, 오디오→WAV, 텍스처→PNG
│  └─ build_level_json.py        # scene_dump.json → level.json
└─ src/
   ├─ main.js                    # 부트스트랩, 루프, 모듈 배선
   ├─ data/tuning.js             # 위 표 전체를 상수 객체로
   ├─ core/input.js              # 키/마우스 상태, wasPressedThisFrame 에뮬레이션
   ├─ core/time.js               # timeScale(슬로모·히트스톱·일시정지), scaled/unscaled dt
   ├─ core/events.js             # explosionEvents 등 이벤트 버스
   ├─ core/prefs.js              # localStorage 래퍼 (PlayerPrefs 대응)
   ├─ core/math.js               # smoothDamp, smoothDampAngle, moveTowards, angleAxis 헬퍼
   ├─ physics/world.js           # 고정 스텝 적분, 충돌 질의 소유
   ├─ physics/colliders.js       # AABB 목록 + BVH 메시, sphereCast/raycast/closestPoint
   ├─ rocket/controller.js       # RocketController 이식 (조향 래치 전부)
   ├─ rocket/aerodynamics.js     # RocketAerodynamics 이식
   ├─ rocket/groundBoost.js      # GroundProximityBoost 이식
   ├─ rocket/explosion.js        # RocketExplosion 이식
   ├─ camera/rig.js              # RocketCameraController 이식 (발사대/궤도/추적 + 슬로모)
   ├─ camera/shake.js            # CameraShake 이식 (Perlin 노이즈)
   ├─ camera/speedFov.js         # SpeedFOV 이식
   ├─ game/launcher.js           # MissileLauncher 이식 (조준→발사)
   ├─ game/checkpoints.js        # Checkpoint+Manager 이식 (디스크 통과 판정)
   ├─ game/comboTracker.js       # ComboTracker 이식 (회전 누적·근접 통과)
   ├─ game/timer.js  game/fuel.js
   ├─ game/enemyMissile.js       # Spawner+EnemyMissile 이식
   ├─ game/target.js             # Target 이식 (폭발 반경 판정)
   ├─ game/gameManager.js        # R 재시작 (전체 상태 리셋)
   ├─ fx/particles.js            # Points 기반 경량 파티클 시스템
   ├─ fx/presets.js              # thrust/boost/charge/airburn/explosion/checkpoint 프리셋
   ├─ fx/speedLines.js           # 캔버스 오버레이 방사형 스트릭 (원본 텍스처 생성 알고리즘)
   ├─ fx/retroPass.js            # 480×240 RT → 풀스크린 쿼드
   ├─ ui/hud.js                  # 타이머/연료/진행 표시
   ├─ ui/comboHud.js             # 트릭 팝업/배수/점수 (DOM)
   ├─ ui/checkpointIndicator.js  # 화면 내 원 + 화면 밖 화살표
   ├─ ui/settingsPanel.js        # Tab 설정 + 튜토리얼 패널
   └─ audio/audioManager.js      # WebAudio: 루프 소스, 피치/볼륨 제어
tests/ (vitest)
   ├─ math.test.js  steering.test.js  discCross.test.js  combo.test.js  missile.test.js
```

**의존 관계**: core/* ← physics ← rocket/camera/game ← fx/ui/audio ← main. fx·ui·audio는 게임 상태를 읽기만 한다(이벤트 구독).

---

## Task 0: 에셋 추출 파이프라인 (Python)

**Files:** Create `tools/export_assets.py`, `tools/build_level_json.py`, 산출물 `public/assets/**`

- [ ] UnityPy로 메시 추출: `Rocket/default`(+Sphere 자식), `Pointy Rocket`, `bread`, `finx/finz`, `flipFlop`, `DilDoe`(+Sphere들), RX-7(`Low Poly Rx7`, `Floor`), 발사대(`pCube10`, `Barrel`, `polySurface5`), 구조물(`[generated-render-mesh]` 2개). 각 노드의 로컬 트랜스폼 유지, 서브메시별 머티리얼 → PBR(baseColor+emissive)로 trimesh Scene 조립 → GLB.
- [ ] 검증: `python tools/export_assets.py` 실행 → `assets/models/*.glb` 생성, three.js GLTFLoader 로드 확인은 Task 2에서.
- [ ] AudioClip 전수 추출 → WAV (파일명은 참조 관계로 명명: booster/charge/boost/explosion/wind/launch1/launch2/checkpoint/spawn).
- [ ] `Black_Prototype`/`Dark_Gray_Prototype` 머티리얼의 메인 텍스처 → PNG (없으면 프로시저럴 그리드로 생성).
- [ ] `build_level_json.py`: scene_dump.json → level.json (기둥 100개 [x,y,z], 체크포인트 5개 {pos,quat,radius}, 스포너 2기 {발사대 월드 트랜스폼}, 타겟 2대, 로켓 시작, 발사대 루트, 조명 방향). 월드 좌표로 미리 계산해 기록.
- [ ] Commit: `feat: Unity 에셋 추출 파이프라인 + 산출물`

## Task 1: Vite 스캐폴딩 + 코어 루프

**Files:** Create `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/core/{input,time,events,prefs,math}.js`, `src/data/tuning.js`, `tests/math.test.js`

- [ ] `npm create vite@latest . -- --template vanilla` 상당의 수동 구성 + `npm i three three-mesh-bvh` + `npm i -D vitest`.
- [ ] `core/math.js`: Unity 대응 헬퍼 구현 — `smoothDamp`(Unity 공식 알고리즘: Game Programming Gems 기반), `smoothDampAngle`, `moveTowards`, `deltaAngle`, `clamp01`, `inverseLerp`. 테스트: smoothDamp 수렴, deltaAngle(350,10)=20.
- [ ] `core/time.js`: `timeScale` 보유. 렌더 루프에서 `accumulator += dt*timeScale`, `while(accumulator>=0.02) fixedStep()`. `unscaledDt`도 노출. 히트스톱은 실시간 타이머로 timeScale 복원. 슬로모/히트스톱/설정 패널 pause가 겹칠 때 우선순위: pause(0) > hitstop > slowmo 램프.
- [ ] `core/input.js`: `pressed(code)`, `justPressed(code)`(프레임 시작마다 스왑), 마우스 delta/wheel/버튼, Pointer Lock 관리.
- [ ] `main.js`: 렌더러 + 빈 씬 + 루프. `npm run dev`로 배경색 확인.
- [ ] Commit: `feat: 프로젝트 스캐폴딩 + 고정 스텝 루프`

## Task 2: 레벨 로드 + 레트로 패스

**Files:** Create `src/fx/retroPass.js`, `src/level.js`(level.json → 씬 구성), Modify `src/main.js`

- [ ] level.json 로드 → 바닥/기둥 InstancedMesh(그리드 텍스처, 100개), structure.glb·rx7.glb·launcher.glb 배치, DirectionalLight(강도 2, 씬 quat) + ambient 약간.
- [ ] `retroPass.js`: `WebGLRenderTarget(480,240,{minFilter:NearestFilter,magFilter:NearestFilter})`, 씬 렌더 → OrthographicCamera 풀스크린 쿼드. 캔버스 CSS `image-rendering:pixelated`.
- [ ] physics/colliders.js: 기둥·바닥·차량 AABB 등록, structure는 three-mesh-bvh `MeshBVH`. `sphereIntersect(center,r)` → {hit, normal, depth, collider}, `raycast(origin,dir,maxDist,exclude)` 구현.
- [ ] 검증: dev 서버에서 픽셀화된 레벨이 보임 (임시 자유 카메라).
- [ ] Commit: `feat: 레벨 로드 + 480x240 레트로 렌더 패스`

## Task 3: 로켓 물리 + 조향 (가장 중요한 이식)

**Files:** Create `src/physics/world.js`, `src/rocket/{controller,aerodynamics,groundBoost}.js`, `tests/steering.test.js`

핵심 이식 노트 (RocketController.cs FixedUpdate → JS):
- 로켓 상태: `velocity`(Vector3), `noseDir`(Vector3, +Y가 기수), 위치. 회전은 매 스텝 `quatFromUnitVectors(up, noseDir)` — Unity `FromToRotation(Vector3.up, noseDir)`과 동일. **각속도는 항상 0으로** (원본이 매 스텝 `rb.angularVelocity = 0`).
- 조향 래치 로직 (원본 변수명 유지):
```js
// 매 fixedStep, 키 입력에서 yaw(-1/0/1: A/D), pitch(-1/0/1: S/W)
const pitching = Math.abs(pitch) > 1e-4, yawing = Math.abs(yaw) > 1e-4;
const steering = pitching || yawing;
if (yawing && !this.wasYawing) {           // cameraRelativeYaw 래치
  if (S.cameraRelativeYaw) {
    const nose2 = flatten(this.noseDir);   // y=0
    const camF = flatten(camera.forward);
    this.latchedYawSign = dot(nose2, camF) >= 0 ? 1 : -1;
  } else this.latchedYawSign = 1;
}
if (!S.chainLatchSteering) { this.captureForward(); this.captureRight(); }
else if (S.perAxisLatch) {
  if (pitching && !this.wasPitching) this.captureRight();
  if (yawing && !this.wasYawing) { this.captureForward(); this.latchedYawAxis = this.computeYawAxis(); }
} else if (steering && !this.wasSteering) {
  this.captureForward(); this.captureRight(); this.latchedYawAxis = this.computeYawAxis();
}
this.wasSteering = steering; this.wasPitching = pitching; this.wasYawing = yawing;
if (yawing && !this.yawWasHeldForAxis) this.pressYawAxis = this.computeYawAxis();
this.yawWasHeldForAxis = yawing;
if (steering) {
  const step = S.turnSpeed * FIXED_DT;     // deg
  if (pitching) this.noseDir.applyAxisAngle(this.latchedRight, rad(pitch * step));
  if (yawing) {
    const axis = S.latchYawAxisWhileHeld ? this.pressYawAxis
               : S.latchTurnAxis ? this.latchedYawAxis : this.computeYawAxis();
    if (axis.lengthSq() > 1e-5) this.noseDir.applyAxisAngle(axis.clone().normalize(), rad(yaw * step));
  }
  this.noseDir.normalize();
}
```
- `computeYawAxis(nose, forward)` (원본 그대로): `f=dot(nose,up); t=|f|; b=-sign(f)*forward; v=lerp(up*latchedYawSign, b, t); if(tipThroughCenter) v -= dot(v,nose)*nose; return v;`
- alignHeadingToCamera (followHeading 꺼져 있을 때만): alignAllAxes면 `camRot * inverse(prevCamRot)`을 noseDir에 적용, 아니면 카메라 yaw 변화량만 world-up 회전으로 적용. freeLook(LMB, cameraFreeByDefault로 반전) 중엔 적용하지 않되 prev는 갱신.
- 추력: `if (space && !thrustLocked) vel += up*(thrustForce/mass)*dt` + 슈퍼부스트 `vel += up*boostAcceleration*dt`. 중력 `vel += g*dt`. 위치 `pos += vel*dt` 후 충돌 해소(관통 밀어내기 + 상대속도 크래시 판정은 Task 5).
- 슈퍼부스트 시퀀스(코루틴 → 상태 머신): Shift ↓ → charge 1.8s(파티클·오디오) → boost 1.0s(uninterruptible, FOV 펀치 16 + 쇼크웨이브 트라우마 0.8) → 쿨다운 2s.
- Aerodynamics/GroundBoost: 원본 수식 그대로 (스펙 §2). GroundBoost 레이는 rearPoint 월드 좌표에서 -up 방향 raycast.
- [ ] `tests/steering.test.js`: computeYawAxis가 수평 기수에서 world-up 반환, 수직 기수에서 -forward 방향, tipThroughCenter 직교화 확인. 디스크·콤보와 함께 순수 함수로 작성.
- [ ] 임시 스폰(발사대 없이 공중 시작)으로 dev 서버 비행 확인.
- [ ] Commit: `feat: 로켓 물리·조향·부스트 이식`

## Task 4: 카메라 시스템

**Files:** Create `src/camera/{rig,shake,speedFov}.js`, Modify `src/main.js`

- [ ] rig.js — 원본 LateUpdate 대응(렌더 프레임마다): 마우스 delta로 yaw/pitch(잠금 중일 때만), 휠 줌(targetDistance, smoothDamp 0.08, prefs 저장), 위치 smoothDamp(0.01), `followHeading` 모드(C 토글): 기수 수평 성분으로 yaw smoothDampAngle(0.3), 피치 40 고정. launcher 모드: 발사대 회전 * (-70,0,0) 오프셋 고정. RMB 슬로모: `time.setSlowMo(pressed)` — moveTowards 램프(0.12/0.2, unscaled).
- [ ] shake.js — 트라우마 방식, Perlin 1D 노이즈(간단 구현) `sign(n)*|n|^(1/2.5)`, pos 0.35·rot 6°, 속도 럼블 20→300 → 0.048. **카메라 최종 행렬에 로컬 오프셋으로 적용** (rig 계산 후).
- [ ] speedFov.js — 원본 수식 그대로 (기본 60→70@150, curve 0.7, 부스트 럼블 sin, punch 감쇠 8/s, exp 스무딩 6).
- [ ] 검증: 비행하며 궤도/줌/슬로모/셰이크/FOV 동작 확인.
- [ ] Commit: `feat: 카메라 리그·셰이크·SpeedFOV`

## Task 5: 충돌·폭발 + 발사대 시퀀스

**Files:** Create `src/rocket/explosion.js`, `src/game/launcher.js`, `src/core/events.js` 배선, Modify `src/physics/world.js`

- [ ] 충돌 해소: 스텝 후 sphereIntersect(반경 ≈ 0.16*1.5657 캡슐 근사 → 구 반경 0.35). 관통시 normal 방향 밀어내기 + 상대속도 `dot(vel,normal)` < 0이면 반사 성분 제거(비탄성, PhysX 기본 bounciness 0). **충돌 직전 속도 크기 ≥ 10 → explode()**: 로켓 숨김 + 폭발 파티클 + `events.emit('exploded', pos)` + 입력 무시. (원본 collision.relativeVelocity ≈ 정적 지형이라 로켓 속도.)
- [ ] `events.js`: `exploded(pos)` 전역 이벤트 — Target/CheckpointManager/ImpactJuice가 구독. ImpactJuice: 로켓 기준 거리 감쇠(20..120) 트라우마 1.0.
- [ ] launcher.js: 게임 시작 상태. 마우스로 yawPart/pitchPart 회전(감도 0.12, pitch -60..10), 로켓을 muzzle에 키네마틱 부착, Space → `isKinematic=false`, 임펄스 30*up, `LockThrustUntilRelease()`(Space 뗄 때까지 추진 잠금 — 원본 동일), 카메라 launcher 모드 해제, FOV 펀치 14 + 트라우마 0.6, 발사음 2개.
- [ ] R 재시작(gameManager.js): 모든 모듈 reset() 호출(타이머/콤보/체크포인트/미사일/로켓/발사대) — 페이지 리로드 없이.
- [ ] 검증: 발사→비행→충돌 폭발→R 리셋 사이클.
- [ ] Commit: `feat: 충돌·폭발·발사대 시퀀스·재시작`

## Task 6: 체크포인트 + 타겟 + 타이머 + 연료

**Files:** Create `src/game/{checkpoints,target,timer,fuel}.js`, `tests/discCross.test.js`

- [ ] 디스크 통과 판정 (원본 PassedThroughDisc 그대로):
```js
export function passedThroughDisc(center, normal, radius, a, b) {
  const d0 = a.clone().sub(center).dot(normal);
  const d1 = b.clone().sub(center).dot(normal);
  if (d0 * d1 > 0) return false;
  const denom = d0 - d1;
  if (Math.abs(denom) < 1e-8) return false;
  const t = d0 / denom;
  if (t < 0 || t > 1) return false;
  const p = a.clone().lerp(b, t).sub(center);
  p.addScaledVector(normal, -p.dot(normal));
  return p.lengthSq() <= radius * radius;
}
```
  테스트: 정면 통과 true, 가장자리 밖 false, 평면 안 건넘 false, 역방향 통과 true.
- [ ] 체크포인트 링 비주얼: TorusGeometry(반경 3, 튜브 0.15, 청색 발광) + 파티클 링. 통과 시 사운드 + 버스트 + 제거.
- [ ] Manager: 매 스텝 이전→현재 위치로 판정, 전부 통과 + 타겟 파괴 시 `timer.forceStop()`. `checkpointsEnabled=false`면 링 숨김 + `allowStop=true`.
- [ ] target.js: `exploded` 이벤트 수신, 반경 6 내면 차량 제거 + 파괴 파티클 + 타이머 정지(allowStop 조건부).
- [ ] timer.js: 최초 Space에 시작, mm:ss.cc 표시. fuel.js: IsThrusting 5/s + IsBoosting 15/s.
- [ ] Commit: `feat: 체크포인트·타겟·타이머·연료`

## Task 7: 적 미사일

**Files:** Create `src/game/enemyMissile.js`, `tests/missile.test.js`

- [ ] 스포너 2기(level.json의 배럴 월드 위치): 5초마다 미사일 생성, 스폰 임펄스 25(배럴 up), 중력 적용 상태로 1.0s 대기 → 점화(파티클) → 이후 매 스텝: 타겟(로켓)까지 거리 > 4면 `rotateTowards(up, toTarget, 90°/s*dt)`, 속도 = `up * 30` (고정 — 중력 무시, 원본 그대로 velocity 직접 대입).
- [ ] 충돌(스포너 제외) 시 폭발 프리팹 + exploded 이벤트 + 제거. 로켓과의 근접 충돌도 동일(로켓 크래시 판정은 상대속도로 자동 발동).
- [ ] `rotateTowards` 단위 테스트: 최대 각속도 제한 확인.
- [ ] 검증: 발사대 근처 비행 시 미사일이 쫓아오고 회피 가능.
- [ ] Commit: `feat: 유도 적 미사일`

## Task 8: 콤보 시스템

**Files:** Create `src/game/comboTracker.js`, `tests/combo.test.js`

- [ ] 회전 누적 (원본 TrackRotation): `dq = rot * inverse(prevRot)` → angle-axis, angle>180이면 -360, **로컬 변환**: `local = inverse(rot) * (axis*angle)`, `spinAccum += local`. x≥360 → FLIP(100), z→SPIN(100), y→ROLL(120). while 루프로 다회전 처리.
- [ ] 근접 통과: 매 스텝 속도 ≥ 10일 때 반경 1.0 내 콜라이더 집합 추적(최근접 거리 기록), 벗어난 순간 `closeness = 1 - min/1.0`, ≥0.15면 50~250점 lerp, 라벨 3단계.
- [ ] 배수/뱅크/베일: 트릭마다 multiplier++, 점수 = base×multiplier, 타이머 2.5s 리셋. 만료 → 뱅크(총점 합산, 트라우마 0.5). 충돌 → 베일(팬딩 소멸, 트라우마 0.65, 히트스톱 0.15s). 배수 5의 배수 → 히트스톱(0.1s, 0.1×).
- [ ] 테스트: 축별 누적(두 스텝 180°+180° = 1 FLIP), 다축 동시, 뱅크/베일 상태 전이.
- [ ] Commit: `feat: 트릭 콤보 시스템`

## Task 9: FX (파티클·스피드라인) + 오디오

**Files:** Create `src/fx/{particles,presets,speedLines}.js`, `src/audio/audioManager.js`

- [ ] particles.js: 풀 기반 Points 시스템 — 파라미터(rate, lifetime, 초기속도 원뿔, 크기/색 커브, additive). 프리셋: thrust(엔진 아래 지속), charge(빨아들임), boost(대형 화염), airburn(속도 100→300 램프, 색 흰→노랑→빨강, velocity 반대 방향 정렬), explosion(버스트 + 스모크), checkpointPass(링 버스트), missileTrail.
- [ ] speedLines.js: 원본 텍스처 생성 알고리즘(sin 해시, 140줄, density 0.55, sharpness 3)을 캔버스 2D로 1회 생성 → 풀스크린 오버레이 div, 속도 32→85 알파 0..0.5, scale 1+0.12t. **레트로 패스 뒤에** 합성(원본 sortingOrder 500 = 캔버스 위).
- [ ] audioManager.js: WAV 로드, 루프 소스(booster: 볼륨 페이드 0.08/0.35 + 피치 1.6→3.0@150, wind: 10→150 볼륨·피치), 원샷(발사·폭발·체크포인트·차지·부스트). 첫 클릭에 AudioContext resume. 슬로모 시 전체 playbackRate를 timeScale에 연동(원본 Unity 기본 동작 대응— pitch는 timeScale 영향 안 받으므로 **연동하지 않음**이 원본에 충실. 생략.)
- [ ] Commit: `feat: 파티클·스피드라인·오디오`

## Task 10: UI (HUD·콤보 팝업·인디케이터·설정 패널)

**Files:** Create `src/ui/{hud,comboHud,checkpointIndicator,settingsPanel}.js`, Modify `index.html`(오버레이 루트, 픽셀 폰트 @font-face 또는 시스템 모노)

- [ ] hud.js: 우상단 타이머(0:00.00), 연료 카운터, "Collected: n/5" — 원본 위치 대응.
- [ ] comboHud.js: 트릭 팝업(easeOutBack 팝인 0.22s → 홀드 0.55s → 위로 110px 떠오르며 페이드 0.55s, 랜덤 오프셋 ±100/±30, 틸트 ±7°, 노랑 그라디언트+검정 아웃라인), xN 배수 + 팬딩 점수, BANKED(초록)/BAILED!(빨강), SCORE 카운터 펀치 스케일.
- [ ] checkpointIndicator.js: 남은 체크포인트를 매 프레임 투영 — 화면 안: 원(초록 0.4,1,0.6), 화면 밖: 가장자리로 클램프한 원+방향 화살표(노랑), 뒤쪽이면 화면 중심 대칭 반전(원본 로직), 최근접은 흰색 1.35배.
- [ ] settingsPanel.js: Tab 토글 — pause(timeScale 0) + 커서 해제. 토글 목록/슬라이더 2개(위 표), localStorage 저장·로드, 우측에 튜토리얼 패널(원본 텍스트). 열 때 값 리프레시.
- [ ] Commit: `feat: HUD·콤보 팝업·인디케이터·설정 패널`

## Task 11: 통합 폴리시 + 검증 + 빌드

- [ ] 원본 대조 체크리스트: 발사 시퀀스/추진 잠금, 슬로모 중 팝업·셰이크는 실시간, 파괴 후에도 타이머는 체크포인트 미완이면 계속(allowStop), 부스트 중 추진 파티클, 체크포인트 OFF 설정 시 즉시 완료 가능.
- [ ] `npx vitest run` 전체 통과.
- [ ] `npm run build` + `npx vite preview` — 프로덕션 번들 동작 확인 (Vercel 대응: 기본 outDir dist, SPA 아님·정적).
- [ ] /code-review 수준 검토(Workflow 멀티에이전트 리뷰) 후 수정.
- [ ] `.gitignore`(node_modules, dist), README(조작법, 개발/빌드/배포 명령), 최종 커밋.

## 자체 검토 결과

- 스펙 §2 기능 전부 태스크에 매핑됨 (조향 옵션 → T3, 레트로 → T2, 콤보 → T8, 설정 → T10 …).
- 원본 SurfaceSurfBoost·ObstacleProximityAudio·RocketWinglets는 **씬에서 비활성**이므로 구현 생략(설정 패널의 Aerodynamics 토글만 유지) — 원본 충실 재현 원칙에 부합.
- Follow-heading 카메라와 alignHeadingToCamera 동시 사용 시 원본은 align을 무시(순환 방지) — T3에 반영됨.
