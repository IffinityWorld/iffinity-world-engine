// Stüdyo "Yayın" sayfasi: senaryo/gorsel/video onayi, YouTube paketi ve gizli yukleme.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildPackage, buildSrt } from './paket.js';
import { uploadPrivate } from './yukle.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const STORIES = path.join(ROOT, 'stories');
const read = (f, d = null) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;
const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
// onay, onaylanan dosyanin parmak iziyle saklanir: dosya degisirse onay duser
const FILES = { metin: 'senaryo.txt', gorsel: 'karakter-3b.jpg', video: 'out/final.mp4' };
const hash = f => fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16) : null;

export function storyData(name) {
  const dir = path.join(STORIES, name);
  const script = read(path.join(dir, 'senaryo.json')), meta = read(path.join(dir, 'youtube.json'));
  if (!script || !meta) return null;
  const saved = read(path.join(dir, 'onay.json'), {});
  const approvals = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, { hazir: !!hash(path.join(dir, f)), onayli: !!saved[k] && saved[k] === hash(path.join(dir, f)) }]));
  const paket = buildPackage(script, meta);
  if (!approvals.video.hazir) paket.warnings.unshift('Zaman damgaları tahminidir; video üretilince gerçek sürelerle güncellenir.');
  return { name, script, meta, paket, approvals };
}

export async function handleYayin(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/yayin') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(ROOT, 'app/public/yayin.html'))); return true;
  }
  if (!pathname.startsWith('/api/yayin')) return false;
  if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== (req.headers['x-forwarded-host'] || req.headers.host)) { json(res, 403, { error: 'Yabancı kaynaktan istek reddedildi.' }); return true; }
  if (pathname === '/api/yayin') { json(res, 200, fs.readdirSync(STORIES).filter(n => storyData(n))); return true; }
  const [, , , name, action] = pathname.split('/');
  const data = /^[a-z0-9-]+$/.test(name || '') && storyData(name);
  if (!data) { json(res, 404, { error: 'Hikâye bulunamadı.' }); return true; }
  const dir = path.join(STORIES, name);
  if (req.method === 'GET' && !action) json(res, 200, data);
  else if (req.method === 'GET' && (action === 'gorsel' || action === 'video')) {
    const f = path.join(dir, FILES[action]);
    if (!fs.existsSync(f)) { json(res, 404, { error: 'Henüz yok.' }); return true; }
    res.writeHead(200, { 'Content-Type': action === 'video' ? 'video/mp4' : 'image/jpeg', 'Content-Length': fs.statSync(f).size }); fs.createReadStream(f).pipe(res);
  } else if (req.method === 'GET' && action === 'altyazi') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.srt"` }); res.end(buildSrt(data.script, read(path.join(dir, 'timeline.json'))));
  } else if (req.method === 'POST') {
    let raw = ''; for await (const c of req) { raw += c; if (raw.length > 20000) break; }
    const body = raw ? JSON.parse(raw) : {};
    if (action === 'onay' && FILES[body.adim]) {
      const h = hash(path.join(dir, FILES[body.adim]));
      if (!h) { json(res, 409, { error: 'Onaylanacak dosya henüz yok.' }); return true; }
      fs.writeFileSync(path.join(dir, 'onay.json'), JSON.stringify({ ...read(path.join(dir, 'onay.json'), {}), [body.adim]: h }));
      json(res, 200, storyData(name));
    } else if (action === 'baglanti') {
      const meta = data.meta;
      meta.playlist.url = String(body.playlist || '').trim(); meta.nextVideo.url = String(body.video || '').trim();
      fs.writeFileSync(path.join(dir, 'youtube.json'), JSON.stringify(meta, null, 1)); json(res, 200, storyData(name));
    } else if (action === 'yukle') {
      const missing = Object.entries(data.approvals).filter(([, a]) => !a.onayli).map(([k]) => k);
      if (missing.length) { json(res, 409, { error: 'Önce onay verin: ' + missing.join(', ') }); return true; }
      if (read(path.join(dir, 'yuklendi.json'))?.video === hash(path.join(dir, FILES.video))) { json(res, 409, { error: 'Bu video zaten yüklendi.' }); return true; }
      try {
        const out = await uploadPrivate({ video: path.join(dir, FILES.video), ...data.paket, srt: buildSrt(data.script, read(path.join(dir, 'timeline.json'))) });
        fs.writeFileSync(path.join(dir, 'yuklendi.json'), JSON.stringify({ ...out, video: hash(path.join(dir, FILES.video)) })); json(res, 200, out);
      } catch (e) { json(res, 502, { error: e.message }); }
    } else json(res, 400, { error: 'Geçersiz istek.' });
  } else json(res, 404, { error: 'Not found' });
  return true;
}
