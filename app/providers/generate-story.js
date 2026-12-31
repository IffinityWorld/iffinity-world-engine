import { generateJsonWithUsage } from './generate-json.js';
import { buildStoryPrompt } from './story-prompt.js';
import { validateStory } from '../core/validate-story.js';
import { inspectStoryQuality } from '../core/story-quality.js';

const MAX_ATTEMPTS = 2;

function inspectCompleteStory(story, topic) {
  const validation = validateStory(story);
  const quality = inspectStoryQuality(story);
  const actualTopic = typeof story?.project?.topic === 'string' ? story.project.topic.trim() : '';
  const topicMatches = typeof topic !== 'string' || actualTopic === topic.trim();
  const checks = [
    { id: 'schema', label: 'Senaryo şeması', passed: validation.valid, detail: validation.valid ? 'Gerekli alanlar ve referanslar geçerli.' : validation.errors.join(' ') },
    { id: 'topic', label: 'Konu eşleşmesi', passed: topicMatches, detail: topicMatches ? 'Üretilen proje kullanıcının konusunu koruyor.' : 'project.topic, kullanıcının girdiği konuyla aynı olmalı.' },
    ...quality.checks
  ];
  const errors = [
    ...validation.errors.map(error => `Şema: ${error}`),
    ...(!topicMatches ? ['Konu eşleşmesi: project.topic, kullanıcının girdiği konuyla aynı olmalı.'] : []),
    ...quality.errors
  ];
  return {
    ...quality,
    passed: errors.length === 0,
    checks,
    summary: errors.length ? `${errors.length} yapısal/kalite kontrolü başarısız.` : quality.summary,
    errors
  };
}

function addUsage(left, right) {
  if (!left) return right ?? null;
  if (!right) return left;
  const sum = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? a + b : null;
  return {
    inputTokens: sum(left.inputTokens, right.inputTokens),
    outputTokens: sum(left.outputTokens, right.outputTokens),
    totalTokens: sum(left.totalTokens, right.totalTokens),
    raw: [left.raw, right.raw].filter(Boolean)
  };
}

export function validateGeneratedStory(story, topic) {
  const qualityReport = inspectCompleteStory(story, topic);
  if (!qualityReport.passed) {
    const error = new Error('Hikâye kalite kontrolünden geçmedi:\n' + qualityReport.errors.join('\n'));
    error.qualityReport = qualityReport;
    throw error;
  }
  return { story, qualityReport };
}

const REVIEW_DIMENSIONS = [
  ['opening', 'Opening hook'],
  ['causality', 'Cause and effect'],
  ['continuity', 'Character continuity and motivation'],
  ['dialogue', 'Natural dialogue'],
  ['pacing', 'Pacing and scene purpose'],
  ['repetition', 'Repetition and logic'],
  ['ending', 'Story-specific ending']
];


export function reviewImportedStoryQuality(story, topic, editorialReview) {
  const structural = inspectCompleteStory(story, topic);
  const dimensions = [
    ['opening', 'Opening hook'],
    ['causality', 'Cause and effect'],
    ['continuity', 'Character continuity and motivation'],
    ['dialogue', 'Natural dialogue'],
    ['pacing', 'Pacing and scene purpose'],
    ['repetition', 'Repetition and logic'],
    ['ending', 'Story-specific ending']
  ];

  const supplied = Array.isArray(editorialReview?.checks)
    ? editorialReview.checks
    : [];
  const byId = new Map();
  const duplicateIds = new Set();

  for (const item of supplied) {
    if (byId.has(item?.id)) duplicateIds.add(item.id);
    else byId.set(item?.id, item);
  }

  const editorialChecks = dimensions.map(([id, label]) => {
    const item = byId.get(id);
    const valid = !duplicateIds.has(id) &&
      Number.isInteger(item?.score) &&
      item.score >= 1 && item.score <= 5 &&
      typeof item.passed === 'boolean' &&
      typeof item.reason === 'string' &&
      item.reason.trim().length >= 8;

    return {
      id: `editor-${id}`,
      label,
      score: valid ? item.score : 0,
      passed: Boolean(valid && item.passed && item.score >= 4),
      detail: valid
        ? `${item.score}/5 · ${item.reason.trim()}`
        : 'ChatGPT editoryal değerlendirmesi eksik veya geçersiz.'
    };
  });

  const unknownIds = supplied
    .map(item => item?.id)
    .filter(id => !dimensions.some(([expected]) => expected === id));

  const editorialErrors = editorialChecks
    .filter(check => !check.passed)
    .map(check => `${check.label}: ${check.detail}`);

  if (unknownIds.length) {
    editorialErrors.push(`Bilinmeyen editoryal kontrol kimliği: ${unknownIds.join(', ')}`);
  }

  const checks = [...structural.checks, ...editorialChecks];
  const errors = [...structural.errors, ...editorialErrors];

  return {
    ...structural,
    checks,
    passed: errors.length === 0,
    summary: errors.length
      ? `${errors.length} yapısal/kalite kontrolü başarısız.`
      : '10 yapısal ve otomatik kontrol ile 7 ChatGPT editoryal kontrolü geçti.',
    errors,
    editorialReview: {
      source: 'ChatGPT',
      revisionInstructions: String(editorialReview?.revisionInstructions || '').slice(0, 4000)
    }
  };
}

