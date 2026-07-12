// 경량 파티클 시스템 — THREE.Points 기반, 이미터별 독립 버퍼.
// 연속 방출(rate)과 버스트를 지원, 수명에 따른 색·크기·알파 보간.

import * as THREE from "three";

// spawnOne 핫패스용 스크래치 벡터 (프레임당 수천 회 호출 — 할당 금지)
const _dir = new THREE.Vector3();
const _o1 = new THREE.Vector3();
const _t1 = new THREE.Vector3();
const _t2 = new THREE.Vector3();

// 포인트 크기 기준 렌더 높이(px). 레트로 필터 ON=240, OFF=캔버스 높이.
// 모든 이미터 머티리얼이 이 유니폼 객체를 공유한다.
export const particleViewHeight = { value: 240 };

let _softTex = null;
export function softCircleTexture() {
  if (_softTex) return _softTex;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.8)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  _softTex = new THREE.CanvasTexture(canvas);
  return _softTex;
}

export class Emitter {
  /**
   * @param {object} opts {
   *   max, rate, lifetime:[min,max], size:[start,end], sizeJitter,
   *   colorStart, colorEnd (THREE.Color), alphaStart, alphaEnd,
   *   speed:[min,max], spread(rad, 원뿔 반각), gravity, drag, blending, worldSpace
   * }
   */
  constructor(scene, opts) {
    this.opts = { max: 256, rate: 0, lifetime: [0.5, 1], size: [0.5, 0.1], sizeJitter: 0.3,
      alphaStart: 1, alphaEnd: 0, speed: [2, 4], spread: 0.3, gravity: 0, drag: 0,
      blending: THREE.AdditiveBlending, ...opts };
    const max = this.opts.max;
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 4);
    this.sizes = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.alive = 0;
    this.emitAccum = 0;
    this.enabled = false;
    this.rateScale = 1;

    // 이미터 위치/방향 (worldSpace 방출)
    this.origin = new THREE.Vector3();
    this.direction = new THREE.Vector3(0, 1, 0);
    this.inheritVel = new THREE.Vector3();

    this.colorStart = new THREE.Color(opts.colorStart ?? 0xffffff);
    this.colorEnd = new THREE.Color(opts.colorEnd ?? 0xffffff);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("size", new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);

    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softCircleTexture() }, viewHeight: particleViewHeight },
      vertexShader: `
        attribute float size;
        attribute vec4 color;
        uniform float viewHeight;
        varying vec4 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (viewHeight / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec4 vColor;
        void main() {
          vec4 tex = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(vColor.rgb, vColor.a * tex.a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: this.opts.blending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  setColors(start, end) {
    this.colorStart.copy(start);
    this.colorEnd.copy(end);
  }

  spawnOne() {
    if (this.alive >= this.opts.max) return;
    const i = this.alive++;
    const o = this.opts;
    // 원뿔 방향 랜덤 (스크래치 벡터 재사용 — 단일 스레드 동기 호출이라 안전)
    const spread = o.spread;
    const dir = _dir.copy(this.direction);
    if (spread > 0) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.tan(spread) * Math.sqrt(Math.random());
      _o1.set(1, 0, 0);
      if (Math.abs(dir.x) > 0.9) _o1.set(0, 1, 0);
      _t1.crossVectors(dir, _o1).normalize();
      _t2.crossVectors(dir, _t1);
      dir.addScaledVector(_t1, Math.cos(a) * r).addScaledVector(_t2, Math.sin(a) * r).normalize();
    }
    const speed = o.speed[0] + Math.random() * (o.speed[1] - o.speed[0]);
    this.positions[i * 3] = this.origin.x;
    this.positions[i * 3 + 1] = this.origin.y;
    this.positions[i * 3 + 2] = this.origin.z;
    this.vel[i * 3] = dir.x * speed + this.inheritVel.x;
    this.vel[i * 3 + 1] = dir.y * speed + this.inheritVel.y;
    this.vel[i * 3 + 2] = dir.z * speed + this.inheritVel.z;
    const lt = o.lifetime[0] + Math.random() * (o.lifetime[1] - o.lifetime[0]);
    this.life[i] = lt;
    this.maxLife[i] = lt;
    this.baseSize[i] = 1 + (Math.random() * 2 - 1) * o.sizeJitter;
  }

  burst(n) {
    for (let i = 0; i < n; i++) this.spawnOne();
  }

  update(dt) {
    const o = this.opts;
    if (this.enabled && o.rate > 0) {
      this.emitAccum += o.rate * this.rateScale * dt;
      while (this.emitAccum >= 1) {
        this.emitAccum -= 1;
        this.spawnOne();
      }
    }
    // 갱신 + 압축
    let n = this.alive;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        n--;
        if (i !== n) this.copyParticle(n, i);
        i--;
        continue;
      }
      const drag = 1 - o.drag * dt;
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + o.gravity * dt;
      this.vel[i * 3 + 2] *= drag;
      this.positions[i * 3] += this.vel[i * 3] * dt;
      this.positions[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      const r = this.colorStart.r + (this.colorEnd.r - this.colorStart.r) * t;
      const g = this.colorStart.g + (this.colorEnd.g - this.colorStart.g) * t;
      const b = this.colorStart.b + (this.colorEnd.b - this.colorStart.b) * t;
      const a = o.alphaStart + (o.alphaEnd - o.alphaStart) * t;
      this.colors[i * 4] = r;
      this.colors[i * 4 + 1] = g;
      this.colors[i * 4 + 2] = b;
      this.colors[i * 4 + 3] = a;
      this.sizes[i] = (o.size[0] + (o.size[1] - o.size[0]) * t) * this.baseSize[i];
    }
    this.alive = n;
    const geo = this.points.geometry;
    geo.setDrawRange(0, this.alive);
    // alive 분량만 업로드, 0이면 업로드 자체를 생략 (drawRange 0이라 stale 데이터는 안 보임)
    if (this.alive > 0) {
      const pos = geo.attributes.position;
      const col = geo.attributes.color;
      const size = geo.attributes.size;
      pos.addUpdateRange(0, this.alive * 3);
      col.addUpdateRange(0, this.alive * 4);
      size.addUpdateRange(0, this.alive);
      pos.needsUpdate = true;
      col.needsUpdate = true;
      size.needsUpdate = true;
    }
  }

  copyParticle(from, to) {
    this.positions.copyWithin(to * 3, from * 3, from * 3 + 3);
    this.vel.copyWithin(to * 3, from * 3, from * 3 + 3);
    this.colors.copyWithin(to * 4, from * 4, from * 4 + 4);
    this.life[to] = this.life[from];
    this.maxLife[to] = this.maxLife[from];
    this.baseSize[to] = this.baseSize[from];
    this.sizes[to] = this.sizes[from];
  }

  clear() {
    this.alive = 0;
    this.points.geometry.setDrawRange(0, 0);
  }
}
