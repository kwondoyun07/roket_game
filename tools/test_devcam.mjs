// 데브 카메라 키보드 이동 확인.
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
await new Promise((r) => setTimeout(r, 2200));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => { window.__game?.allowUnlockedPlay(true); window.__game?.dev(true); });
await new Promise((r) => setTimeout(r, 300));

const before = await page.evaluate(() => window.__debugCam.pos.map((v) => +v.toFixed(2)));
// 궤도 회전(J ×6) + 줌아웃(X ×3) + 이동(W ×4)
for (let i = 0; i < 6; i++) await page.keyboard.press("KeyJ");
for (let i = 0; i < 3; i++) await page.keyboard.press("KeyX");
for (let i = 0; i < 4; i++) await page.keyboard.press("KeyI");
await new Promise((r) => setTimeout(r, 200));
const after = await page.evaluate(() => window.__debugCam.pos.map((v) => +v.toFixed(2)));
await page.screenshot({ path: "tools/shots_struct/devcam_moved.png" });

console.log("before:", JSON.stringify(before));
console.log("after :", JSON.stringify(after));
const moved = before.some((v, i) => Math.abs(v - after[i]) > 0.5);
console.log(moved ? "PASS: 카메라 이동됨" : "FAIL: 카메라 그대로");
await browser.close();
