import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../server.mjs', import.meta.url);
let source = await readFile(file, 'utf8');

if (!source.includes("import { addRevision, updateRevision, approveVideo }")) {
  const anchor = "import { validateStory } from './core/validate-story.js';";
  if (!source.includes(anchor)) throw new Error('Sunucu import bölümü bulunamadı.');

  source = source.replace(
    anchor,
    anchor + "\nimport { addRevision, updateRevision, approveVideo } from './core/revision-manager.js';"
  );
}

const jobAnchor = `        story,
        createdAt: new Date().toISOString()`;

if (source.includes(jobAnchor)) {
  source = source.replace(jobAnchor, `        story,
        revisions: [],
        review: { status: 'pending', approved: false, notes: [] },
        videoVersions: [],
        createdAt: new Date().toISOString()`);
}

const routeAnchor = "  if (req.method === 'GET' && pathname.startsWith('/api/projects/')) {";

if (!source.includes("pathname.match(/^\\/api\\/projects\\/([^/]+)\\/revisions$/)")) {
  if (!source.includes(routeAnchor)) throw new Error('Proje API bölümü bulunamadı.');

  const routes = `
  // Sahneye düzeltme ekle
  const revisionCreateMatch = pathname.match(/^\\/api\\/projects\\/([^/]+)\\/revisions$/);
  if (req.method === 'POST' && revisionCreateMatch) {
    try {
      const job = jobs.get(revisionCreateMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const body = await readBody(req);
      const sceneExists = job.story?.scenes?.some(scene => scene.id === body.sceneId);
      if (!sceneExists) return send(res, 404, { error: 'Sahne bulunamadı.' });

      const revision = addRevision(job, body.sceneId, body.description);
      await saveJobs();
      return send(res, 201, { message: 'Düzeltme kaydedildi.', revision, review: job.review });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  // Düzeltme durumunu güncelle
  const revisionUpdateMatch = pathname.match(/^\\/api\\/projects\\/([^/]+)\\/revisions\\/([^/]+)$/);
  if (req.method === 'PATCH' && revisionUpdateMatch) {
    try {
      const job = jobs.get(revisionUpdateMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const body = await readBody(req);
      const revision = updateRevision(job, revisionUpdateMatch[2], body.status);
      await saveJobs();
      return send(res, 200, { message: 'Düzeltme durumu güncellendi.', revision });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

  // Ön izleme videosunu onayla
  const approvalMatch = pathname.match(/^\\/api\\/projects\\/([^/]+)\\/approve$/);
  if (req.method === 'POST' && approvalMatch) {
    try {
      const job = jobs.get(approvalMatch[1]);
      if (!job) return send(res, 404, { error: 'Proje bulunamadı.' });

      const body = await readBody(req);
      const video = approveVideo(job, body.version);
      await saveJobs();
      return send(res, 200, { message: 'Video onaylandı.', video });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
  }

`;
  source = source.replace(routeAnchor, routes + routeAnchor);
}

await writeFile(file, source);
console.log('Sunucu API güncellemesi tamamlandı.');
