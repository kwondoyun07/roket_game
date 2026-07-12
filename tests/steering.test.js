import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { computeYawAxis, flatten } from "../src/rocket/steering.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

describe("computeYawAxis (원본 RocketController.ComputeYawAxis)", () => {
  it("수평 기수 → world-up 축", () => {
    const axis = computeYawAxis(V(0, 0, 1), V(0, 0, 1), 1, false);
    expect(axis.x).toBeCloseTo(0);
    expect(axis.y).toBeCloseTo(1);
    expect(axis.z).toBeCloseTo(0);
  });

  it("수직 기수 → -forward 방향 축 (콘 제거)", () => {
    const axis = computeYawAxis(V(0, 1, 0), V(0, 0, 1), 1, false);
    expect(axis.y).toBeCloseTo(0);
    expect(axis.z).toBeCloseTo(-1);
  });

  it("tipThroughCenter는 기수에 직교화", () => {
    const nose = V(0, 0.7071, 0.7071).normalize();
    const axis = computeYawAxis(nose, V(0, 0, 1), 1, true);
    expect(axis.dot(nose)).toBeCloseTo(0, 6);
  });

  it("yawSign 반전 시 수평 축도 반전", () => {
    const axis = computeYawAxis(V(0, 0, 1), V(0, 0, 1), -1, false);
    expect(axis.y).toBeCloseTo(-1);
  });
});

describe("flatten", () => {
  it("y 제거 + 정규화", () => {
    const f = flatten(V(3, 5, 4));
    expect(f.y).toBe(0);
    expect(f.length()).toBeCloseTo(1);
  });
  it("수직 벡터는 영벡터", () => {
    expect(flatten(V(0, 1, 0)).lengthSq()).toBe(0);
  });
});
