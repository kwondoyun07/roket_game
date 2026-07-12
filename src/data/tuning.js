// 원본 Unity 씬(level0)에서 추출한 튜닝 값. 단위: 미터/초/도.
// 좌표는 이미 three.js 오른손 좌표계로 변환된 level.json과 짝을 이룬다.

export const FIXED_DT = 0.02; // Unity fixedDeltaTime (50Hz)
export const GRAVITY = -9.81;

export const ROCKET = {
  mass: 1,
  radius: 0.35,            // 캡슐(r 0.1, h 0.86, scale 1.5657) 근사 구
  thrustForce: 25,         // Space 추진력 (기본값, 설정에서 15..50)
  turnSpeed: 220,          // 조향 속도 °/s (설정에서 100..300)
  zeroGravity: false,
  // 슈퍼부스트
  boostChargeTime: 1.8,
  boostDuration: 1.0,
  boostAcceleration: 200,
  boostCooldown: 2.0,
  boostFovPunch: 16,
  boostShockwave: 0.8,
  // 부스터 오디오
  boosterFadeIn: 0.08,
  boosterFadeOut: 0.35,
  boosterMinPitch: 1.6,
  boosterMaxPitch: 3.0,
  pitchAtSpeed: 150,
  boosterVolume: 0.108,
  // 조향 옵션 기본값 (씬 값)
  steering: {
    invertPitch: false,
    invertYaw: false,
    alignHeadingToCamera: true,
    alignAllAxes: true,
    mouseFreeLook: true,
    cameraFreeByDefault: false,
    chainLatchSteering: true,
    perAxisLatch: false,
    cameraRelativeYaw: true,
    tipThroughCenter: true,
    latchYawAxisWhileHeld: true,
    latchTurnAxis: true,
  },
};

export const AERO = {
  enabled: true,
  liftStrength: 0.003,
  minSpeed: 6,
  speedPower: 2,
  maxLiftAccel: 50,
  lateralDrag: 0.1,
  axialDrag: 0,
  bidirectional: true,
};

export const GROUND_BOOST = {
  enabled: true,
  threshold: 4,
  boostMultiplier: 1.6,
  rampWithDistance: true,
  rampPower: 1.5,
  onlyWhileThrusting: true,
  rearPointLocal: [0, -0.412, 0], // 로켓 로컬 (스케일 전)
};

export const EXPLOSION = {
  crashSpeed: 10,          // 이 속도 이상 충돌 시 폭발
  explosionLifetime: 10,
};

export const FUEL = { thrustBurnRate: 5, boostBurnRate: 15 };

export const CAMERA = {
  lookOffset: [0, 1, 0],
  smoothTime: 0.01,
  distance: 6,
  minDistance: 4,
  maxDistance: 25,
  zoomSpeed: 0.1,          // 휠 delta(±1 단위) 당 줌량은 코드에서 *휠단위 보정
  zoomSmoothTime: 0.08,
  yawSpeed: 0.1,           // °/px
  pitchSpeed: 0.1,
  minPitch: -50,
  maxPitch: 89,
  slowMoTimeScale: 0.25,
  slowMoRampIn: 0.12,
  slowMoRampOut: 0.2,
  followPitchAngle: 40,
  yawSmoothTime: 0.3,
  headingDeadzone: 0.15,
  launcherRotationOffset: [-70, 0, 0], // 발사대 모드 카메라 오프셋(도)
  initialPitch: 20,
};

export const SHAKE = {
  maxPositionShake: 0.35,
  maxRotationShake: 6,
  frequency: 30,
  decay: 3.5,
  traumaExponent: 1.6,
  sharpness: 2.5,
  rumbleStartSpeed: 20,
  rumbleFullSpeed: 300,
  maxRumble: 0.048,
  rumbleCurve: 1.5,
};

export const SPEED_FOV = {
  baseFov: 60,
  maxFov: 70,
  speedForMaxFov: 150,
  boostBonus: 0,
  responsiveness: 6,
  speedCurve: 0.7,
  rumbleAmplitude: 0.5,
  rumbleSpeed: 34,
  punchDecay: 8,
};

export const IMPACT_JUICE = {
  trauma: 1.0,
  falloffStart: 20,
  falloffEnd: 120,
  fovPunch: 0,
};

export const LAUNCHER = {
  launchForce: 30,         // 임펄스 (질량 1 → Δv 30)
  aimSensitivity: 0.12,
  minPitch: -60,
  maxPitch: 10,
  launchFovPunch: 14,
  launchTrauma: 0.6,
  // 요(yaw, 좌우) 회전 중심 수동 보정 [x, z] — 월드 단위.
  // 원본 데이터 그대로면 [0, 0]이지만 총구(=카메라 기준점)가 회전축에서 약 0.1 벗어나 있어
  // 조준 시 시점이 미세하게 흔들린다. 아래 값은 총구가 축 위에 오도록 보정한 값.
  // 게임 실행 중 콘솔에서 __game.setYawPivot(x, z)로 실시간 조정 후 여기에 반영하면 된다.
  yawPivotOffset: [0.07, -0.077],
  // 피치(상하) 회전 중심 수동 보정 [y, z] — 월드 단위. [0, 0] = 원본(포탑 발치 기준).
  // [1.82, 0] = 포신 지오메트리 중심(측정값) — 포신이 자기 중심에서 도는 자연스러운 느낌.
  // 콘솔에서 __game.setPitchPivot(y, z)로 실시간 조정 가능.
  pitchPivotOffset: [1.82, 0],
  // 포탑(회전부) 휴지 위치 보정 [x, z] — 월드 단위. [0, 0] = 원본.
  // 원본 모델은 포탑이 베이스 중심에서 약 0.15 비껴 마운트되어 있어,
  // 축을 베이스 중심에 맞춰도 포탑이 그 주위를 돈다. 이 값으로 포탑 자체를 옮겨 맞춘다.
  turretOffset: [0, 0],
};

