// autodirector.js : hikaye dosyasindan (story.json) ve ses zaman cizelgesinden otomatik sahneleme.
// Saf kurallar: ucretli model yok, ayni girdi ayni ciktiyi verir. Her CUMLE bir "vurus"tur.
const has = (s, re) => re.test(s);

/** mekan: once sahne tarifi, sonra anlatim. */
export function pickSet(scene) {
  const loc = String(scene.location || '').toLowerCase(), all = `${loc} ${scene.narration || ''}`.toLowerCase();
  const table = [['courtyard', /courtyard|neighbou?rhood|balcony/], ['factory', /factory|roof truss/], ['rooftop', /rooftop/], ['training', /training ground/],
    ['office', /office|contract/], ['media', /phone screens|social feed|headlines/], ['warehouse', /warehouse/], ['clinic', /medical|clinic|examination/],
    ['bridge', /bridge|guardrail|crossbeam|beam|cable/], ['home', /\bhome\b|pencil|paper cup|door handle/]];
  for (const text of [loc, all]) for (const [name, re] of table) if (re.test(text)) return name;
  return 'city';
}
export function pickMood(scene) {
  const s = `${scene.location || ''} ${scene.narration || ''}`.toLowerCase();
  if (/sunrise|dawn|morning/.test(String(scene.location).toLowerCase())) return 'dawn';
  if (/storm|lashed/.test(s)) return 'storm';
  if (/night|smoke/.test(s)) return 'night';
  if (/by morning|sunrise|warm morning/.test(s)) return 'dawn';
  if (/rain/.test(s)) return 'rain';
  if (/dusk|rooftop/.test(s)) return 'dusk';
  return 'day';
}

// sahnede hikaye geregi bulunan ek kisiler
const EXTRA_RULES = [['doctor', /doctor/], ['engineer', /engineer/], ['rescuer', /rescue (worker|crew)|rescue workers|teammates|emergency teams|the team/],
  ['director', /director|company|vantage response offered/], ['father', /father|rescued worker/], ['daughter', /daughter/], ['neighbor', /neighbou?r/]];
const CROWD_RE = /crowd|strangers|people|reporters|commuters|workers were|audience/;

export function pickCast(scene) {
  const text = `${scene.location || ''} ${scene.narration || ''}`.toLowerCase();
  const main = [...new Set(['alex', ...(scene.characters || [])])];
  if (/maya/.test(text) && !main.includes('maya')) main.push('maya');
  if (/\beli\b/.test(text) && !main.includes('eli')) main.push('eli');
  const extras = EXTRA_RULES.filter(([, re]) => re.test(text)).map(([n]) => n);
  return { main, extras, crowd: CROWD_RE.test(text) };
}