function buildReviewPrompt(story) {
  return `Act as a strict screenplay editor. Review this complete English-language story. Do not rewrite it. Judge whether the opening creates immediate curiosity, events follow clear cause and effect, character motives remain consistent, dialogue sounds distinct and conversational, scenes have purposeful pacing, the plot avoids repeated beats and logic gaps, and the ending follows from the story and is memorable.\n\nReturn JSON only in this exact shape. Every dimension must score 1–5. A dimension passes only at 4 or 5. Be concise but cite a concrete reason.\n{ "checks": [ { "id": "opening", "score": 4, "passed": true, "reason": "..." }, { "id": "causality", "score": 4, "passed": true, "reason": "..." }, { "id": "continuity", "score": 4, "passed": true, "reason": "..." }, { "id": "dialogue", "score": 4, "passed": true, "reason": "..." }, { "id": "pacing", "score": 4, "passed": true, "reason": "..." }, { "id": "repetition", "score": 4, "passed": true, "reason": "..." }, { "id": "ending", "score": 4, "passed": true, "reason": "..." } ], "revisionInstructions": "..." }\n\nSTORY JSON\n${JSON.stringify(story)}`;
}

async function reviewStory(story) {
  const result = await generateJsonWithUsage(buildReviewPrompt(story));
  const byId = new Map((Array.isArray(result.data?.checks) ? result.data.checks : []).map(check => [check?.id, check]));
  const checks = REVIEW_DIMENSIONS.map(([id, label]) => {
    const check = byId.get(id);
    const valid = Number.isInteger(check?.score) && check.score >= 1 && check.score <= 5 && typeof check?.passed === 'boolean' && typeof check?.reason === 'string' && check.reason.trim();
    return {
      id: `editor-${id}`,
      label,
      score: valid ? check.score : 0,
      passed: Boolean(valid && check.passed && check.score >= 4),
      detail: valid ? `${check.score}/5 · ${check.reason.trim()}` : 'Yerel senaryo eleştirisi bu ölçüt için geçerli bir değerlendirme vermedi.'
    };
  });
  const errors = checks.filter(check => !check.passed).map(check => `${check.label}: ${check.detail}`);
  const report = {
    passed: errors.length === 0,
    checks,
    summary: errors.length ? `${errors.length} editoryal kalite ölçütü geçmedi.` : 'Yapısal kontroller ve yerel editoryal inceleme geçti.',
    errors,
    revisionInstructions: String(result.data?.revisionInstructions || '').slice(0, 4000)
  };
  return { report, usage: result.usage };
}

export async function reviewStoryQuality(story, topic) {
  const structural = inspectCompleteStory(story, topic);
  if (!structural.passed) return { qualityReport: structural, usage: null };
  try {
    const reviewed = await reviewStory(story);
    return {
      qualityReport: {
        ...structural,
        checks: [...structural.checks, ...reviewed.report.checks],
        passed: reviewed.report.passed,
        summary: reviewed.report.summary,
        errors: reviewed.report.errors,
        revisionInstructions: reviewed.report.revisionInstructions
      },
      usage: reviewed.usage
    };
  } catch (error) {
    const failedCheck = {
      id: 'editor-review-service', label: 'Yerel editoryal inceleme', score: 0, passed: false,
      detail: `İnceleme tamamlanamadı: ${error.message}`
    };
    return {
      qualityReport: {
        ...structural,
        checks: [...structural.checks, failedCheck],
        passed: false,
        summary: 'Yerel editoryal inceleme tamamlanmadı; kullanıcı onayı kapalı.',
        errors: [failedCheck.detail]
      },
      usage: error.usage ?? null
    };
  }
}

export async function generateStory(topic) {
  return (await generateStoryWithUsage(topic)).story;
}

export async function generateStoryWithUsage(topic, { maxAttempts = MAX_ATTEMPTS } = {}) {
  const cleanTopic = String(topic || '').trim();
  if (cleanTopic.length < 10 || cleanTopic.length > 5000) {
    throw new Error('Hikâye konusu 10–5.000 karakter arasında olmalı.');
  }

  let feedback = [];
  let usage = null;
  let lastError;
  let lastDraft = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const result = await generateJsonWithUsage(buildStoryPrompt(cleanTopic, feedback));
    usage = addUsage(usage, result.usage);
    lastDraft = result.data;
    try {
      const validated = validateGeneratedStory(result.data, cleanTopic);
      const reviewed = await reviewStoryQuality(validated.story, cleanTopic);
      usage = addUsage(usage, reviewed.usage);
      const qualityReport = reviewed.qualityReport;
      if (!qualityReport.passed) {
        const error = new Error('Hikâye editoryal kalite kontrolünden geçmedi:\n' + qualityReport.errors.join('\n'));
        error.qualityReport = qualityReport;
        throw error;
      }
      return { story: validated.story, qualityReport, usage, attempts: attempt + 1 };
    } catch (error) {
      lastError = error;
      feedback = [
        ...(error.qualityReport?.errors || [error.message]),
        error.qualityReport?.revisionInstructions ? `Editor revision instructions: ${error.qualityReport.revisionInstructions}` : ''
      ].filter(Boolean);
    }
  }

  lastError.usage = usage;
  lastError.storyDraft = lastDraft;
  lastError.attempts = maxAttempts;
  throw lastError;
}
