// 정적 충돌 세계: AABB(기둥·바닥·차량) + BVH 메시(구조물).
// 질의: 구 겹침(가장 깊은 접촉), 레이캐스트, 반경 내 최근접점(콤보 근접비행용).

import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _ray = new THREE.Ray();
const _inv = new THREE.Matrix4();
const _localRay = new THREE.Ray();
const _tri = new THREE.Triangle();

export class CollisionWorld {
  constructor() {
    this.boxes = []; // {box: THREE.Box3, id, tag}
    this.meshes = []; // {bvh, matrixWorld, inverse, id, tag}
    this._nextId = 1;
  }

  addBox(box3, tag = "obstacle") {
    const id = this._nextId++;
    this.boxes.push({ box: box3.clone(), id, tag });
    return id;
  }

  addMesh(geometry, matrixWorld, tag = "obstacle") {
    const id = this._nextId++;
    const geom = geometry.clone().applyMatrix4(matrixWorld);
    geom.computeBoundingBox();
    const bvh = new MeshBVH(geom);
    this.meshes.push({ bvh, geom, id, tag, bounds: geom.boundingBox });
    return id;
  }

  remove(id) {
    this.boxes = this.boxes.filter((b) => b.id !== id);
    this.meshes = this.meshes.filter((m) => m.id !== id);
  }

  /** 구와 겹치는 가장 깊은 접촉 반환: {point, normal, depth, tag, id} | null */
  sphereContact(center, radius) {
    let best = null;
    _sphere.center.copy(center);
    _sphere.radius = radius;
    for (const b of this.boxes) {
      if (!b.box.intersectsSphere(_sphere)) continue;
      b.box.clampPoint(center, _v); // 박스 위 최근접점
      const distSq = _v.distanceToSquared(center);
      if (distSq > radius * radius) continue;
      let normal, depth, point;
      if (distSq < 1e-12) {
        // 중심이 박스 내부 — 가장 가까운 면으로 밀어냄
        const d = [
          center.x - b.box.min.x, b.box.max.x - center.x,
          center.y - b.box.min.y, b.box.max.y - center.y,
          center.z - b.box.min.z, b.box.max.z - center.z,
        ];
        let mi = 0;
        for (let i = 1; i < 6; i++) if (d[i] < d[mi]) mi = i;
        normal = [
          new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 1),
        ][mi];
        depth = d[mi] + radius;
        point = center.clone();
      } else {
        const dist = Math.sqrt(distSq);
        normal = center.clone().sub(_v).divideScalar(dist);
        depth = radius - dist;
        point = _v.clone();
      }
      if (!best || depth > best.depth) best = { point, normal, depth, tag: b.tag, id: b.id };
    }
    for (const m of this.meshes) {
      if (!m.bounds.intersectsSphere(_sphere)) continue;
      let hit = null;
      m.bvh.shapecast({
        intersectsBounds: (box) => box.intersectsSphere(_sphere),
        intersectsTriangle: (tri) => {
          tri.closestPointToPoint(center, _v);
          const distSq = _v.distanceToSquared(center);
          if (distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            const depth = radius - dist;
            if (!hit || depth > hit.depth) {
              const normal = dist > 1e-9
                ? center.clone().sub(_v).divideScalar(dist)
                : tri.getNormal(_v2).clone();
              hit = { point: _v.clone(), normal, depth, tag: m.tag, id: m.id };
            }
          }
          return false;
        },
      });
      if (hit && (!best || hit.depth > best.depth)) best = hit;
    }
    return best;
  }

  /** 레이캐스트: {distance, point, normal, tag} | null */
  raycast(origin, dir, maxDist) {
    _ray.origin.copy(origin);
    _ray.direction.copy(dir).normalize();
    let best = null;
    for (const b of this.boxes) {
      if (_ray.intersectBox(b.box, _v)) {
        const d = _v.distanceTo(origin);
        if (d <= maxDist && (!best || d < best.distance)) {
          // 노멀: 어느 면에 맞았는지 근사
          const eps = 1e-4;
          const n = new THREE.Vector3(
            Math.abs(_v.x - b.box.min.x) < eps ? -1 : Math.abs(_v.x - b.box.max.x) < eps ? 1 : 0,
            Math.abs(_v.y - b.box.min.y) < eps ? -1 : Math.abs(_v.y - b.box.max.y) < eps ? 1 : 0,
            Math.abs(_v.z - b.box.min.z) < eps ? -1 : Math.abs(_v.z - b.box.max.z) < eps ? 1 : 0,
          );
          if (n.lengthSq() === 0) n.set(0, 1, 0);
          n.normalize();
          best = { distance: d, point: _v.clone(), normal: n, tag: b.tag };
        }
      }
    }
    for (const m of this.meshes) {
      const hit = m.bvh.raycastFirst(_ray, THREE.DoubleSide);
      if (hit && hit.distance <= maxDist && (!best || hit.distance < best.distance)) {
        best = {
          distance: hit.distance,
          point: hit.point.clone(),
          normal: hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0),
          tag: m.tag,
        };
      }
    }
    return best;
  }

  /**
   * 반경 내 콜라이더별 최근접 거리 (콤보 근접비행 추적용).
   * 반환: Map<id, {distance, tag}>
   */
  nearbyColliders(center, radius) {
    const out = new Map();
    _sphere.center.copy(center);
    _sphere.radius = radius;
    for (const b of this.boxes) {
      if (!b.box.intersectsSphere(_sphere)) continue;
      b.box.clampPoint(center, _v);
      out.set(b.id, { distance: _v.distanceTo(center), tag: b.tag });
    }
    for (const m of this.meshes) {
      if (!m.bounds.intersectsSphere(_sphere)) continue;
      let minD = Infinity;
      m.bvh.shapecast({
        intersectsBounds: (box) => box.intersectsSphere(_sphere),
        intersectsTriangle: (tri) => {
          tri.closestPointToPoint(center, _v);
          const d = _v.distanceTo(center);
          if (d < minD) minD = d;
          return false;
        },
      });
      if (minD < radius) out.set(m.id, { distance: minD, tag: m.tag });
    }
    return out;
  }
}
