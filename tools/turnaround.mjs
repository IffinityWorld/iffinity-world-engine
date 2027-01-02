// 3B karakterleri onayli cizimle yan yana, farkli acilardan gosterir:  node tools/turnaround.mjs [cikti.jpg]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const ROOT = path.resolve(import.meta.dirname, '..');
const puppeteer = createRequire(ROOT + '/engine/package.json')('puppeteer-core');
const out = path.resolve(process.argv[2] || 'turnaround.jpg');
const PAGE = `<!DOCTYPE html><body style="margin:0;background:#d6d3dc"><canvas id="c"></canvas>
<script type="importmap">{"imports":{"three":"/engine/node_modules/three/build/three.module.js"}}</script>
<script type="module">
import * as THREE from 'three';
import { makeChar3d } from '/engine/src/chars3d.js';
THREE.ColorManagement.enabled = false;
const W = 300, H = 520, names = ['alex', 'maya', 'eli'], yaws = [0, 35, 90, 145, 180], TITLES = ['ONAYLI ÇİZİM', '3B ön', '3B çapraz', '3B yan', '3B arka çapraz', '3B arka'];
const out = document.getElementById('c'); out.width = W * 6; out.height = H * 3 + 40; const g = out.getContext('2d');
g.fillStyle = '#d6d3dc'; g.fillRect(0, 0, out.width, out.height); g.fillStyle = '#1b1024'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
TITLES.forEach((t, i) => g.fillText(t, i * W + W / 2, 28));
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(W, H); r.outputColorSpace = THREE.LinearSRGBColorSpace;
const VIEW_H = 2.6, cam = new THREE.OrthographicCamera(-VIEW_H * W / H / 2, VIEW_H * W / H / 2, VIEW_H / 2, -VIEW_H / 2, .1, 50);
cam.position.set(0, 1.18, 10);
for (let row = 0; row < 3; row++) {
  const img = new Image(); img.src = '/characters/toon/' + names[row] + '/front.png'; await img.decode();
  const k = H / VIEW_H / 400;                                     // cizim pikseli -> ekran pikseli (S=400)
  const gy = 40 + row * H + H / 2 + 1.18 * H / VIEW_H;
  g.drawImage(img, W / 2 - img.width * k / 2, gy - (names[row] === "eli" ? 992 : 942) * k, img.width * k, img.height * k);
  const scene = new THREE.Scene(), ch = await makeChar3d(names[row]); scene.add(ch);
  yaws.forEach((y, i) => { ch.rotation.y = -y * Math.PI / 180; ch.userData.setView?.(y); r.render(scene, cam); g.drawImage(r.domElement, (i + 1) * W, 40 + row * H); });
}
window.done = true;
</script>`;
const TYPES = { '.js': 'text/javascript', '.png': 'image/png' };
const server = http.createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p === '/') { s.setHeader('content-type', 'text/html; charset=utf-8'); return s.end(PAGE); }
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');
const { findChrome } = await import(ROOT + '/engine/chrome.mjs');
const CHROME = findChrome();
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', e => console.log('HATA', e.message)); page.on('console', m => console.log(m.text()));
await page.setViewport({ width: 1800, height: 1600 });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction('window.done', { timeout: 240000 });
await (await page.$('#c')).screenshot({ path: out, type: 'jpeg', quality: 92 });
await browser.close(); server.close(); console.log(out);
