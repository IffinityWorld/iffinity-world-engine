// YouTube iznini BIR KEZ alir.  app/.env icine YOUTUBE_CLIENT_ID ve YOUTUBE_CLIENT_SECRET (Google Cloud ->
// OAuth istemcisi, tur: "Desktop app", YouTube Data API v3 acik) yazin, sonra:  node tools/youtube_auth.mjs
import fs from 'node:fs';
import readline from 'node:readline/promises';
import { TOKEN_FILE } from '../app/youtube/yukle.js';

if (fs.existsSync('app/.env')) process.loadEnvFile('app/.env');
const id = process.env.YOUTUBE_CLIENT_ID, secret = process.env.YOUTUBE_CLIENT_SECRET;
if (!id || !secret) throw new Error('app/.env icinde YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET yok');
const redirect = 'http://127.0.0.1:8765';
console.log('\n1) Bu adresi tarayicida acip kanal hesabinizla izin verin:\n\nhttps://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', access_type: 'offline', prompt: 'consent',
  scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl' }));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const pasted = await rl.question('\n2) Acilmayan 127.0.0.1 sayfasinin ADRESINI komple kopyalayip buraya yapistirin:\n'); rl.close();
const code = new URL(pasted.trim()).searchParams.get('code');
const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, code, redirect_uri: redirect, grant_type: 'authorization_code' }) });
const data = await res.json();
if (!data.refresh_token) throw new Error('Jeton alinamadi: ' + JSON.stringify(data));
fs.mkdirSync(new URL('.', TOKEN_FILE), { recursive: true });
fs.writeFileSync(TOKEN_FILE, JSON.stringify({ refresh_token: data.refresh_token }), { mode: 0o600 });
console.log('Tamam: YouTube baglantisi kuruldu.');
