// 터널링 방지 실증: 로켓을 기둥 바로 앞에서 고속(120)으로 던져 폭발/충돌하는지 확인.
import puppeteer from "puppeteer-core";

const url = process.argv[2] ?? "http://localhost:5199";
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
await page.evaluate(() => window.__game?.allowUnlockedPlay(true));
await new Promise((r) => setTimeout(r, 400));

// 여러 기둥에 대해: 기둥 중심 y=4.74 높이에서 3유닛 앞에 놓고 기둥을 향해 120으로 던짐
const results = await page.evaluate(async () => {
  const g = window.__game;
  const pillars = g.pillars();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  for (let k = 0; k < 6; k++) {
    const p = pillars[k * 15]; // 몇 개 샘플
    // 기둥 옆 3유닛 지점에서 기둥 중심(x,4.74,z)을 향해 던짐
    const start = [p[0] + 3, 4.74, p[2] + 3];
    const dir = [p[0] - start[0], 0, p[2] - start[2]];
    const len = Math.hypot(dir[0], dir[2]);
    const vel = [(dir[0] / len) * 120, 0, (dir[2] / len) * 120];
    g.hurl(start, vel);
    await wait(120); // 몇 프레임
    const s = g.state.rocket;
    // 기둥을 통과했는지: 기둥 반대편(멀리)까지 갔으면 터널링
    const distPast = Math.hypot(s.pos[0] - p[0], s.pos[2] - p[2]);
    const passedThrough = s.alive && distPast > 3.5 &&
      // 시작 반대편으로 넘어갔는지 (내적 부호)
      ((s.pos[0] - p[0]) * dir[0] + (s.pos[2] - p[2]) * dir[2]) > 0;
    out.push({
      pillar: k * 15,
      exploded: !s.alive,
      speed: s.speed,
      distFromPillar: +distPast.toFixed(2),
      tunneled: passedThrough,
    });
    g.restart();
    await wait(60);
  }
  return out;
});
console.log(JSON.stringify(results, null, 1));
const tunneled = results.filter((r) => r.tunneled).length;
console.log(tunneled === 0 ? "PASS: 터널링 없음" : `FAIL: ${tunneled}건 터널링`);
await browser.close();
