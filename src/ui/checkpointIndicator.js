// CheckpointIndicatorUI.cs 이식 — 남은 체크포인트를 화면 안 원 / 화면 밖 가장자리 화살표로 표시.

import * as THREE from "three";
import { settings } from "../data/settings.js";

const ON_COLOR = "rgba(102,255,153,0.9)";
const OFF_COLOR = "rgba(255,217,64,0.95)";
const NEAREST_COLOR = "rgba(255,255,255,1)";
const EDGE_MARGIN = 60;
const _p = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _toCp = new THREE.Vector3();

export class CheckpointIndicator {
  constructor(uiRoot, manager, camera, rocket) {
    this.manager = manager;
    this.camera = camera;
    this.rocket = rocket;
    this.container = document.createElement("div");
    this.container.style.cssText = "position:absolute;inset:0;overflow:hidden;";
    uiRoot.appendChild(this.container);
    this.pool = new Map(); // checkpoint index -> {root, circle, arrow}
  }

  getIndicator(cp) {
    let ind = this.pool.get(cp.index);
    if (!ind) {
      const root = document.createElement("div");
      root.style.cssText = "position:absolute;width:0;height:0;";
      const circle = document.createElement("div");
      circle.style.cssText =
        "position:absolute;width:36px;height:36px;margin:-18px 0 0 -18px;border:4px solid;border-radius:50%;";
      const arrow = document.createElement("div");
      arrow.style.cssText =
        "position:absolute;width:0;height:0;border:11px solid transparent;margin:-11px 0 0 -6px;display:none;";
      root.append(circle, arrow);
      this.container.appendChild(root);
      ind = { root, circle, arrow };
      this.pool.set(cp.index, ind);
    }
    return ind;
  }

  update() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const remaining = settings.checkpointsEnabled ? this.manager.remaining : [];
    // 제거된 것 정리
    for (const [idx, ind] of [...this.pool]) {
      if (!remaining.some((c) => c.index === idx)) {
        ind.root.remove();
        this.pool.delete(idx);
      }
    }
    if (remaining.length === 0) return;

    // 최근접 하이라이트
    let nearest = null;
    let bestD = Infinity;
    for (const c of remaining) {
      const d = c.pos.distanceToSquared(this.rocket.object.position);
      if (d < bestD) {
        bestD = d;
        nearest = c;
      }
    }

    this.camera.getWorldDirection(_camFwd);
    for (const cp of remaining) {
      const ind = this.getIndicator(cp);
      _p.copy(cp.pos).project(this.camera);
      // 원본과 동일: 카메라 전방 반평면 판정 (NDC z는 far plane 밖에서 오판)
      const infront = _toCp.copy(cp.pos).sub(this.camera.position).dot(_camFwd) > 0;
      let sx = (_p.x * 0.5 + 0.5) * w;
      let sy = (-_p.y * 0.5 + 0.5) * h;
      if (!infront) {
        sx = w - sx;
        sy = h - sy;
      }
      const onScreen =
        infront && sx >= EDGE_MARGIN && sx <= w - EDGE_MARGIN && sy >= EDGE_MARGIN && sy <= h - EDGE_MARGIN;
      const color = cp === nearest ? NEAREST_COLOR : onScreen ? ON_COLOR : OFF_COLOR;
      const scale = cp === nearest ? 1.35 : 1;

      if (onScreen) {
        ind.root.style.left = `${sx}px`;
        ind.root.style.top = `${sy}px`;
        ind.arrow.style.display = "none";
      } else {
        // 화면 중심 기준 방향으로 가장자리에 클램프
        _dir.set(sx - w / 2, sy - h / 2, 0);
        if (_dir.lengthSq() < 1e-4) _dir.set(0, 1, 0);
        _dir.normalize();
        const hx = w / 2 - EDGE_MARGIN;
        const hy = h / 2 - EDGE_MARGIN;
        const tx = Math.abs(_dir.x) > 1e-5 ? hx / Math.abs(_dir.x) : Infinity;
        const ty = Math.abs(_dir.y) > 1e-5 ? hy / Math.abs(_dir.y) : Infinity;
        const t = Math.min(tx, ty);
        ind.root.style.left = `${w / 2 + _dir.x * t}px`;
        ind.root.style.top = `${h / 2 + _dir.y * t}px`;
        ind.arrow.style.display = "block";
        const ang = (Math.atan2(_dir.y, _dir.x) * 180) / Math.PI;
        ind.arrow.style.transform = `translate(${_dir.x * 34}px, ${_dir.y * 34}px) rotate(${ang}deg)`;
        ind.arrow.style.borderLeftColor = color;
        ind.arrow.style.borderRightColor = "transparent";
        ind.arrow.style.borderTopColor = "transparent";
        ind.arrow.style.borderBottomColor = "transparent";
        ind.arrow.style.borderLeftWidth = "16px";
      }
      ind.circle.style.borderColor = color;
      ind.root.style.transform = `scale(${scale})`;
    }
  }
}
