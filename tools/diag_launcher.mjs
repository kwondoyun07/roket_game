// 발사대 요 회전 피벗 진단 — 여러 각도에서 스크린샷 + 총구/로켓 월드 좌표 덤프.
import puppeteer from "puppeteer-core";
import fs from "node:fs";

const url = process.argv[2] ?? "http://localhost:5199";
const outDir = "tools/shots_launcher";
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--window-size=1280,720", "--enable-unsafe-swiftshader"],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2000));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 800));

const base = await page.evaluate(() => window.__game.state.rocket.pos);
console.log("rocket@initial:", JSON.stringify(base));

// 고정 카메라: 발사대(16.46, -2.52, -139.59)를 측면 위에서 바라봄
await page.evaluate(() => {
  window.__debugCam = { pos: [16.46 + 7, 3, -139.59 + 7], look: [16.46, -1, -139.59] };
});

for (const d of [0, 60, 120, 180, 240, 300]) {
  await page.evaluate((delta) => {
    const g = window.__game;
    g.aim(0, g.launcherInitialYaw + delta);
  }, d);
  await new Promise((r) => setTimeout(r, 400));
  const pos = await page.evaluate(() => window.__game.state.rocket.pos);
  console.log(`yaw+${d}: rocket(=muzzle)=${JSON.stringify(pos)}`);
  await page.screenshot({ path: `${outDir}/yaw_${d}.png` });
}
await browser.close();
