import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { localAngularDelta } from "../src/game/comboTracker.js";

describe("localAngularDelta (원본 ComboTracker.TrackRotation)", () => {
  it("로컬 X축 회전 누적 → FLIP 카운트 가능", () => {
    const axis = new THREE.Vector3(1, 0, 0);
    let prev = new THREE.Quaternion();
    let accum = 0;
    // 90°씩 8번 = 720° → 두 바퀴
    for (let i = 1; i <= 8; i++) {
      const cur = new THREE.Quaternion().setFromAxisAngle(axis, (i * Math.PI) / 2);
      accum += localAngularDelta(prev, cur).x;
      prev = cur;
    }
    expect(Math.abs(accum)).toBeCloseTo(720, 0);
  });

  it("반대 방향 회전은 음수 누적", () => {
    const axis = new THREE.Vector3(0, 1, 0);
    let prev = new THREE.Quaternion();
    let accum = 0;
    for (let i = 1; i <= 4; i++) {
      const cur = new THREE.Quaternion().setFromAxisAngle(axis, (-i * Math.PI) / 2);
      accum += localAngularDelta(prev, cur).y;
      prev = cur;
    }
    expect(accum).toBeCloseTo(-360, 0);
  });

  it("회전 없음 → 영벡터", () => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.7);
    const d = localAngularDelta(q, q.clone());
    expect(d.length()).toBeLessThan(1e-6);
  });
});
