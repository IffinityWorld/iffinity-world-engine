import { randomUUID } from 'node:crypto';

export function addRevision(project, sceneId, description) {
  if (!project || !Array.isArray(project.revisions)) {
    throw new Error('Proje düzeltme listesi bulunamadı.');
  }

  if (!sceneId || !description?.trim()) {
    throw new Error('Sahne ve düzeltme açıklaması zorunlu.');
  }

  const revision = {
    id: randomUUID(),
    sceneId,
    description: description.trim(),
    status: 'pending',
    createdAt: new Date().toISOString(),
    completedAt: null
  };

  project.revisions.push(revision);
  project.review = project.review || { status: 'pending', approved: false, notes: [] };
  project.review.approved = false;
  project.review.status = 'changes_requested';

  return revision;
}

export function updateRevision(project, revisionId, status) {
  const allowed = ['pending', 'processing', 'completed'];

  if (!allowed.includes(status)) {
    throw new Error('Geçersiz düzeltme durumu.');
  }

  const revision = project?.revisions?.find(item => item.id === revisionId);

  if (!revision) {
    throw new Error('Düzeltme kaydı bulunamadı.');
  }

  revision.status = status;
  revision.completedAt = status === 'completed'
    ? new Date().toISOString()
    : null;

  return revision;
}

export function approveVideo(project, version) {
  const video = project?.videoVersions?.find(item => item.version === version);

  if (!video || video.status !== 'preview') {
    throw new Error('Onaylanabilir ön izleme videosu bulunamadı.');
  }

  const unfinished = project.revisions?.some(item => item.status !== 'completed');

  if (unfinished) {
    throw new Error('Tamamlanmamış düzeltmeler var.');
  }

  video.status = 'approved';
  video.approvedAt = new Date().toISOString();
  project.review = project.review || { status: 'pending', approved: false, notes: [] };
  project.review.status = 'approved';
  project.review.approved = true;

  return video;
}
