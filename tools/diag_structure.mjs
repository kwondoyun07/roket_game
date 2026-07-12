// 구조물(Model)이 씬에서 어디 있고 어떻게 보이는지 진단.
import puppeteer from "puppeteer-core";
import fs from "node:fs";

const url = process.argv[2] ?? "http://localhost:5199";
fs.mkdirSync("tools/shots_struct", { recursive: true });
const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2000));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 500));

const info = await page.evaluate(() => {
  const g = window.__game;
  const THREE = g.THREE;
  let structure = null;
  g.scene.traverse((o) => {
    if (!structure && o.name === "Model") structure = o;
  });
  if (!structure) return { found: false };
  structure.updateWorldMatrix(true, true);
  const meshes = [];
  structure.traverse((o) => {
    if (o.isMesh) {
      const box = new THREE.Box3().setFromObject(o);
      meshes.push({
        name: o.name,
        visible: o.visible,
        verts: o.geometry.attributes.position?.count ?? 0,
        bboxMin: box.min.toArray().map((v) => +v.toFixed(1)),
        bboxMax: box.max.toArray().map((v) => +v.toFixed(1)),
        color: o.material?.color?.getHexString?.(),
        emissive: o.material?.emissive?.getHexString?.(),
        opacity: o.material?.opacity,
        transparent: o.material?.transparent,
      });
    }
  });
  return { found: true, meshCount: meshes.length, meshes: meshes.slice(0, 12) };
});
console.log(JSON.stringify(info, null, 1));

// 넓은 조감 뷰 스크린샷 (발사대 주변)
await page.evaluate(() => {
  window.__debugCam = { pos: [16.46 + 30, 25, -139.59 + 30], look: [0, 5, -120] };
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "tools/shots_struct/overview.png" });
await page.evaluate(() => {
  window.__debugCam = { pos: [16.46, 8, -139.59 + 25], look: [0, 10, -160] };
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "tools/shots_struct/from_pad.png" });
await browser.close();
