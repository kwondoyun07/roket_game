// Target.cs 이식 — 폭발이 hitRadius 안에서 일어나면 차량 파괴.

import { events } from "../core/events.js";

export class Targets {
  /**
   * @param {Array} rx7s level.js가 만든 {object,pos,hitRadius,colliderId,primary,destroyed}
   * @param {object} world CollisionWorld
   * @param {object} timer GameTimer
   */
  constructor(rx7s, world, timer) {
    this.cars = rx7s;
    this.world = world;
    this.timer = timer;
    events.on("exploded", (pos) => this.onExplosion(pos));
  }

  reset() {
    for (const car of this.cars) {
      if (car.destroyed) {
        car.destroyed = false;
        car.object.visible = true;
        car.colliderId = this.world.addBox(car.savedBox, "car");
      }
    }
  }

  onExplosion(pos) {
    for (const car of this.cars) {
      if (car.destroyed) continue;
      if (pos.distanceTo(car.pos) > car.hitRadius) continue;
      car.destroyed = true;
      car.object.visible = false;
      // 콜라이더 제거 (재시작 복원용 박스 백업)
      const entry = this.world.boxes.find((b) => b.id === car.colliderId);
      if (entry) car.savedBox = entry.box.clone();
      this.world.remove(car.colliderId);
      this.timer.stopTimer(); // stopTimerOnHit (allowStop 조건부)
      events.emit("targetDestroyed", { primary: car.primary, pos: car.pos.clone() });
    }
  }
}
