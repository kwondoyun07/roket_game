// GroundProximityBoost.cs 이식 — 꼬리 아래 지면이 가까우면 추력 배가.

import * as THREE from "three";
import { GROUND_BOOST } from "../data/tuning.js";
import { settings } from "../data/settings.js";

const _origin = new THREE.Vector3();
const _down = new THREE.Vector3();

export const groundBoost = { isBoosting: false, factor: 0 };

export function applyGroundBoost(rocket, world) {
  groundBoost.isBoosting = false;
  groundBoost.factor = 0;
  if (!GROUND_BOOST.enabled || rocket.kinematic || !rocket.alive) return;
  if (GROUND_BOOST.onlyWhileThrusting && !rocket.isThrusting) return;

  _origin.fromArray(GROUND_BOOST.rearPointLocal);
  rocket.object.localToWorld(_origin);
  _down.copy(rocket.noseDir).negate();

  const hit = world.raycast(_origin, _down, GROUND_BOOST.threshold);
  if (!hit) return;
  const f = GROUND_BOOST.rampWithDistance
    ? Math.pow(1 - Math.min(1, hit.distance / GROUND_BOOST.threshold), GROUND_BOOST.rampPower)
    : 1;
  groundBoost.factor = f;
  if (f <= 0.001) return;
  const extra = settings.thrustForce * (GROUND_BOOST.boostMultiplier - 1) * f;
  rocket.accel.addScaledVector(rocket.noseDir, extra);
  groundBoost.isBoosting = true;
}
