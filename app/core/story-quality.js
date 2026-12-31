const words = text => String(text || '').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
const normalized = text => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const numberWords = /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|twice|double)\b/i;

function result(id, label, passed, detail) {
  return { id, label, passed, detail };
}

export function inspectStoryQuality(story) {
  const scenes = Array.isArray(story?.scenes) ? story.scenes : [];
  const lines = Array.isArray(story?.voiceLines) ? story.voiceLines : [];
  const characters = Array.isArray(story?.characters) ? story.characters : [];
  const spokenWords = lines.reduce((sum, line) => sum + words(line?.text).length, 0);
  const scriptWords = words(story?.story?.script).length;
  const firstMinute = lines.filter(line => Number(line?.start) < 60);
  const ids = new Set(characters.map(character => character?.id));
  const dialogue = lines.filter(line => line?.speaker && line.speaker !== 'narrator');
  const lead = characters.find(character => character?.id === 'character_001');
  const support = characters.find(character => character?.id === 'character_002');
  const leadAppearance = JSON.stringify(lead?.appearance || {}).toUpperCase();
  const supportAppearance = JSON.stringify(support?.appearance || {}).toUpperCase();
  const normalizedLines = lines.map(line => normalized(line?.text)).filter(Boolean);
  const duplicateLines = normalizedLines.length - new Set(normalizedLines).size;
  const normalizedTitles = scenes.map(scene => normalized(scene?.title)).filter(Boolean);
  const duplicateTitles = normalizedTitles.length - new Set(normalizedTitles).size;
  const sceneDurations = scenes.map(scene => Number(scene?.duration)).filter(Number.isFinite);
  const durationSum = sceneDurations.reduce((sum, value) => sum + value, 0);
  const firstMinuteText = firstMinute.map(line => line.text).join(' ');
  const checks = [
    result('opening', 'Açılış ve merak',
      words(story?.story?.hook).length >= 10 && words(story?.story?.hook).length <= 55 &&
      lines.length > 0 && Number(lines[0]?.start) <= 8 &&
      firstMinute.some(line => line.speaker !== 'narrator') &&
      (/\?/.test(firstMinuteText) || /\?/.test(story?.story?.hook)),
      'Hook 10–55 kelime olmalı; ilk konuşma 8 saniye içinde başlamalı; ilk dakikada tanık diyaloğu ve dramatik soru bulunmalı.'),
    result('evidence', 'Tanık ve kanıt',
      firstMinute.some(line => line.speaker !== 'narrator') && numberWords.test(firstMinuteText),
      'İlk dakikada tanık tepkisi ve somut bir sayı/ölçü/karşılaştırma aranır.'),
    result('plot', 'Örgü ve senaryo kapsamı',
      scenes.length >= 18 && scenes.length <= 40 && scriptWords >= 800 && spokenWords >= 800 &&
      words(story?.story?.synopsis).length >= 45,
      `18–40 sahne, en az 800 senaryo ve 800 sesli kelime, en az 45 kelimelik özet aranır (sahneler ${scenes.length}, senaryo ${scriptWords}, ses ${spokenWords}).`),
    result('continuity', 'Karakter devamlılığı',
      characters.length >= 2 &&
      characters.every(character => character?.id && character?.name && character?.role && character?.appearance && typeof character.appearance === 'object') &&
      ids.size === characters.length &&
      lines.every(line => line?.speaker === 'narrator' || ids.has(line?.speaker)) &&
      scenes.every(scene => Array.isArray(scene?.characters) && scene.characters.every(id => ids.has(id))),
      'Ana/yan karakter paletleri, motivasyon/geçmiş, sahne referansları ve konuşmacı kimlikleri tanımlı karakterlerle tutarlı olmalı.'),
    result('dialogue', 'Diyalog çeşitliliği',
      dialogue.length >= 6 && new Set(dialogue.map(line => line.speaker)).size >= 2 && duplicateLines === 0,
      `En az 6 karakter repliği, en az 2 konuşan karakter ve yinelenmeyen satırlar aranır (replik ${dialogue.length}, tekrar ${duplicateLines}). Bu otomatik kontrol doğallığı kesin olarak ölçemez.`),
    result('timing', 'Sahne ve konuşma süreleri',
      durationSum === Number(story?.project?.duration) && durationSum >= 720 && durationSum <= 1080 &&
      sceneDurations.length === scenes.length && new Set(sceneDurations).size >= 4 &&
      spokenWords / Math.max(1, durationSum) >= 0.85 && spokenWords / Math.max(1, durationSum) <= 1.8 &&
      lines.every(line => {
        const sceneIndex = scenes.findIndex(scene => scene.id === line.sceneId);
        if (sceneIndex < 0) return false;
        const sceneStart = scenes.slice(0, sceneIndex).reduce((sum, scene) => sum + Number(scene.duration || 0), 0);
        return Number(line.start) >= sceneStart && Number(line.end) <= sceneStart + Number(scenes[sceneIndex].duration);
      }),
      `Toplam ${durationSum} sn / hedef ${story?.project?.duration} sn; süreler 720–1080 sn, değişken ve satırlar kendi sahnelerinin içinde olmalı. Ses yoğunluğu ${durationSum ? (spokenWords / durationSum).toFixed(2) : '0'} kelime/sn.`),
    result('repetition', 'Tekrar kontrolü', duplicateTitles === 0 && duplicateLines === 0,
      `Tekrarlanan sahne başlığı ${duplicateTitles}, tekrarlanan replik ${duplicateLines}.`),
    result('ending', 'Final',
      words(story?.story?.ending).length >= 25 && words(scenes.at(-1)?.narration).length >= 25 &&
      (scenes.at(-1)?.actions?.length || 0) > 0,
      'Final açıklaması ve son sahnenin anlatımı/eylemi yeterli uzunlukta olmalı.')
  ];

  const failures = checks.filter(check => !check.passed);
  return {
    passed: failures.length === 0,
    checks,
    summary: failures.length ? `${failures.length} kalite kontrolü başarısız.` : 'Yapısal ve sezgisel kalite kontrolleri geçti.',
    errors: failures.map(check => `${check.label}: ${check.detail}`),
    metrics: { sceneCount: scenes.length, characterCount: characters.length, spokenWords, screenplayWords: scriptWords, duration: durationSum }
  };
}
