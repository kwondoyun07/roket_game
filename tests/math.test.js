import { describe, expect, it } from "vitest";
import { deltaAngle, moveTowards, perlin1, smoothDamp } from "../src/core/math.js";

describe("deltaAngle", () => {
  it("최단 각도 차이", () => {
    expect(deltaAngle(350, 10)).toBeCloseTo(20);
    expect(deltaAngle(10, 350)).toBeCloseTo(-20);
    expect(deltaAngle(0, 180)).toBeCloseTo(180);
  });
});

describe("smoothDamp", () => {
  it("목표로 수렴하고 오버슈트하지 않는다", () => {
    let cur = 0;
    const vel = { v: 0 };
    for (let i = 0; i < 200; i++) cur = smoothDamp(cur, 10, vel, 0.2, 1 / 60);
    expect(cur).toBeCloseTo(10, 1);
  });
});

describe("moveTowards", () => {
  it("maxDelta 제한", () => {
    expect(moveTowards(0, 10, 3)).toBe(3);
    expect(moveTowards(0, 2, 3)).toBe(2);
    expect(moveTowards(10, 0, 3)).toBe(7);
  });
});

describe("perlin1", () => {
  it("0..1 범위, 연속적", () => {
    for (let x = 0; x < 20; x += 0.13) {
      const v = perlin1(x);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(perlin1(x + 0.001) - v)).toBeLessThan(0.05);
    }
  });
});
