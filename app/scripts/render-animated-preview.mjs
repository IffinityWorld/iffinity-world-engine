import puppeteer from '../../engine/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { spawn } from 'node:child_process';
import path from 'node:path';

const [url, requestedOutput] = process.argv.slice(2);
if (!url || !requestedOutput || !process.env.CHROME_PATH) throw new Error('URL, output path and CHROME_PATH are required.');
const output = path.resolve(requestedOutput);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  protocolTimeout: 0,
  args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars']
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__animatedPreviewReady && window.renderAt, { timeout: 120000 });
  if (errors.length) throw new Error(`Animation preview browser error: ${errors.join('; ')}`);
  const duration = await page.evaluate(() => window.__animatedPreviewDuration);
  const canvas = await page.$('#scene');
  const ffmpeg = spawn('ffmpeg', [
    '-n', '-hide_banner', '-loglevel', 'error', '-nostdin', '-f', 'image2pipe', '-framerate', '24', '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-vf', 'scale=1920:1080:flags=lanczos,setsar=1', '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output
  ], { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  ffmpeg.stderr.on('data', chunk => { stderr += chunk; });
  const complete = new Promise((resolve, reject) => {
    ffmpeg.once('error', reject);
    ffmpeg.once('close', code => code === 0 ? resolve() : reject(new Error(stderr || `ffmpeg exited ${code}`)));
  });
  const frameCount = Math.round(duration * 24);
  for (let frame = 0; frame < frameCount; frame++) {
    await page.evaluate(time => window.renderAt(time), frame / 24);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const jpeg = await canvas.screenshot({ type: 'jpeg', quality: 92 });
    if (!ffmpeg.stdin.write(jpeg)) await new Promise(resolve => ffmpeg.stdin.once('drain', resolve));
  }
  ffmpeg.stdin.end();
  await complete;
  console.log(JSON.stringify({ output, width: 1920, height: 1080, fps: 24, duration, frameCount, audio: 'none' }));
} finally {
  await browser.close();
}
