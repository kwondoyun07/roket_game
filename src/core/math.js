// Unity Mathf 대응 헬퍼 — 원본 스크립트가 쓰는 함수들의 동작을 그대로 재현한다.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * clamp01(t);
}

export function inverseLerp(a, b, v) {
  return a !== b ? clamp01((v - a) / (b - a)) : 0;
}

export function moveTowards(cur, target, maxDelta) {
  if (Math.abs(target - cur) <= maxDelta) return target;
  return cur + Math.sign(target - cur) * maxDelta;
}

export function repeat(t, length) {
  return clamp(t - Math.floor(t / length) * length, 0, length);
}

export function deltaAngle(cur, target) {
  let d = repeat(target - cur, 360);
  if (d > 180) d -= 360;
  return d;
}

// Unity Mathf.SmoothDamp (Game Programming Gems 4, ch 1.10)
export function smoothDamp(cur, target, velRef, smoothTime, dt, maxSpeed = Infinity) {
  smoothTime = Math.max(0.0001, smoothTime);
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let change = cur - target;
  const origTo = target;
  const maxChange = maxSpeed * smoothTime;
  change = clamp(change, -maxChange, maxChange);
  target = cur - change;
  const temp = (velRef.v + omega * change) * dt;
  velRef.v = (velRef.v - omega * temp) * exp;
  let output = target + (change + temp) * exp;
  if (origTo - cur > 0 === output > origTo) {
    output = origTo;
    velRef.v = (output - origTo) / dt;
  }
  return output;
}

export function smoothDampAngle(cur, target, velRef, smoothTime, dt) {
  return smoothDamp(cur, cur + deltaAngle(cur, target), velRef, smoothTime, dt);
}

export function smoothStep(a, b, t) {
  t = clamp01(inverseLerp(a, b, t));
  return t * t * (3 - 2 * t);
}

export function easeOutBack(x) {
  return 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
}

// 지수 스무딩 계수: 1 - e^(-k·dt)  (원본에서 자주 쓰는 프레임레이트 독립 lerp)
export function expDamp(k, dt) {
  return 1 - Math.exp(-k * dt);
}

// 결정적 1D Perlin 노이즈 (CameraShake용, Mathf.PerlinNoise(x, y) 대응 — y 고정 슬라이스)
const PERM = new Uint8Array(512);
{
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 1337;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

function grad1(h, x) {
  return (h & 1) === 0 ? x : -x;
}

/** 0..1 범위 1D Perlin (Unity PerlinNoise처럼 ~0.5 중심) */
export function perlin1(x) {
  const xi = Math.floor(x) & 255;
  const xf = x - Math.floor(x);
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const a = grad1(PERM[xi], xf);
  const b = grad1(PERM[xi + 1], xf - 1);
  return (a + u * (b - a)) * 0.5 + 0.5;
}
