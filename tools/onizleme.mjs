// Yayin sayfasinin salt okunur, tek basina acilan kopyasi:  node tools/onizleme.mjs <ad> <klasor>
import fs from 'node:fs';
import path from 'node:path';
import { storyData } from '../app/youtube/routes.js';
const [name, out] = process.argv.slice(2), data = storyData(name);
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(`stories/${name}/karakter-3b.jpg`, path.join(out, 'karakter-3b.jpg'));
const embed = JSON.stringify({ ...data, gorsel: 'karakter-3b.jpg' }).replace(/</g, '\\u003c');
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync('app/public/yayin.html', 'utf8').replace('<script>', () => `<script>window.YAYIN=${embed};</script>\n<script>`));
