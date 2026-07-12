// 로켓 색/텍스처 근접 확인.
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
page.on("console", (m) => { if (m.type() === "warning" || m.type() === "error") console.log(`[${m.type()}]`, m.text()); });
await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2500));
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
// 발사 전 발사대 위 로켓을 근접 촬영 (위로 조준해 로켓이 잘 보이게)
await page.evaluate(() => window.__game.aim(-80));
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const p = window.__game.state.rocket.pos;
  window.__debugCam = { pos: [p[0] + 1.6, p[1] + 0.6, p[2] + 1.6], look: p };
});
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "tools/shots_struct/rocket_closeup.png" });
await browser.close();
console.log("done");
