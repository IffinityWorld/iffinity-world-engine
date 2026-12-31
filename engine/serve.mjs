// serve.mjs — tiny static server rooted at the repo (ES modules do not load over file://).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { getBackground, getBackgroundLibrary } from './src/background-service.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
export function startServer(port = 0) {
  return new Promise(res => {
    const server = http.createServer(async (req, rsp) => {
      const pathname = new URL(req.url, 'http://x').pathname;
      if (req.method === 'GET' && pathname === '/api/backgrounds') {
        try {
          const backgrounds = await getBackgroundLibrary();
          rsp.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          rsp.end(JSON.stringify({ backgrounds }));
        } catch (error) {
          rsp.writeHead(500, { 'Content-Type': 'application/json' });
          rsp.end(JSON.stringify({ error: error.message }));
        }
        return;
      }
      const match = pathname.match(/^\/api\/backgrounds\/([a-z0-9][a-z0-9-]{1,63})$/);
      if (req.method === 'GET' && match) {
        try {
          const background = await getBackground(match[1]);
          rsp.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          rsp.end(JSON.stringify({ background }));
        } catch (error) {
          rsp.writeHead(404, { 'Content-Type': 'application/json' });
          rsp.end(JSON.stringify({ error: 'Background not found' }));
        }
        return;
      }
      const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(p).pipe(rsp);
    });
    server.listen(port, '127.0.0.1', () => res({ server, port: server.address().port }));
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { port } = await startServer(+process.argv[2] || 8123);
  console.log(`http://127.0.0.1:${port}/engine/index.html?story=uykusuz`);
}
