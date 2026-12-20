// Records the gift animation as an MP4, frame by frame (smooth whatever the computer's speed).
// Needs Node, Playwright (npm i -D playwright && npx playwright install chromium) and ffmpeg.
//
//   python3 -m http.server 8000          (from the repository root, in another terminal)
//   node regalo/record-video.js es 9x16  → regalo-es-9x16.mp4 (Reels, Stories, TikTok, WhatsApp)
//   node regalo/record-video.js fr 4x5   → regalo-fr-4x5.mp4  (Instagram / Facebook feed)
//
// Formats: 9x16 (1080×1920), 4x5 (1080×1350), 1x1 (1080×1080), 16x9 (1920×1080).
// The soundtrack regalo/audio/soundtrack-<lang>.m4a, or else regalo/audio/soundtrack.m4a, is added when it exists.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const [lang = 'es', format = '9x16', seconds = '12.5'] = process.argv.slice(2);
const SIZES = { '9x16': [540, 960], '4x5': [540, 675], '1x1': [540, 540], '16x9': [960, 540] };
const [w, h] = SIZES[format] || SIZES['9x16'];
const FPS = 30;
const out = `regalo-${lang}-${format}.mp4`;
const soundtrack = [`soundtrack-${lang}.m4a`, 'soundtrack.m4a'].map(f => path.join(__dirname, 'audio', f)).find(f => fs.existsSync(f));
const audioArgs = soundtrack ? ['-i', soundtrack, '-map', '0:v', '-map', '1:a', '-c:a', 'copy', '-shortest'] : [];

(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const browser = await chromium.launch({ proxy });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.error('[page]', e.message));
  await page.goto(`http://localhost:8000/regalo/?render=1&lang=${lang}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });

  const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    ...audioArgs, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  const frames = Math.round(FPS * +seconds);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.__frame(t), i / FPS);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ffmpeg.stdin.write(jpg)) await new Promise(r => ffmpeg.stdin.once('drain', r));
    if (i % FPS === 0) process.stdout.write(`\r${Math.round(i / frames * 100)} %`);
  }
  ffmpeg.stdin.end();
  await new Promise(r => ffmpeg.on('close', r));
  await browser.close();
  console.log(`\r${out}`);
})().catch(e => { console.error(e); process.exit(1); });
