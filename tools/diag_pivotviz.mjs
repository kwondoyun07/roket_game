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
});
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "tools/shots_struct/pivot_viz.png" });

// 화면 기준 이동 확인: → 4번 (핑크 축이 화면 오른쪽으로만 이동해야 함)
for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "tools/shots_struct/pivot_viz_right.png" });

// 조준 회전 시 축 고정 확인
await page.evaluate(() => window.__game.aim(0, window.__game.launcherInitialYaw + 90));
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "tools/shots_struct/pivot_viz_aimed.png" });
await browser.close();
console.log("done");