export const ENEMY = {
  spawnInterval: 5,
  initialLaunchForce: 25,  // 임펄스
  stopHomingDistance: 4,
  turnSpeed: 90,           // °/s
  activationDelay: 1.0,
  flightSpeed: 30,
  missileRadius: 0.4,
};

export const COMBO = {
  nearMissRadius: 1.0,
  nearMissMinSpeed: 10,
  comboDuration: 2.5,
  flipPoints: 100,
  spinPoints: 100,
  rollPoints: 120,
  traumaPerTrick: 0.3,
  traumaPerMultiplier: 0.03,
  hitStopEveryNthMultiplier: 5,
  hitStopDuration: 0.1,
  hitStopTimeScale: 0.1,
  bankTrauma: 0.5,
  bailTrauma: 0.65,
};

export const CHECKPOINTS = {
  enabled: true,
  requireTarget: true,
  targetRadius: 6,         // 폭발→타겟 판정 반경
};

export const SPEED_LINES = {
  startSpeed: 32,
  fullSpeed: 85,
  boostBoost: 0.35,
  maxAlpha: 0.5,
  responsiveness: 6,
  zoomAmount: 0.12,
  lineCount: 140,
  density: 0.55,
  sharpness: 3,
  textureSize: 512,
};

export const AIR_BURN = {
  startSpeed: 100,
  fullSpeed: 300,
  curve: 1.6,
  maxEmission: 1000,
  coldColor: [1, 1, 1],
  midColor: [1, 0.9, 0.3],
  hotColor: [1, 0.25, 0.1],
};

export const WIND = {
  minSpeed: 10,
  maxSpeed: 150,
  minVolume: 0.2,
  maxVolume: 6.0,          // 원본 값 그대로 — lerp 결과를 clamp01 (속도 ~29에서 볼륨 최대 도달)
  minPitch: 0.8,
  maxPitch: 2.0,
};

export const RETRO = { width: 480, height: 240 };

export const COLORS = {
  background: [0.0, 0.12327, 0.18491],
  pillarBase: [0.0168, 0.0168, 0.0242],
  pillarLine: [1, 1, 1],
  groundBase: [0.0648, 0.0802, 0.0976],
  groundLine: [0.55, 0.58, 0.62], // 원본은 노멀맵 홈이 빛을 받아 밝게 보임 — 밝은 라인으로 근사

  orangeBase: [0.9131, 0.2542, 0.1413], // Orange_Prototype (구조물)
  orangeLine: [0, 0, 0],
  checkpointRing: [1.0, 1.0, 1.0], // 원본: 흰색 파티클 링
  trick: [1, 0.85, 0.25],
  bank: [0.35, 1, 0.55],
  bail: [1, 0.35, 0.35],
  indicatorOnScreen: [0.4, 1, 0.6],
  indicatorOffScreen: [1, 0.85, 0.25],
};

// 오디오 클립 파일명 (public/assets/audio/*.wav) — level0 AudioSource 배선에서 추출
export const AUDIO = {
  booster: { file: "612026__univ_lyon3__tronel_theo_2021_2022_rocket-launch.wav", volume: 0.108, basePitch: 1.84 },
  wind: { file: "booster_effectmp3.wav", volume: 1.0 },
  charge: { file: "puska5.wav", volume: 1.0 },
  boost: { file: "universfield-epic-cinematic-explosion-454857.wav", volume: 0.9 },
  crash: { file: "369530__johandeecke__long-decay-explosion-2.wav", volume: 1.0, pitch: 0.55 },
  explosion: { file: "explosion.wav", volume: 1.0 },
  launch: { file: "explosionLauncher.wav", volume: 1.0 },
  launchPing: { file: "16490__denali__heatsink_ping_01.wav", volume: 0.777, pitch: 0.92 },
  checkpoint: { file: "pickupCoin (2).wav", volume: 1.0 },
  enemySpawn: { file: "explosionLauncher.wav", volume: 0.8 },
};

export const TUTORIAL_TEXT = `WASD - Rotation (relative to the camera)
Space - Thrust
Shift - Power boost
RMB - Slow Mo
LMB - Rotate camera without rotating the rocket
TAB - Settings

What can you do in settings:
-Adjust thrust power
-Adjust rotation speed
-Make rotation not relative to camera
-Make camera rotate only on horizontal axis
-Make rotation not locked to the camera position as it was when it was pressed
-Enable relative turning when rocket is facing camera
-Enable checkpoints (try to beat my time: 17.43... you need to destroy the car at the end)
-Enable aerodynamics (rocket steers a little if tilted relative to velocity)
-Other stuff

Note: camera follow mode and combo text don't work yet...`;
