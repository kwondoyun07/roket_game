import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { passedThroughDisc } from "../src/game/checkpoints.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

describe("passedThroughDisc (원본 CheckpointManager.PassedThroughDisc)", () => {
  const center = V(0, 0, 0);
  const normal = V(0, 0, 1);
  const radius = 3;

  it("정면 통과 → true", () => {
    expect(passedThroughDisc(center, normal, radius, V(0, 0, -1), V(0, 0, 1))).toBe(true);
  });

  it("역방향 통과도 true", () => {
    expect(passedThroughDisc(center, normal, radius, V(1, 1, 2), V(1, 1, -2))).toBe(true);
  });

  it("반경 밖 통과 → false", () => {
    expect(passedThroughDisc(center, normal, radius, V(4, 0, -1), V(4, 0, 1))).toBe(false);
  });

  it("평면을 건너지 않으면 false", () => {
    expect(passedThroughDisc(center, normal, radius, V(0, 0, 1), V(0, 0, 5))).toBe(false);
  });

  it("가장자리 경사 통과 — 교차점 기준 판정", () => {
    // a→b 선분이 평면을 x=2.9에서 통과
    expect(passedThroughDisc(center, normal, radius, V(2.9, 0, -1), V(2.9, 0, 1))).toBe(true);
    expect(passedThroughDisc(center, normal, radius, V(3.1, 0, -1), V(3.1, 0, 1))).toBe(false);
  });
});
