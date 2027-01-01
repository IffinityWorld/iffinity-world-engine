// Tum hikaye otomatik sahnelenir: engine/src/autodirector.js + film.js. Bu dosyada sahne kodu yoktur.
import { makeFilm } from '/engine/src/film.js';

const meta = await (await fetch('/stories/ten-times/timeline.json')).json();
export const DUR = meta.dur, FPS = 24, NAME = 'ten-times', LENS = 30, CUES = [], LINES = meta.lines.map(l => [l.id, l.start]);
let film;
export async function setup(ctx) { film = await makeFilm(ctx, 'ten-times'); CUES.length = 0; CUES.push(...film.CUES); }
export const frame = (t, ctx) => film.frame(t, ctx);
export const overlay = (...a) => film.overlay(...a);
