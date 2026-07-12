// 브라우저 스모크 테스트 — dev 서버에 접속해 콘솔 에러 수집 + 단계별 스크린샷.
// 사용: node tools/verify_browser.mjs [url] [outdir]

import puppeteer from "puppeteer-core";
import fs from "node:fs";

const url = process.argv[2] ?? "http://localhost:5173";
const outDir = process.argv[3] ?? "tools/shots";
fs.mkdirSync(outDir, { recursive: true });

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--window-size=1280,720", "--use-angle=default", "--enable-unsafe-swiftshader"],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();

const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning") {
    errors.push(`[${msg.type()}] ${msg.text()}`);
  }
});
page.on("pageerror", (err) => errors.push(`[pageerror] ${err.message}`));
page.on("response", (res) => {
  if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`);
});

async function dumpState(label) {
  const s = await page.evaluate(() => window.__game?.state).catch(() => null);
  console.log(label, JSON.stringify(s));
}

await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: `${outDir}/01_loaded.png` });

// 시작 오버레이 클릭 (포인터락은 headless에서 안 되므로 테스트용 우회 플래그 사용)
await page.click("#click-to-start").catch(() => {});
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: `${outDir}/02_started.png` });

await dumpState("PRE-LAUNCH:");

// 위로 조준 (-45°) 후 발사 — 포인터락 없이도 keydown은 동작
await page.evaluate(() => window.__game?.aim(-45));
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press("Space");
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: `${outDir}/03_launched.png` });
await dumpState("LAUNCHED:");

// 추진 유지
await page.keyboard.down("Space");
await new Promise((r) => setTimeout(r, 2000));
await page.screenshot({ path: `${outDir}/04_thrusting.png` });
await dumpState("THRUSTING:");
await page.keyboard.up("Space");

// 조향
await page.keyboard.down("KeyW");
await new Promise((r) => setTimeout(r, 1000));
await page.keyboard.up("KeyW");
await page.screenshot({ path: `${outDir}/05_steered.png` });
await dumpState("STEERED:");

// 슈퍼부스트 (Shift 차지 1.8s → 1.0s 부스트)
await page.keyboard.press("ShiftLeft");
await new Promise((r) => setTimeout(r, 2300));
await page.screenshot({ path: `${outDir}/06_boost.png` });
await dumpState("BOOSTED:");

// 설정 패널
await page.keyboard.press("Tab");
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: `${outDir}/07_settings.png` });
await page.keyboard.press("Tab");
await new Promise((r) => setTimeout(r, 300));

// 재시작 → 무조준 발사 → 지면 충돌 폭발
await page.keyboard.press("KeyR");
await new Promise((r) => setTimeout(r, 500));
await dumpState("RESTARTED:");
await page.keyboard.press("Space");
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: `${outDir}/08_crash.png` });
await dumpState("CRASHED:");

// 다시 재시작 후 상태 확인
await page.keyboard.press("KeyR");
await new Promise((r) => setTimeout(r, 400));
await dumpState("RESET:");

// 게임 상태 덤프
const state = await page.evaluate(() => ({
  title: document.title,
  overlayVisible: document.getElementById("click-to-start")?.style.display !== "none",
  uiChildren: document.getElementById("ui-root")?.children.length,
}));

console.log("STATE:", JSON.stringify(state));
console.log("ERRORS:", errors.length ? "\n" + errors.slice(0, 30).join("\n") : "(none)");
await browser.close();
