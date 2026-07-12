// 피벗 시각화 확인 스크린샷.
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
await page.evaluate(() => {
  window.__game?.allowUnlockedPlay(true);
  window.__game?.dev(true);
  window.__debugCam = { pos: [16.46 + 6, 1.5, -139.59 + 6], look: [16.46, -0.5, -139.59] };
});
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "tools/shots_struct/pivot_viz.png" });
await browser.close();
console.log("done");
