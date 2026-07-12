// FuelUsage.cs 이식 — 소모량 카운터 (표시용).

import { FUEL } from "../data/tuning.js";

export class FuelUsage {
  constructor(rocket) {
    this.rocket = rocket;
    this.used = 0;
  }

  reset() {
    this.used = 0;
  }

  update(dt) {
    if (this.rocket.isThrusting) this.used += FUEL.thrustBurnRate * dt;
    if (this.rocket.isBoosting) this.used += FUEL.boostBurnRate * dt;
  }
}
