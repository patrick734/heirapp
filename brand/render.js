// Renders Heir's token image (1000×1000, 512×512), X profile picture (800×800) and X banner (3000×1000).
//   node brand/render.js
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const here = __dirname;
const b64 = (f) => fs.readFileSync(f).toString("base64");
const SEMI = b64(path.join(here, "../web/assets/InterDisplay-SemiBold.otf"));
const MONO = b64(path.join(here, "JetBrainsMono.woff2"));
const mark = (size, glow) =>
  `<svg viewBox="0 0 64 64" width="${size}" height="${size}" style="${glow ? "filter:drop-shadow(0 0 22px rgba(167,139,250,.5))" : ""}"><path d="M20 20a12 12 0 1 1 0 24a12 12 0 1 1 0-24zM20 27a5 5 0 1 0 0 10a5 5 0 1 0 0-10z" fill="#A78BFA" fill-rule="evenodd"/><path d="M30 29h28v6H30z" fill="#A78BFA"/><path d="M43 35h6v10h-6zM52 35h6v7h-6z" fill="#34D399"/></svg>`;
const base = `@font-face{font-family:S;src:url(data:font/otf;base64,${SEMI})}
@font-face{font-family:J;src:url(data:font/woff2;base64,${MONO}) format("woff2");font-weight:100 800}
*{box-sizing:border-box;margin:0}body{background:#050607;color:#E6EDF3;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(167,139,250,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(167,139,250,.06) 1px,transparent 1px)}`;

const square = (label) => `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:500px;height:500px;background:radial-gradient(circle at 50% ${label ? 44 : 50}%,rgba(167,139,250,.2),transparent 58%),#050607}
.grid{background-size:40px 40px;-webkit-mask-image:radial-gradient(circle,#000 30%,transparent 75%)}
.m{position:absolute;left:50%;top:${label ? 44 : 50}%;transform:translate(-50%,-50%)}
.t{position:absolute;left:0;right:0;bottom:62px;text-align:center;font-family:J;font-weight:800;font-size:36px;letter-spacing:.1em}
.t span{color:#A78BFA}
</style></head><body><div class="grid"></div><div class="m">${mark(label ? 240 : 290, true)}</div>${label ? '<div class="t"><span>$</span>HEIR</div>' : ""}</body></html>`;

const banner = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:1500px;height:500px;background:radial-gradient(ellipse at 90% 15%,rgba(167,139,250,.16),transparent 45%),radial-gradient(ellipse at 70% 100%,rgba(52,211,153,.1),transparent 50%),#050607}
.grid{background-size:50px 50px}
.wrap{position:absolute;left:80px;top:64px}
.kick{font-family:J;font-weight:700;font-size:17px;letter-spacing:.2em;color:#34D399;margin-top:30px}
h1{font-family:S;font-size:46px;line-height:1.08;letter-spacing:-1.6px;margin-top:18px}
h1 span{color:#A78BFA}
.row{display:flex;align-items:center;gap:16px;font-family:S;font-size:30px}
.row b{color:#A78BFA;font-weight:inherit}
.tag{font-family:J;font-weight:700;font-size:15px;letter-spacing:.14em;color:#A78BFA;border:1.5px solid rgba(167,139,250,.5);padding:7px 12px;margin-left:8px}
.feed{position:absolute;right:56px;top:84px;width:380px;border:1.5px solid #243039;background:rgba(10,13,16,.85);font-family:J;font-size:14px}
.feed div{display:flex;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #1a2229;color:#B4C0CB}
.feed div:last-child{border:0}.feed b{color:#A78BFA;font-weight:700}.feed i{font-style:normal;color:#34D399}
</style></head><body><div class="grid"></div>
<div class="wrap">
  <div class="row">${mark(42)}<span><b>Heir</b></span><span class="tag">$HEIR</span></div>
  <div class="kick">ELYSIUM · WILLS</div>
  <h1>Your HYPE and coins, to the people you choose.<br><span>Only if you stop checking in.</span></h1>
</div>
<div class="feed">
  <div><span>you lock</span><b>HYPE + coins</b></div>
  <div><span>you name</span><b>heirs + shares</b></div>
  <div><span>you check in</span><b>it stays yours</b></div>
  <div><span>you stop</span><i>heirs can claim</i></div>
</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const shot = async (html, w, h, scale, out) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(here, out) });
    await page.close();
    console.log(`Wrote brand/${out}`);
  };
  await shot(square(true), 500, 500, 2, "token-1000.png");
  await shot(square(true), 500, 500, 512 / 500, "token-512.png");
  await shot(square(false), 500, 500, 1.6, "x-profile.png");
  await shot(banner, 1500, 500, 2, "x-banner.png");
  await browser.close();
})();
