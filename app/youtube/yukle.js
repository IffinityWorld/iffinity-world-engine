// Onaylanmis videoyu YouTube'a GIZLI (private) yukler; baslik, aciklama, etiket ve altyazi ile.
// Kimlik: app/.env -> YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET; izin jetonu: app/data/youtube-token.json
// (node tools/youtube_auth.mjs ile bir kez alinir). Diger tum ayarlar YouTube Studio'da elle yapilir.
import fs from 'node:fs';

export const TOKEN_FILE = new URL('../data/youtube-token.json', import.meta.url);

async function accessToken() {
  if (!process.env.YOUTUBE_CLIENT_ID || !fs.existsSync(TOKEN_FILE)) throw new Error('YouTube bağlantısı kurulmamış: önce "node tools/youtube_auth.mjs" çalıştırın.');
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({
    client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET,
    refresh_token: JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')).refresh_token, grant_type: 'refresh_token' }) });
  if (!res.ok) throw new Error(`YouTube izni yenilenemedi (${res.status}). tools/youtube_auth.mjs ile yeniden bağlanın.`);
  return (await res.json()).access_token;
}

export async function uploadPrivate({ video, title, description, tags, srt }) {
  const auth = { Authorization: `Bearer ${await accessToken()}` };
  const size = fs.statSync(video).size;
  const start = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', headers: { ...auth, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(size), 'x-upload-content-type': 'video/mp4' },
    body: JSON.stringify({ snippet: { title, description, tags, categoryId: '24', defaultLanguage: 'en' }, status: { privacyStatus: 'private' } }) });
  if (!start.ok) throw new Error(`YouTube yükleme başlatılamadı (${start.status}): ${(await start.text()).slice(0, 300)}`);
  const put = await fetch(start.headers.get('location'), { method: 'PUT', headers: { ...auth, 'content-length': String(size), 'content-type': 'video/mp4' }, body: fs.createReadStream(video), duplex: 'half' });
  if (!put.ok) throw new Error(`YouTube yükleme hatası (${put.status}): ${(await put.text()).slice(0, 300)}`);
  const id = (await put.json()).id;
  let captions = 'yok';
  if (srt) {
    const b = 'iffinity-boundary';
    const body = `--${b}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ snippet: { videoId: id, language: 'en', name: 'English' } })}\r\n--${b}\r\ncontent-type: application/octet-stream\r\n\r\n${srt}\r\n--${b}--`;
    const cap = await fetch('https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet', { method: 'POST', headers: { ...auth, 'content-type': `multipart/related; boundary=${b}` }, body });
    captions = cap.ok ? 'yüklendi' : `yüklenemedi (${cap.status})`;
  }
  return { id, url: `https://studio.youtube.com/video/${id}/edit`, captions };
}
