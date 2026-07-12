import { FIXED_DT } from "../data/tuning.js";
import { moveTowards } from "./math.js";

// Unity Time 대응: timeScale(슬로모·히트스톱·일시정지)과 고정 스텝 누적기.
// 우선순위: pause(설정 패널) > hitstop > slow-mo 램프.
class TimeSystem {
  constructor() {
    this.timeScale = 1;
    this.slowMoTarget = 1; // 슬로모가 향하는 값 (1 또는 slowMoTimeScale)
    this.slowMoCurrent = 1;
    this.slowMoRampIn = 0.12;
    this.slowMoRampOut = 0.2;
    this.hitStopRemaining = 0; // 실시간 초
    this.hitStopScale = 1;
    this.paused = false;
    this.accumulator = 0;
    this.elapsed = 0; // scaled 게임 시간
    this.unscaledElapsed = 0;
  }

  setSlowMo(active, scale) {
    this.slowMoTarget = active ? scale : 1;
  }

  hitStop(duration, scale) {
    this.hitStopRemaining = duration;
    this.hitStopScale = scale;
  }

  /** 렌더 프레임마다 호출. fixedStep 콜백을 필요한 횟수만큼 실행한다. */
  advance(unscaledDt, fixedStep) {
    this.unscaledElapsed += unscaledDt;

    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining -= unscaledDt;
    }

    // 슬로모 램프 (unscaled)
    const ramp = this.slowMoTarget < 1 ? this.slowMoRampIn : this.slowMoRampOut;
    this.slowMoCurrent = moveTowards(
      this.slowMoCurrent,
      this.slowMoTarget,
      (1 / Math.max(ramp, 0.0001)) * unscaledDt,
    );

    this.timeScale = this.paused
      ? 0
      : this.hitStopRemaining > 0
        ? this.hitStopScale
        : this.slowMoCurrent;

    const dt = unscaledDt * this.timeScale;
    this.elapsed += dt;
    this.accumulator += dt;
    // 스파이크 시 폭주 방지 (Unity maximumAllowedTimestep 대응)
    if (this.accumulator > 0.3333) this.accumulator = 0.3333;
    let steps = 0;
    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      fixedStep(FIXED_DT);
      steps++;
    }
    return { dt, unscaledDt, steps };
  }
}

export const time = new TimeSystem();
