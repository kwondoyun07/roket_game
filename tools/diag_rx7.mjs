// RX-7와 체크포인트 링 시각 확인.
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
page.on("console", (m) => {
  if (m.type() === "warning" && m.text().includes("지오메트리")) console.log("[warn]", m.text());
});
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2200));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 400));

// 첫 번째 RX-7 (75.4, -2.63, -87.8) 근접
await page.evaluate(() => {
  window.__debugCam = { pos: [75.4 + 8, 3, -87.8 + 8], look: [75.4, -1, -87.8] };
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "tools/shots_struct/rx7.png" });

// 체크포인트 링 (첫 번째: (-38.9, 19.3, -97.0))
await page.evaluate(() => {
  window.__debugCam = { pos: [-38.9 + 10, 21, -97.0 + 10], look: [-38.9, 19.3, -97.0] };
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "tools/shots_struct/ring.png" });
await browser.close();
console.log("done");
