// Records the "Falta la tuya" video: node video/falta-la-tuya/record.js [es|fr]
// First: python3 video/falta-la-tuya/prepare.py, then python3 -m http.server 8000 from the repository root.
// Needs Node, Playwright and ffmpeg. Slow without a graphics card (about 20 minutes). It can be stopped and run
// again: frames already recorded in frames-<lang>/ are kept. Delete that folder after changing scene.js.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const lang = process.argv[2] || 'es', FPS = 30;
const dir = path.join(__dirname, `frames-${lang}`), out = `falta-la-tuya-${lang}.mp4`;
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const browser = await chromium.launch({ proxy });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.error('[page]', e.message));
  await page.goto(`http://localhost:8000/video/falta-la-tuya/?lang=${lang}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
  const frames = Math.round((await page.evaluate(() => window.__info.END)) * FPS);
  for (let i = 0; i < frames; i++) {
    const f = path.join(dir, `${String(i).padStart(4, '0')}.jpg`);
    if (fs.existsSync(f)) continue;
    await page.evaluate(t => window.__frame(t), i / FPS);
    fs.writeFileSync(f + '.tmp', await page.screenshot({ type: 'jpeg', quality: 96 }));
    fs.renameSync(f + '.tmp', f);
    process.stdout.write(`\r${i + 1}/${frames}`);
  }
  await browser.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-i', path.join(__dirname, 'soundtrack.m4a'),
    '-map', '0:v', '-map', '1:a', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', out]);
  console.log(`\r${out}`);
})().catch(e => { console.error(e.message); process.exit(1); });
