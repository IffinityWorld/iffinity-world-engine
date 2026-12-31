import { generateText, generateTextWithUsage } from './generate.js';

export function parseJson(response) {
  const cleaned = response.trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start < 0 || end < start) {
    throw new Error('Yapay zekâ geçerli JSON üretmedi.');
  }

  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error('Yapay zekâ yanıtındaki JSON okunamadı.');
  }
}

export async function generateJson(prompt) {
  return parseJson(await generateText(prompt));
}

export async function generateJsonWithUsage(prompt) {
  const result = await generateTextWithUsage(prompt);
  return {
    data: parseJson(result.text),
    usage: result.usage
  };
}
