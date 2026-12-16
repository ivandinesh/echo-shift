import { levels, dailyIndex, flowIndex, pack } from './levels.mjs';
import { initial, applyTurn } from './engine.mjs';

export const key = 'echo-shift-v2';
const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const date = /^\d{4}-\d{2}-\d{2}$/;

export function load(raw = {}, legacy = false) {
  const settings = { sound: true, motion: true, haptics: true, palette: 'signal' };
  const save = { version: 2, pack, moves: count(raw?.moves), flowBest: count(raw?.flowBest),
    solved: {}, best: {}, daily: {}, settings, paused: {} };
  for (const k of ['sound','motion','haptics']) {
    if (typeof raw?.settings?.[k] === 'boolean') settings[k] = raw.settings[k];
  }
  for (const { id, par } of levels) {
    if (raw?.solved?.[id] === true) save.solved[id] = true;
    const score = count(raw?.best?.[id]);
    if (!legacy && score >= par && save.solved[id]) save.best[id] = score;
  }
  if (['signal','sunset','ice'].includes(raw?.settings?.palette)) settings.palette = raw.settings.palette;
  if (legacy || raw?.pack !== pack) return save;
  for (const [day, score] of Object.entries(raw?.daily || {})) {
    if (date.test(day) && count(score) >= levels[dailyIndex(day)]?.par) save.daily[day] = score;
  }
  for (const mode of ['learn','daily','journey','flow']) {
    const item = raw?.paused?.[mode];
    if (!item || !Number.isInteger(item.index) || !levels[item.index] ||
        typeof item.inputs !== 'string' || !/^[UDLR]{0,4096}$/.test(item.inputs)) continue;
    if (mode === 'learn' && item.index >= 6) continue;
    if (mode === 'daily' && (!date.test(item.day) || dailyIndex(item.day) !== item.index)) continue;
    if (mode === 'flow' && flowIndex(count(item.run)) !== item.index) continue;
    save.paused[mode] = { index: item.index, inputs: item.inputs, run: count(item.run), day: item.day };
  }
  return save;
}

export function timeline(index, inputs = '') {
  const states = [initial(levels[index])];
  for (const dir of inputs) {
    const next = applyTurn(states.at(-1), dir);
    if (next.complete) return [initial(levels[index])];
    states.push(next);
  }
  return states;
}

export function record(save, state, mode, day, run) {
  if (!state.complete) return;
  const { level: { id }, turns } = state;
  save.solved[id] = true;
  save.best[id] = Math.min(save.best[id] ?? Infinity, turns);
  delete save.paused[mode];
  if (mode === 'daily') save.daily[day] = Math.min(save.daily[day] ?? Infinity, turns);
  if (mode === 'flow') {
    save.flowBest = Math.max(save.flowBest, run + 1);
    save.paused.flow = { index: flowIndex(run + 1), run: run + 1, inputs: '' };
  }
}
