// 발사대 회전 중심을 기하학적으로 정확히 계산.
// 모든 오프셋을 0으로 두고 세 지점의 월드 좌표를 측정한 뒤 정확한 보정값을 도출한다.
import puppeteer from "puppeteer-core";

const url = process.argv[2] ?? "http://localhost:5199";
const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2200));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 300));

const res = await page.evaluate(() => {
  const g = window.__game;
  const THREE = g.THREE;
  // 모든 오프셋 0으로 (기본 자세)
  g.setYawPivot(0, 0);
  g.setTurretOffset(0, 0);
  g.setPitchPivot(0, 0);

  let launcherRoot = null;
  g.scene.traverse((o) => { if (!launcherRoot && o.name === "MissileLauncher") launcherRoot = o; });
  launcherRoot.updateWorldMatrix(true, true);

  let pcube = null, base = null, barrel = null, pitchNode = null;
  launcherRoot.traverse((o) => {
    if (o.name === "pCube10" && !pcube) pcube = o;
    if (o.name === "polySurface5" && !base) base = o;
    if (o.name === "Barrel" && !barrel) barrel = o;
    if (o.name === "Pitch" && !pitchNode) pitchNode = o;
  });

  // ① 요축 기본 위치 = pCube10 월드 원점
  const yawAxis = pcube.getWorldPosition(new THREE.Vector3());
  // ② 포탑 몸체 중심 = pCube10 서브트리 월드 bbox 중심
  const turretC = new THREE.Box3().setFromObject(pcube).getCenter(new THREE.Vector3());
  // ③ 베이스 중심 = polySurface5 월드 bbox 중심
  const baseC = new THREE.Box3().setFromObject(base).getCenter(new THREE.Vector3());
  // 포신 중심 (피치용). 피치 오프셋은 pCube10 로컬 [y,z] × 루트스케일로 적용되므로,
  // 포신 월드 중심을 Pitch 노드의 로컬 프레임으로 변환해 정확한 로컬 오프셋을 구한다.
  const barrelC = new THREE.Box3().setFromObject(barrel).getCenter(new THREE.Vector3());
  const rootScale = launcherRoot.scale.x;
  // Pitch 노드 부모(pCube10)의 로컬 프레임에서 포신 중심 (Pitch pos0 = 0 기준)
  pcube.updateWorldMatrix(true, false);
  const barrelInPcube = pcube.worldToLocal(barrelC.clone()); // pCube10 로컬 (스케일 1)
  const pitchOrigin = pitchNode.getWorldPosition(new THREE.Vector3());

  // 정확한 보정값 (오프셋은 월드 단위, 루트 무회전이라 월드 델타 = 오프셋)
  const yawPivotOffset = [
    +(baseC.x - yawAxis.x).toFixed(4),
    +(baseC.z - yawAxis.z).toFixed(4),
  ];
  const turretOffset = [
    +(baseC.x - turretC.x).toFixed(4),
    +(baseC.z - turretC.z).toFixed(4),
  ];
  // 피치축[y,z]: Pitch 로컬 프레임(=pCube10 로컬, Pitch pos0=0)에서 포신 중심 × 루트스케일
  // (코드: pivot.y = pitchPos0.y + py/rootScale → py = barrelLocal.y * rootScale)
  const pitchPivotOffset = [
    +(barrelInPcube.y * rootScale).toFixed(4),
    +(barrelInPcube.z * rootScale).toFixed(4),
  ];

  return {
    yawAxisWorld: yawAxis.toArray().map((v) => +v.toFixed(3)),
    turretCenterWorld: turretC.toArray().map((v) => +v.toFixed(3)),
    baseCenterWorld: baseC.toArray().map((v) => +v.toFixed(3)),
    barrelCenterWorld: barrelC.toArray().map((v) => +v.toFixed(3)),
    "→ yawPivotOffset": yawPivotOffset,
    "→ turretOffset": turretOffset,
    "→ pitchPivotOffset": pitchPivotOffset,
  };
});
console.log(JSON.stringify(res, null, 1));
await browser.close();
