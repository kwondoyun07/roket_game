// 포탑(pCube10)·배럴 메시의 월드 바운딩박스 중심이 요 회전 시 그리는 궤적 측정.
import puppeteer from "puppeteer-core";

const url = process.argv[2] ?? "http://localhost:5199";
const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2000));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 500));

for (const d of [0, 90, 180, 270]) {
  const res = await page.evaluate((delta) => {
    const g = window.__game;
    g.aim(0, g.launcherInitialYaw + delta);
    const scene = g.scene;
    const THREE = g.THREE;
    function centerOf(rootName) {
      let node = null;
      scene.traverse((o) => {
        if (!node && o.name === rootName && o.parent?.name !== "LPRX7") node = o;
      });
      if (!node) return null;
      node.updateWorldMatrix(true, true);
      const box = new THREE.Box3();
      let has = false;
      node.traverse((o) => {
        if (o.isMesh) {
          box.expandByObject(o);
          has = true;
        }
      });
      if (!has) return null;
      const c = new THREE.Vector3();
      box.getCenter(c);
      return [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)];
    }
    // 플레이어 발사대의 pCube10만 (경로로 구분)
    let launcherRoot = null;
    scene.traverse((o) => {
      if (!launcherRoot && o.name === "MissileLauncher") launcherRoot = o;
    });
    let yawNode = null, barrel = null;
    launcherRoot.traverse((o) => {
      if (!yawNode && o.name === "pCube10") yawNode = o;
      if (!barrel && o.name === "Barrel") barrel = o;
    });
    launcherRoot.updateWorldMatrix(true, true);
    const THREE2 = g.THREE;
    function bboxCenter(node) {
      const box = new THREE2.Box3().setFromObject(node);
      const c = new THREE2.Vector3();
      box.getCenter(c);
      return [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)];
    }
    const yawPos = new THREE2.Vector3();
    yawNode.getWorldPosition(yawPos);
    return {
      yawPivot: [+yawPos.x.toFixed(3), +yawPos.z.toFixed(3)],
      turretBBox: bboxCenter(yawNode),
      barrelBBox: bboxCenter(barrel),
    };
  }, d);
  console.log(`yaw+${d}:`, JSON.stringify(res));
}
await browser.close();