// ---- cumle kurallari ---------------------------------------------------------------------------------
const GESTURE = [['look', /own hand|in alex's fingers|fingertips|hands trembled|testing every movement/], ['flex', /ten times stronger/],
  ['stop', /declined|called for a pause|wait\b|stopped immediately|stop trying|shouted for him to stop/], ['lift', /lift(ed|ing)? |\blift\b|holding|held steady|hold steady|steady one|i am holding|slid a brace|carried/],
  ['reach', /caught|reached|eased|tried to open|move the glass|move the door|pull the car|returned? a fallen|helped a neighbor/], ['radio', /radio|count(ed)? |count down|relayed|signals/]];
const EXPR = [['shocked', /collapsed|twisted|snapped|shudder|bent anyway|shifted|child still inside|crushed/], ['worried', /frightened|hurting|trembled|blurred|smoke|blamed|hated|attention followed|dangerous|what it might cost/],
  ['strain', /lifted|held steady|caught|holding|heavier|push/], ['happy', /smiled|thanked|safely|meaningful|sunrise|ran to her father/],
  ['determined', /declined|plan|began|joined|training|measured|focus|attention, not force|trust/]];
const FACE_SHOT = /frightened|smiled|understood|listened|declined|hated|trembled|did not want|learned|knowing|realiz/;
const STRONG = /caught|lifted|collapsed|twisted|bent|snapped|crushed|heavier|shuddered/;
const PROPS = [['cup', /paper cup/], ['handle', /door handle/], ['glass', /glass|toolbox/], ['phone', /phone video|headlines|views|video/], ['screen', /demonstration footage|test vehicle/],
  ['contract', /contract|offered|offer /], ['car', /\bcar\b|jammed door|frame outward|door/], ['brace', /brace|support|beam|crossbeam|roof section|roof/], ['cable', /cable/], ['planter', /planter|flower/]];
const MENTION = { maya: /maya/, eli: /\beli\b|child|boy/, doctor: /doctor/, engineer: /engineer/, rescuer: /rescue|team|crew/, director: /director|company|vantage/, neighbor: /neighbou?r|she /, daughter: /daughter/, father: /father/ };

const first = (rules, s) => rules.find(([, re]) => re.test(s))?.[0] ?? null;

/** Bir cumlenin yonetimi. ctx: { cast, set, index (sahnedeki cumle no), who, prevShot } */
export function directLine(text, ctx) {
  const s = text.toLowerCase(), { cast, who = 'narrator' } = ctx;
  const speaker = who !== 'narrator' && cast.main.includes(who) ? who : null;
  const actorIds = [...cast.main, ...cast.extras];
  const other = actorIds.find(id => id !== 'alex' && MENTION[id] && has(s, MENTION[id]));
  const subject = speaker || (/^(maya|eli)\b/.exec(s)?.[1]) || (/^(the )?doctor/.test(s) ? 'doctor' : /^(the )?engineers?/.test(s) ? 'engineer' : /^its director|^a company/.test(s) ? 'director' : 'alex');
  const gesture = speaker && speaker !== 'alex' ? null : first(GESTURE, s);
  const expr = first(EXPR, s) || (speaker ? 'determined' : 'neutral');
  const props = PROPS.filter(([, re]) => re.test(s)).map(([n]) => n);
  const crowd = cast.crowd && CROWD_RE.test(s);
  let shot;
  if (gesture === 'look') shot = 'hands';
  else if (speaker) shot = 'speaker';
  else if (gesture === 'flex') shot = 'flex';
  else if (ctx.index === 0) shot = 'wide';
  else if (crowd) shot = 'crowd';
  else if (has(s, FACE_SHOT)) shot = 'face';
  else if (other) shot = 'two';
  else if (has(s, STRONG)) shot = 'low';
  else if (props.length) shot = 'prop';
  else shot = 'medium';
  if (shot === ctx.prevShot && !speaker) shot = { medium: 'face', two: 'medium', face: 'medium', prop: 'two', low: 'face', wide: 'medium', crowd: 'wide' }[shot] || 'medium';
  return { shot, subject: actorIds.includes(subject) ? subject : 'alex', other: other || null, gesture, expr, props, crowd, tight: has(s, STRONG) && gesture !== 'look' };
}

/** tum film: her sahne icin mekan/kadro, her satir icin vurus. lines: [{id, scene, who, start, end, text}] */
export function plan(story, lines) {
  const scenes = story.scenes.map((sc, i) => ({ i, id: sc.id, set: pickSet(sc), mood: pickMood(sc), cast: pickCast(sc), beats: [] }));
  // kalabalik yalniz acik mekanlarda; kopru hikayesi surerken araba kurtarma kopruden cikmaz
  for (const [i, sc] of scenes.entries()) {
    const prev = scenes[i - 1];
    if (prev?.set === 'bridge' && sc.set === 'city' && /rescue|\bcar\b/i.test(JSON.stringify(story.scenes[i]))) { sc.set = 'bridge'; sc.mood = prev.mood === 'storm' ? 'rain' : prev.mood; }
    if (prev?.set === 'factory' && sc.set === 'bridge' && /roof|smoke/i.test(JSON.stringify(story.scenes[i]))) { sc.set = 'factory'; sc.mood = prev.mood; }
    if (['home', 'clinic', 'warehouse', 'office', 'training', 'courtyard'].includes(sc.set)) sc.cast.crowd = false;
  }
  for (const l of lines) {
    const sc = scenes[l.scene], prev = sc.beats.at(-1);
    sc.beats.push({ ...l, ...directLine(l.text, { cast: sc.cast, set: sc.set, index: sc.beats.length, who: l.who, prevShot: prev?.shot }) });
  }
  let t = 0;
  for (const [i, sc] of scenes.entries()) {
    sc.start = t; const next = scenes[i + 1]?.beats[0];
    sc.end = next ? next.start - .5 : (sc.beats.at(-1)?.end ?? t) + 2.5; t = sc.end;
  }
  return scenes;
}
