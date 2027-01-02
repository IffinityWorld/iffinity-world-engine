// 3B karakterlerin hareket denemesi (sessiz):  node tools/hareket.mjs [cikti.mp4]  |  --stills 1,5,8 cikti.jpg
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const ROOT = path.resolve(import.meta.dirname, '..');
const puppeteer = createRequire(ROOT + '/engine/package.json')('puppeteer-core');
const args = process.argv.slice(2), si = args.indexOf('--stills');
const stills = si >= 0 ? args.splice(si, 2)[1].split(',').map(Number) : null;
const out = path.resolve(args[0] || 'hareket.mp4'), FPS = 24, DUR = 14, W = 1280, H = 720;
const PAGE = `<!DOCTYPE html><body style="margin:0"><canvas id="c" width="${W}" height="${H}"></canvas>
<script type="importmap">{"imports":{"three":"/engine/node_modules/three/build/three.module.js"}}</script>
<script type="module">
import * as THREE from 'three';
import { makeChar3d } from '/engine/src/chars3d.js';
import { expressionAt, blinkAt } from '/engine/src/expression.js';
THREE.ColorManagement.enabled = false;
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(${W}, ${H}); r.outputColorSpace = THREE.LinearSRGBColorSpace;
const VH = 3.9, cam = new THREE.OrthographicCamera(-VH * 16 / 18, VH * 16 / 18, VH / 2, -VH / 2, .1, 50); cam.position.set(0, 1.5, 10);
const g = document.getElementById('c').getContext('2d');
const scene = new THREE.Scene(), who = {};
for (const n of ['alex', 'maya', 'eli']) { who[n] = await makeChar3d(n); scene.add(who[n]); }
const ink = (geo, color, grow = [1.2, 1.1, 1.2]) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); const k = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#08040a', side: THREE.BackSide })); k.scale.set(...grow); m.add(k); return m; };
const cup = new THREE.Group(); {
  cup.add(ink(new THREE.CylinderGeometry(.075, .058, .2, 32), '#e8503a'));
}
// bardak masada durur; Alex uzanip alir (hicbir sey birden belirmez)
const table = new THREE.Group(); table.position.set(-1.27, 0, -.6);
const top = ink(new THREE.BoxGeometry(.44, .07, .3), '#a96f45', [1.07, 1.45, 1.07]); top.position.y = .795; table.add(top);
const leg = ink(new THREE.BoxGeometry(.08, .77, .08), '#8a5735', [1.4, 1.01, 1.4]); leg.position.y = .385; table.add(leg);
const onTable = cup.clone(); onTable.position.y = .93; table.add(onTable); scene.add(table);
cup.visible = false; who.alex.userData.hold(cup, -90, [212, 668]);
const clamp = x => Math.max(0, Math.min(1, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const ramp = (t, a, b) => ease((t - a) / (b - a));
const talk = (t, a, b) => t > a && t < b ? Math.max(0, Math.sin(t * 17) * .6 + Math.sin(t * 7.3) * .4) : 0;
// [durma x, yurumeye baslama]
const GRAB = 10.6;
const PLAN = { alex: [-1.75, 0.0], maya: [0.05, 0.2], eli: [1.75, 0.4] };
const EXPR = {
  alex: [[0, 'neutral'], [5.6, 'happy'], [7.4, 'neutral'], [11.2, 'proud']],
  maya: [[0, 'neutral'], [7.4, 'surprised'], [9.2, 'worried'], [11.4, 'happy']],
  eli: [[0, 'neutral'], [6.2, 'surprised'], [7.6, 'neutral'], [9.4, 'shocked'], [11.4, 'happy']],
};
const LABEL = [[0, 'Yürüme'], [4.2, 'Dönüş: yan → çapraz → ön'], [5.4, 'Alex el sallıyor ve konuşuyor'], [7.4, 'Maya konuşuyor, yüz ifadeleri'], [9.4, 'Alex masadaki bardağı alıyor']];
window.frame = t => {
  Object.entries(PLAN).forEach(([n, [to, start]], i) => {
    const ch = who[n], v = 1.05, from = to - v * 3.4, x = Math.min(to, from + v * Math.max(0, t - start)), walking = t > start && x < to;
    // yan (saga bakis) -> capraz -> on
    let yaw = -90; if (!walking && t > 1) yaw = t < start + 3.7 ? -90 : t < start + 4.1 ? -40 : n === 'alex' ? (t > 9.4 ? -90 : 0) : n === 'maya' ? (t > 7.4 && t < 11.4 ? 0 : 40 * Math.sign(-1)) : 40;
    if (n === 'alex' && t > 9.4 && t < 9.55) yaw = -40;
    ch.position.set(x, 0, n === 'alex' ? .2 : 0); ch.rotation.y = -yaw * Math.PI / 180; ch.userData.setView(yaw);
    const wave = ramp(t, 5.5, 5.9) * (1 - ramp(t, 7.0, 7.4));
    ch.userData.pose({
      walk: walking ? ((t - start) * v / (150 / 400 / .6)) % 1 : null,
      raiseR: n === 'alex' ? wave * (128 + 14 * Math.sin(t * 11)) : 0,
      reach: n === 'alex' ? 50 * ramp(t, 9.9, GRAB) + 32 * ramp(t, GRAB + .35, GRAB + 1.2) : 0,
      blink: blinkAt(t, i + 1), expr: expressionAt(EXPR[n], t),
      talk: n === 'alex' ? talk(t, 5.6, 7.3) : n === 'maya' ? talk(t, 7.7, 9.3) : 0,
    });
  });
  cup.visible = t >= GRAB; onTable.visible = t < GRAB;
  const bg = g.createLinearGradient(0, 0, 0, ${H}); bg.addColorStop(0, '#8fa6b8'); bg.addColorStop(1, '#b9c4c9'); g.fillStyle = bg; g.fillRect(0, 0, ${W}, ${H});
  const floor = ${H} * (1 - (VH / 2 - 1.5) / VH); g.fillStyle = '#8b8078'; g.fillRect(0, floor - 14, ${W}, ${H});
  for (const ch of Object.values(who)) { const sx = ${W} / 2 + ch.position.x / (VH * 16 / 9) * ${W}; g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(sx, floor, 78, 13, 0, 0, Math.PI * 2); g.fill(); }
  r.render(scene, cam); g.drawImage(r.domElement, 0, 0);
  const text = LABEL.filter(l => t >= l[0]).at(-1)[1]; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#1b1024'; g.fillText(text, ${W} / 2, 50);
  return document.getElementById('c').toDataURL('image/jpeg', .93);
};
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
const browser = await puppeteer.launch({ executablePath: findChrome(), headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', e => console.log('HATA', e.message));
await page.setViewport({ width: W, height: H });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction('window.done', { timeout: 300000 });
const shot = async t => Buffer.from((await page.evaluate(t => window.frame(t), t)).split(',')[1], 'base64');
if (stills) {
  const files = [];
  for (const [i, t] of stills.entries()) { const f = `/tmp/still${i}.jpg`; fs.writeFileSync(f, await shot(t)); files.push('-i', f); }
  await new Promise(ok => spawn('ffmpeg', ['-y', '-loglevel', 'error', ...files, '-filter_complex', `vstack=inputs=${stills.length},scale=960:-1`, '-frames:v', '1', out]).on('close', ok));
} else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', out]);
  for (let i = 0; i < FPS * DUR; i++) { const buf = await shot(i / FPS); if (!ff.stdin.write(buf)) await new Promise(ok => ff.stdin.once('drain', ok)); }
  ff.stdin.end(); await new Promise(ok => ff.on('close', ok));
}
await browser.close(); server.close(); console.log(out);
