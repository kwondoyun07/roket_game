// 런타임 설정 상태 (원본 MovementSettingsUI가 만지는 값들).
// tuning.js의 기본값에서 시작해 localStorage(prefs)로 덮어쓴다. 원본 PlayerPrefs 키 동일.

import { ROCKET, AERO, CHECKPOINTS } from "./tuning.js";
import { prefs } from "../core/prefs.js";

export const settings = {
  // 카메라
  followHeading: false,
  // 조향
  ...structuredClone(ROCKET.steering),
  // 물리
  aeroEnabled: AERO.enabled,
  thrustForce: ROCKET.thrustForce,
  turnSpeed: ROCKET.turnSpeed,
  // 게임
  comboTextVisible: true,
  checkpointsEnabled: CHECKPOINTS.enabled,
  // 연출
  retroFilter: false, // 480×240 레트로 픽셀 필터 (기본 OFF)
  // 원본 씬에서 EnemyMissileLauncher가 비활성이라 레퍼런스에는 적 미사일이 없음.
  // 만들어둔 기능이므로 옵션으로만 제공 (기본 OFF = 원본과 동일).
  enemyMissiles: false,
  // 카메라 줌 (원본 settings.zoom)
  zoom: 6,
};

const BOOL_KEYS = [
  ["followHeading", "settings.followHeading"],
  ["alignHeadingToCamera", "settings.alignHeading"],
  ["alignAllAxes", "settings.alignAll"],
  ["mouseFreeLook", "settings.mouseFreeLook"],
  ["cameraFreeByDefault", "settings.camFreeDefault"],
  ["latchTurnAxis", "settings.latchTurnAxis"],
  ["chainLatchSteering", "settings.chainLatch"],
  ["perAxisLatch", "settings.perAxisLatch"],
  ["cameraRelativeYaw", "settings.cameraRelativeYaw"],
  ["aeroEnabled", "settings.aero"],
  ["invertPitch", "settings.invertPitch"],
  ["invertYaw", "settings.invertYaw"],
  ["comboTextVisible", "settings.comboText"],
  ["checkpointsEnabled", "settings.checkpointsEnabled"],
  ["retroFilter", "settings.retroFilter"],
  ["enemyMissiles", "settings.enemyMissiles"],
];

export function loadSettings() {
  for (const [prop, key] of BOOL_KEYS) settings[prop] = prefs.getBool(key, settings[prop]);
  settings.thrustForce = prefs.getFloat("settings.thrust", settings.thrustForce);
  settings.turnSpeed = prefs.getFloat("settings.turnSpeed", settings.turnSpeed);
  settings.zoom = prefs.getFloat("settings.zoom", settings.zoom);
}

export function saveSettings() {
  for (const [prop, key] of BOOL_KEYS) prefs.setBool(key, settings[prop]);
  prefs.setFloat("settings.thrust", settings.thrustForce);
  prefs.setFloat("settings.turnSpeed", settings.turnSpeed);
  prefs.setFloat("settings.zoom", settings.zoom);
}
