// WebAudio 매니저 — 원본 AudioSource 배선 재현.
// booster: 추진 시 페이드인/아웃 + 속도 기반 피치 (RocketController)
// wind: 속도 기반 볼륨/피치 (DynamicWindAudio)
// 원샷: 발사/차지/부스트/폭발/체크포인트

import { AUDIO, ROCKET, WIND } from "../data/tuning.js";
import { events } from "../core/events.js";
import { clamp01, inverseLerp, lerp, moveTowards } from "../core/math.js";

export class AudioManager {
  constructor(rocket, camera) {
    this.rocket = rocket;
    this.camera = camera;
    this.ctx = null;
    this.buffers = new Map();
    this.boosterNode = null;
    this.boosterGain = null;
    this.boosterVol = 0;
    this.windNode = null;
    this.windGain = null;
    this.ready = false;

    events.on("launched", () => {
      this.playOneShot("launch");
      this.playOneShot("launchPing");
    });
    events.on("boostChargeStart", () => this.playOneShot("charge"));
    events.on("boostIgnite", () => this.playOneShot("boost"));
    events.on("checkpointPassed", () => this.playOneShot("checkpoint"));
    events.on("missileSpawned", (s) => this.playSpatial("enemySpawn", s.pos));
    events.on("exploded", (pos) => this.playSpatial("explosion", pos));
    events.on("rocketDestroyed", () => this.playOneShot("crash"));
  }

  /** 사용자 입력(클릭) 시 호출 — AudioContext 생성/재개 + 버퍼 로드 */
  async init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const names = Object.keys(AUDIO);
    await Promise.all(
      names.map(async (name) => {
        try {
          const res = await fetch(`assets/audio/${AUDIO[name].file}`);
          const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(name, buf);
        } catch (e) {
          console.warn("오디오 로드 실패:", name, e);
        }
      }),
    );
    // 루프 소스
    this.boosterGain = this.ctx.createGain();
    this.boosterGain.gain.value = 0;
    this.boosterGain.connect(this.ctx.destination);
    const bb = this.buffers.get("booster");
    if (bb) {
      this.boosterNode = this.ctx.createBufferSource();
      this.boosterNode.buffer = bb;
      this.boosterNode.loop = true;
      this.boosterNode.playbackRate.value = AUDIO.booster.basePitch;
      this.boosterNode.connect(this.boosterGain);
      this.boosterNode.start();
    }
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windGain.connect(this.ctx.destination);
    const wb = this.buffers.get("wind");
    if (wb) {
      this.windNode = this.ctx.createBufferSource();
      this.windNode.buffer = wb;
      this.windNode.loop = true;
      this.windNode.connect(this.windGain);
      this.windNode.start();
    }
    this.ready = true;
  }

  playOneShot(name, volume = 1) {
    if (!this.ready) return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = (AUDIO[name].volume ?? 1) * volume;
    if (AUDIO[name].pitch) src.playbackRate.value = AUDIO[name].pitch;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }

  /** 카메라 거리 감쇠 원샷 (원본 3D AudioSource 근사) */
  playSpatial(name, pos) {
    const d = this.camera.position.distanceTo(pos);
    const vol = clamp01(1 - d / 180);
    if (vol > 0.02) this.playOneShot(name, vol);
  }

  update(unscaledDt) {
    if (!this.ready) return;
    const r = this.rocket;
    // 원본은 사망(폭발) 시 로켓 GameObject를 SetActive(false) → 부스터·바람 오디오가 즉시 멈춘다(r.alive 게이트).

    // booster (RocketController): 볼륨 페이드 + 피치 = lerp(1.6, 3.0, speed/150) 직접 설정
    const thrusting = r.isThrusting && r.alive;
    const targetVol = thrusting ? AUDIO.booster.volume : 0;
    const fade = thrusting ? ROCKET.boosterFadeIn : ROCKET.boosterFadeOut;
    this.boosterVol = moveTowards(this.boosterVol, targetVol, (AUDIO.booster.volume / Math.max(fade, 0.001)) * unscaledDt);
    if (this.boosterGain) this.boosterGain.gain.value = r.alive ? this.boosterVol : 0;
    if (this.boosterNode) {
      const t = clamp01(r.speed / Math.max(0.01, ROCKET.pitchAtSpeed));
      this.boosterNode.playbackRate.value = lerp(ROCKET.boosterMinPitch, ROCKET.boosterMaxPitch, t);
    }

    // wind (DynamicWindAudio): 볼륨 = clamp01(lerp(0.2, 6.0, t)) → 속도 ~29에서 최대, 피치 lerp(0.8, 2.0, t)
    if (this.windGain && this.windNode) {
      const t = clamp01(inverseLerp(WIND.minSpeed, WIND.maxSpeed, r.speed));
      this.windGain.gain.value = r.alive ? clamp01(lerp(WIND.minVolume, WIND.maxVolume, t)) : 0;
      this.windNode.playbackRate.value = lerp(WIND.minPitch, WIND.maxPitch, t);
    }
  }
}
