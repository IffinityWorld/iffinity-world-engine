// Senaryo + cekim plani istemi. Kurallar tek yerden gelir: CEKIM_PLANI.md ve engine/src/plan-rules.js.
import fs from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');

export function buildPlanPrompt(topic, { minutes = 1, errors = [] } = {}) {
  return [
    'You write the script AND the shot plan for the "Iffinity World" What-If video channel.',
    `Topic: ${topic}`,
    `Target length: about ${minutes} minute(s). Roughly ${Math.round(minutes * 27)} beats.`,
    'Follow every rule below exactly (the document is in Turkish; the video text must be English).',
    read('CEKIM_PLANI.md'),
    'A finished, valid example of plan.json:',
    read('stories/you-10x/plan.json'),
    errors.length ? `Your previous plan broke these rules, fix them:\n${errors.join('\n')}` : '',
    'Reply with the plan.json object only. No explanations.',
  ].join('\n\n');
}
