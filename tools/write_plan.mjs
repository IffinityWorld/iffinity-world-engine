// Konu -> plan.json.
//   node tools/write_plan.mjs "What if you never needed sleep?" --name=no-sleep --minutes=8 --print   (ucretsiz: istemi yazdirir, sohbete yapistirilir)
//   ... --paid   (Anthropic API'yi cagirir; UCRETLIDIR, ANTHROPIC_API_KEY .env icinde olmali)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buildPlanPrompt } from '../app/providers/plan-prompt.js';
import { parseJson } from '../app/providers/generate-json.js';
import { validatePlan } from '../engine/src/plan-rules.js';

const topic = process.argv[2], opt = Object.fromEntries(process.argv.slice(3).map(a => a.replace(/^--/, '').split('=')));
if (!topic || topic.startsWith('--')) throw new Error('Kullanim: node tools/write_plan.mjs "<konu>" --name=<ad> [--minutes=8] --print | --paid');
const minutes = Number(opt.minutes || 1);
if (!('paid' in opt)) { console.log(buildPlanPrompt(topic, { minutes })); process.exit(0); }

if (!/^[a-z0-9-]+$/.test(opt.name || '')) throw new Error('--name=kucuk-harf-ve-tire gerekli');
for (const file of ['.env', 'app/.env']) if (fs.existsSync(file)) process.loadEnvFile(file);
const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error('ANTHROPIC_API_KEY yok');

let errors = [];
for (let attempt = 1; attempt <= 2; attempt++) {                 // en fazla 2 ucretli cagri
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 32000, messages: [{ role: 'user', content: buildPlanPrompt(topic, { minutes, errors }) }] }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  console.log('harcanan jeton:', data.usage?.input_tokens, '+', data.usage?.output_tokens);
  const plan = parseJson(data.content.filter(c => c.type === 'text').map(c => c.text).join(''));
  errors = validatePlan(plan);
  if (!errors.length) {
    const dir = `stories/${opt.name}`; fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/plan.json`, JSON.stringify(plan, null, 1));
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['tools/new_story.py', opt.name, `${dir}/plan.json`], { stdio: 'inherit' });
    process.exit(0);
  }
  console.log('kurallara uymayan:', errors);
}
throw new Error('Plan 2 denemede kurallara uymadi');
