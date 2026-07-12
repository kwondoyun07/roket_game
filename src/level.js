// level.json + meshes.glb → three.js 씬 구성 + 충돌 등록.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { COLORS } from "./data/tuning.js";

const texLoader = new THREE.TextureLoader();

/** 월드좌표 기반 triplanar 그리드 머티리얼 (원본 프로토타입 셰이더 재현) */
export function createGridMaterial(baseColor, lineColor) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(...baseColor),
    roughness: 0.75,
    metalness: 0,
  });
  const gridTex = texLoader.load("assets/textures/1x1_grid_quarter_lines_numbered.png");
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.colorSpace = THREE.NoColorSpace;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.gridTex = { value: gridTex };
    shader.uniforms.lineColor = { value: new THREE.Color(...lineColor) };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNormal;",
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D gridTex;
        uniform vec3 lineColor;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;`,
      )
      .replace(
        "#include <map_fragment>",
        `{
          vec3 an = abs(normalize(vWorldNormal));
          vec3 w = an * an; w /= (w.x + w.y + w.z);
          float mx = texture2D(gridTex, vWorldPos.zy).a;
          float my = texture2D(gridTex, vWorldPos.xz).a;
          float mz = texture2D(gridTex, vWorldPos.xy).a;
          float mask = mx * w.x + my * w.y + mz * w.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, lineColor, mask);
        }`,
      );
  };
  return mat;
}

function buildNodeTree(node, geomMap) {
  const group = new THREE.Group();
  group.name = node.name;
  group.position.fromArray(node.pos);
  group.quaternion.fromArray(node.quat);
  group.scale.fromArray(node.scale);
  if (node.meshes) {
    for (const m of node.meshes) {
      const entry = geomMap.get(m.geom);
      if (!entry) continue;
      const mesh = new THREE.Mesh(entry.geometry, entry.material);
      mesh.name = m.geom;
      group.add(mesh);
    }
  }
  if (node.particle) group.userData.particle = true;
  for (const c of node.children ?? []) group.add(buildNodeTree(c, geomMap));
  return group;
}

export async function loadLevel(scene, world) {
  const [levelRes, gltf] = await Promise.all([
    fetch("assets/level.json").then((r) => r.json()),
    new GLTFLoader().loadAsync("assets/models/meshes.glb"),
  ]);

  // GLB의 지오메트리·머티리얼을 노드 이름으로 색인
  const geomMap = new Map();
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.material.side = THREE.DoubleSide;
      geomMap.set(o.name, { geometry: o.geometry, material: o.material });
    }
  });

  const handles = { level: levelRes, geomMap, colliderIds: {} };

  // ---- 조명/배경 ----
  scene.background = new THREE.Color(...COLORS.background);
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  const lq = levelRes.misc.light?.quat;
  if (lq) {
    // Unity 라이트는 로컬 +Z 방향으로 비춘다. 광원 위치 = 진행 방향 반대쪽.
    const q = new THREE.Quaternion().fromArray(lq);
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    sun.position.copy(dir).multiplyScalar(-120);
  } else {
    sun.position.set(40, 120, 40);
  }
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x9fc3d9, 0x2a2a26, 0.85));

  // ---- 바닥 ----
  const g = levelRes.misc.ground;
  const groundMat = createGridMaterial(COLORS.groundBase, COLORS.groundLine);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), groundMat);
  ground.position.fromArray(g.pos);
  ground.scale.fromArray(g.scale);
  scene.add(ground);
  world.addBox(
    new THREE.Box3(
      new THREE.Vector3(g.pos[0] - g.scale[0] / 2, g.pos[1] - g.scale[1] / 2, g.pos[2] - g.scale[2] / 2),
      new THREE.Vector3(g.pos[0] + g.scale[0] / 2, g.pos[1] + g.scale[1] / 2, g.pos[2] + g.scale[2] / 2),
    ),
    "ground",
  );

  // ---- 기둥 (인스턴싱) ----
  const ps = levelRes.misc.pillarScale;
  const pillarMat = createGridMaterial(COLORS.pillarBase, COLORS.pillarLine);
  const pillarGeo = new THREE.BoxGeometry(1, 1, 1);
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, levelRes.pillars.length);
  const m4 = new THREE.Matrix4();
  levelRes.pillars.forEach((p, i) => {
    m4.makeScale(ps[0], ps[1], ps[2]);
    m4.setPosition(p[0], p[1], p[2]);
    pillars.setMatrixAt(i, m4);
    world.addBox(
      new THREE.Box3(
        new THREE.Vector3(p[0] - ps[0] / 2, p[1] - ps[1] / 2, p[2] - ps[2] / 2),
        new THREE.Vector3(p[0] + ps[0] / 2, p[1] + ps[1] / 2, p[2] + ps[2] / 2),
      ),
      "pillar",
    );
  });
  scene.add(pillars);

  // ---- 구조물 (BVH 메시 충돌) ----
  const structure = buildNodeTree(levelRes.roots.structure, geomMap);
  scene.add(structure);
  structure.updateMatrixWorld(true);
  structure.traverse((o) => {
    if (o.isMesh) world.addMesh(o.geometry, o.matrixWorld, "structure");
  });
  handles.structure = structure;

  // ---- RX-7 두 대 ----
  const rx7Template = buildNodeTree(levelRes.roots.rx7, geomMap);
  handles.rx7s = levelRes.targets.map((t, i) => {
    const car = rx7Template.clone(true);
    car.position.fromArray(t.pos);
    car.quaternion.fromArray(t.quat);
    scene.add(car);
    // 원본 BoxCollider: size(5.284, 0.866, 2.097) center(0.005→-0.005, 0.676, 0.072)
    const c = new THREE.Vector3(-0.005 + t.pos[0], 0.676 + t.pos[1], 0.072 + t.pos[2]);
    const half = new THREE.Vector3(5.284 / 2, 0.866 / 2, 2.097 / 2);
    const colliderId = world.addBox(new THREE.Box3(c.clone().sub(half), c.clone().add(half)), "car");
    return { object: car, pos: new THREE.Vector3(...t.pos), hitRadius: t.hitRadius, colliderId, primary: t.primary, destroyed: false };
  });

  // ---- 플레이어 발사대 ----
  const launcher = buildNodeTree(levelRes.roots.launcher, geomMap);
  scene.add(launcher);
  handles.launcher = launcher;

  // ---- 로켓 ----
  const rocket = buildNodeTree(levelRes.roots.rocket, geomMap);
  scene.add(rocket);
  handles.rocket = rocket;

  // ---- 체크포인트 링 ----
  handles.checkpoints = levelRes.checkpoints.map((cp, i) => {
    const group = new THREE.Group();
    group.position.fromArray(cp.pos);
    group.quaternion.fromArray(cp.quat);
    const ringColor = new THREE.Color(...COLORS.checkpointRing);
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(cp.radius, 0.12, 10, 48),
      new THREE.MeshStandardMaterial({
        color: ringColor, emissive: ringColor, emissiveIntensity: 1.4,
        transparent: true, opacity: 0.9,
      }),
    );
    group.add(torus);
    scene.add(group);
    return {
      index: i,
      object: group,
      pos: new THREE.Vector3(...cp.pos),
      normal: new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion().fromArray(cp.quat)),
      radius: cp.radius,
      passed: false,
    };
  });

  // ---- 적 스포너 ----
  handles.enemySpawners = levelRes.enemySpawners.map((s) => ({
    pos: new THREE.Vector3(...s.pos),
    quat: new THREE.Quaternion().fromArray(s.quat),
    up: new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().fromArray(s.quat)),
  }));

  handles.rx7Second = levelRes.misc.rx7_second;
  return handles;
}
