// 포신(Barrel) 중심과 피치 노드 원점의 관계를 측정해 포신-중심 피치 피벗을 계산.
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
await new Promise((r) => setTimeout(r, 400));

const res = await page.evaluate(() => {
  const g = window.__game;
  const THREE = g.THREE;
  let launcherRoot = null;
  g.scene.traverse((o) => { if (!launcherRoot && o.name === "MissileLauncher") launcherRoot = o; });
  let pitchNode = null, barrel = null, pcube = null;
  launcherRoot.traverse((o) => {
    if (o.name === "Pitch" && !pitchNode) pitchNode = o;
    if (o.name === "Barrel" && !barrel) barrel = o;
    if (o.name === "pCube10" && !pcube) pcube = o;
  });
  launcherRoot.updateMatrixWorld(true);
  const rootScale = launcherRoot.scale.x;

  const pitchWorld = pitchNode.getWorldPosition(new THREE.Vector3());
  // 포신 지오메트리 중심 (월드 bbox)
  const bbox = new THREE.Box3().setFromObject(barrel);
  const barrelCenter = bbox.getCenter(new THREE.Vector3());

  // 포탑(pCube10) 로컬 프레임에서 피치노드→포신중심 델타
  const invR = pcube.getWorldQuaternion(new THREE.Quaternion()).invert();
  const deltaWorld = barrelCenter.clone().sub(pitchWorld);
  const deltaLocal = deltaWorld.clone().applyQuaternion(invR); // 포탑 로컬 (x=피치축, y=위, z=앞)

  return {
    rootScale: +rootScale.toFixed(4),
    pitchWorldY: +pitchWorld.y.toFixed(3),
    barrelCenterY: +barrelCenter.y.toFixed(3),
    // pitchPivotOffset [y, z] 는 월드 단위 (코드에서 /rootScale 로 로컬 변환)
    // → 포탑 로컬 up/forward 델타를 그대로 쓰면 됨
    suggested_pitchPivotOffset: [
      +deltaLocal.y.toFixed(3),
      +deltaLocal.z.toFixed(3),
    ],
    barrelBBoxSize: bbox.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)),
  };
});
console.log(JSON.stringify(res, null, 1));
await browser.close();
