// 포탑 오프셋 데브 도구 검증 — 초록(포탑)/노랑(베이스)/마젠타(축) 마커 확인.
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
page.on("console", (m) => { if (m.type() === "error") console.log("[err]", m.text()); });
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2200));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => { window.__game?.allowUnlockedPlay(true); window.__game?.dev(true); });
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "tools/shots_struct/turret_before.png" });

// 3번(포탑) 선택 후 화면 오른쪽으로 6칸 이동 → 초록 선이 오른쪽으로 이동해야 함
await page.keyboard.press("Digit3");
for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "tools/shots_struct/turret_moved.png" });

const state = await page.evaluate(() => ({
  turret: [...window.__game.THREE ? [] : []], // noop
}));
console.log("done");
await browser.close();
