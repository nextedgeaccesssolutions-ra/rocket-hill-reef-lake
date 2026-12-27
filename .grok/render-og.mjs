import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 2,
});
await page.goto("file:///workspace/.grok/og-card.html", { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const metrics = await page.evaluate(() => {
  const box = (sel) => {
    const b = document.querySelector(sel).getBoundingClientRect();
    return {
      x: Math.round(b.x),
      y: Math.round(b.y),
      r: Math.round(b.right),
      btm: Math.round(b.bottom),
      w: Math.round(b.width),
      h: Math.round(b.height),
    };
  };
  return { h1: box("h1"), tag: box(".tag"), lock: box(".lockup"), coin: box(".coin"), frame: box(".frame") };
});
console.log(JSON.stringify(metrics, null, 2));
await page.screenshot({ path: "/workspace/.grok/og-raw.png", type: "png" });
await browser.close();
