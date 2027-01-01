// Sahne kodu yok: her sey plan.json'dan gelir (bkz. CEKIM_PLANI.md).
import { makeShow } from '/engine/src/show.js';

const meta = await (await fetch('/stories/you-10x/timeline.json')).json();
export const DUR = meta.dur, FPS = 24, NAME = 'you-10x', LENS = 30, CUES = [], LINES = meta.lines.map(l => [l.id, l.start]);
let show;
export async function setup(ctx) { show = await makeShow(ctx, 'you-10x'); CUES.length = 0; CUES.push(...show.CUES); }
export const frame = (t, ctx) => show.frame(t, ctx);
export const overlay = (...a) => show.overlay(...a);
