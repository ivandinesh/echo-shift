import { applyTurn, solve } from './engine.mjs';
import { levels, pack, dailyIndex, flowIndex } from './levels.mjs';
import { key, load, record, timeline } from './progress.mjs';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const glyph = { U:'↑', D:'↓', L:'←', R:'→' };
const word = { U:'up', D:'down', L:'left', R:'right' };
const number = n => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => [d.getFullYear(), number(d.getMonth()+1), number(d.getDate())].join('-');
const coord = cell => 'row ' + (1 + Math.floor(cell / 5)) + ', column ' + (1 + cell % 5);
const result = $('#resultModal');
const settings = $('#settingsPanel');
const board = $('#board');
let save, mode, index, day, run, history, inputs, audio, pointer, timer, installPrompt;
const current = () => history.at(-1);
const cleared = () => Object.keys(save.solved).length;
const firstOpen = () => levels.findIndex(l => !save.solved[l.id]);

function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(save));
    $('#saveState').textContent = 'Saved locally';
  } catch {
    $('#saveState').textContent = 'Session only';
  }
}
try {
  const raw = localStorage.getItem(key);
  save = load(JSON.parse(raw ?? localStorage.getItem('echo-shift-v1') ?? '{}'), raw === null);
  persist();
} catch {
  save = load();
  $('#saveState').textContent = 'Session only';
}

function toast(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  timer = setTimeout(() => { $('#toast').textContent = ''; }, 2000);
}

function feedback(frequency, ms = 8) {
  if (save.settings.haptics) try { navigator.vibrate?.(ms); } catch { /* Optional hardware. */ }
  if (!save.settings.sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.035, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .12);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + .12);
  } catch { /* Audio may be disabled by the browser. */ }
}

function applySettings() {
  document.body.classList.toggle('motion-off', !save.settings.motion);
  for (const id of ['motion','sound','haptics']) $('#' + id + 'Toggle').checked = save.settings[id];
  const options = $('#palette').options;
  options[1].disabled = cleared() < 6;
  options[2].disabled = cleared() < 15;
  if ([...options].some(o => o.value === save.settings.palette && o.disabled)) save.settings.palette = 'signal';
  document.body.dataset.palette = $('#palette').value = save.settings.palette;
}

function renderHome() {
  const next = firstOpen();
  const today = dateKey();
  const best = save.daily[today];
  const lessonCount = levels.slice(0,6).filter(l => save.solved[l.id]).length;
  const paused = save.paused.journey;
  $('#playBtn').firstChild.textContent = (paused?.inputs ? 'Resume shift ' + number(paused.index + 1) : next < 0 ? 'Replay Journey' : next === 0 && !save.paused.learn ?
    'Play first puzzle' : 'Continue shift ' + number(next + 1)) + ' ';
  $('#learnMeta').textContent = lessonCount + ' / 6 lessons';
  $('#journeyMeta').textContent = cleared() + ' / 30 cleared';
  $('#dailyMeta').textContent = best ? 'Best · ' + best + ' moves' : new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric'}).format(new Date()) + ' · Play';
  $('#flowMeta').textContent = save.paused.flow?.run ? 'Resume · ' + save.paused.flow.run + ' cleared' : 'Best run · ' + save.flowBest;
  $('#statSolved').textContent = cleared();
  $('#statMoves').textContent = save.moves;
  $('#statBest').textContent = levels.filter(l => save.best[l.id] === l.par).length;
}

function library() {
  const list = $('#levelPicker');
  const next = firstOpen();
  list.replaceChildren();
  levels.forEach((level,i) => {
    const button = document.createElement('button');
    const done = save.solved[level.id];
    button.disabled = !done && next !== i;
    button.classList.toggle('cleared', !!done);
    const label = done ? '✓ ' + (save.best[level.id] ?? '') : i === next ? 'Play' : 'Locked';
    button.setAttribute('aria-label', 'Shift ' + level.id + ', ' + level.name + ', ' +
      (done ? 'completed, best ' + (save.best[level.id] ?? 'unrecorded') : label));
    button.textContent = number(level.id);
    const detail = document.createElement('small');
    detail.textContent = label;
    button.append(detail);
    button.onclick = () => start('journey', i);
    list.append(button);
  });
  $('#levelLibrary').hidden = false;
  list.children[Math.max(0,next)].focus({preventScroll:true});
  $('#levelLibrary').scrollIntoView({block:'nearest'});
}

function home(focus = true) {
  const last = mode;
  mode = null;
  pointer = null;
  result.close();
  $('#gameScreen').hidden = true;
  $('#homeScreen').hidden = false;
  $('#levelLibrary').hidden = true;
  $('#toast').textContent = '';
  renderHome();
  window.scrollTo(0,0);
  if (focus) $(last ? '[data-mode="' + last + '"]' : '#playBtn').focus();
}

function drawGrid(container, level) {
  container.replaceChildren();
  for (let i=0; i<25; i++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    if (level.walls.includes(i)) cell.classList.add('wall');
    if (i === level.target) cell.classList.add('target');
    if (i === level.ghostTarget) cell.classList.add('ghost-target');
    container.append(cell);
  }
  for (const type of ['player','echo']) {
    const piece = document.createElement('div');
    piece.className = 'piece ' + type;
    place(piece,level[type]);
    container.append(piece);
  }
}

function place(piece, cell) {
  piece.style.setProperty('--x', cell % 5);
  piece.style.setProperty('--y', Math.floor(cell / 5));
}

function render(note = '') {
  const { player, echo, queue, turns, level } = current();
  place($('.board .player'), player);
  place($('.board .echo'), echo);
  board.classList.toggle('overlap', player === echo);
  const next = queue.length === 2 ? queue[0] : null;
  $('#turnCount').textContent = turns;
  $('#nextEcho').textContent = glyph[next] ?? '–';
  $('#thenEcho').textContent = glyph[queue.at(-1)] ?? '–';
  $('#undoBtn').disabled = history.length === 1;
  $('#levelPrompt').textContent = mode === 'learn' ? level.cue : 'Match both outlines together. Even blocked moves count.';
  const location = 'Circle ' + coord(player) + '. Diamond ' + coord(echo) + '.';
  board.setAttribute('aria-label', '5 by 5 board. ' + location + ' Circle exit ' + coord(level.target) +
    '. Diamond exit ' + coord(level.ghostTarget) + '. Walls at ' + (level.walls.map(coord).join('. ') || 'none'));
  $('#announcement').textContent = note + ' Move ' + turns + '. ' + location + ' Next echo ' +
    (word[next] ?? 'wait') + ', then ' + (word[queue.at(-1)] ?? 'wait') + '.';
}

function checkpoint() {
  if (inputs.length <= 4096) save.paused[mode] = { index, day, run, inputs };
  else delete save.paused[mode];
  persist();
}

function start(kind, selected, resume = true, date = dateKey()) {
  result.close();
  pointer = null;
  mode = kind;
  day = date;
  const paused = save.paused[mode];
  run = mode === 'flow' ? paused?.run ?? 0 : 0;
  index = mode === 'daily' ? dailyIndex(day) : mode === 'flow' ? flowIndex(run) : selected;
  inputs = resume && paused?.index === index && (mode !== 'daily' || day === paused.day) ? paused.inputs : '';
  history = timeline(index,inputs);
  if (history.length !== inputs.length + 1) inputs = '';
  const level = levels[index];
  $('#homeScreen').hidden = true;
  $('#gameScreen').hidden = false;
  $('#levelTitle').textContent = level.name;
  $('#levelEyebrow').textContent = mode === 'daily' ? 'Daily · ' + day : mode === 'flow' ? 'Flow · ' + (run + 1) :
    mode + ' · ' + number(level.id) + ' / ' + (mode === 'learn' ? '06' : '30');
  $('#par').textContent = 'Par ' + level.par;
  $('#endRun').hidden = mode !== 'flow';
  $('#toast').textContent = '';
  drawGrid(board, level);
  render();
  checkpoint();
  window.scrollTo(0,0);
  $('#levelTitle').focus({preventScroll:true});
}

function nextIndex() {
  const open = firstOpen();
  // Replaying an out-of-order Daily clear must never bypass Journey locks.
  if (index === levels.length - 1) return open;
  return open === -1 || index + 1 <= open ? index + 1 : open;
}

function finish() {
  const state = current();
  const previous = mode === 'daily' ? save.daily[day] : save.best[state.level.id];
  record(save,state,mode,day,run);
  persist();
  applySettings();
  const graduated = mode === 'learn' && index === 5;
  const completed = mode === 'journey' && index === levels.length - 1 && cleared() === levels.length;
  $('#finishLabel').textContent = graduated ? 'Lessons complete' : completed ? 'Journey complete' :
    mode === 'flow' ? 'Flow · ' + (run + 1) + ' cleared' : mode === 'daily' ? 'Daily · ' + day : 'Shift ' + number(index+1) + ' complete';
  $('#resultTitle').textContent = state.turns === state.level.par ? 'Perfect sync.' : 'In sync.';
  $('#resultBest').textContent = state.turns + ' moves · Par ' + state.level.par + ' · ' +
    (!previous || previous > state.turns ? 'New best!' : 'Best ' + previous);
  $('#nextBtn').textContent = mode === 'daily' || completed ? 'Back to modes' : mode === 'flow' ? 'Keep flowing →' :
    graduated ? 'Start Journey →' : 'Play shift ' + number(nextIndex()+1) + ' →';
  $('#resultHomeBtn').hidden = mode === 'daily' || completed;
  $('#replayBtn').hidden = mode === 'flow';
  $('#shareText').hidden = true;
  $('#shareStatus').textContent = '';
  result.showModal();
  feedback(784,35);
}

function playing() { return mode && !settings.open && !result.open && !current().complete; }
function move(dir) {
  if (!playing()) return;
  const prev = current(), state = applyTurn(prev,dir);
  if (state === prev) return;
  history.push(state);
  inputs += dir;
  save.moves++;
  const blocked = prev.player === state.player;
  render(blocked ? 'Circle blocked.' : '');
  if (state.complete) return finish();
  checkpoint();
  feedback(blocked ? 160 : 392);
}

function undo() {
  if (!playing() || history.length < 2) return;
  history.pop();
  inputs = inputs.slice(0,-1);
  render('Undone.');
  checkpoint();
  feedback(260);
}

function restart() {
  if (!playing()) return;
  start(mode,index,false,day);
  feedback(196);
  toast('Puzzle restarted');
}

async function share() {
  const state = current();
  const title = mode === 'daily' ? 'Daily ' + day : 'Shift ' + number(index+1);
  const text = 'ECHO SHIFT · ' + title + ' (Pack ' + pack + ')\n' + state.turns + ' moves · Par ' + state.level.par;
  const url = 'https://www.popdo.xyz/';
  if (navigator.share) {
    try { await navigator.share({ title:'Echo Shift', text, url }); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text + '\n' + url);
    $('#shareStatus').textContent = 'Result copied';
  } catch {
    const field = $('#shareText');
    field.hidden = false;
    field.value = text + '\n' + url;
    field.select();
    $('#shareStatus').textContent = 'Select and copy your result above.';
  }
}

$('#playBtn').onclick = () => {
  const next = firstOpen();
  if (save.paused.journey?.inputs) return start('journey',save.paused.journey.index);
  start(next >= 0 && next < 6 ? 'learn' : 'journey', Math.max(0,next));
};
for (const button of all('[data-mode]')) button.onclick = () => {
  const kind = button.dataset.mode;
  if (kind === 'journey') return library();
  const lesson = levels.slice(0,6).findIndex(l => !save.solved[l.id]);
  start(kind, Math.max(0,lesson));
};
$('#closeLibrary').onclick = () => {
  $('#levelLibrary').hidden = true;
  $('[data-mode=journey]').focus();
};
for (const button of all('[data-dir]')) button.onclick = () => move(button.dataset.dir);
$('#undoBtn').onclick = undo;
$('#restartBtn').onclick = restart;
$('#hintBtn').onclick = () => {
  const path = solve(current());
  const message = path ? 'Try moving ' + word[path[0]] + ' ' + glyph[path[0]] : 'Undo a move or restart to find a route.';
  $('#levelPrompt').textContent = $('#announcement').textContent = message;
};
$('#homeBtn').onclick = $('#backBtn').onclick = $('#resultHomeBtn').onclick = () => home();
result.oncancel = () => home();
$('#nextBtn').onclick = () => {
  if (mode === 'daily' || (mode === 'journey' && nextIndex() === -1)) return home();
  if (mode === 'flow') return start('flow');
  if (mode === 'learn' && index === 5) return start('journey',6);
  start(mode,nextIndex());
};
$('#shareBtn').onclick = share;
$('#replayBtn').onclick = () => start(mode,index,false,day);
$('#endRun').onclick = () => {
  if (!confirm('End this Flow run? Your best score will stay saved.')) return;
  delete save.paused.flow;
  persist();
  home();
};
$('#settingsBtn').onclick = () => { pointer = null; settings.showModal(); };
$('#settingsClose').onclick = () => settings.close();
for (const id of ['sound','motion','haptics','palette']) {
  $('#' + (id === 'palette' ? id : id + 'Toggle')).onchange = e => {
    save.settings[id] = id === 'palette' ? e.target.value : e.target.checked;
    applySettings();
    persist();
  };
}
$('#resetProgressBtn').onclick = () => {
  if (!confirm('Erase all Echo Shift progress, records and settings on this device?')) return;
  save = load();
  try { localStorage.removeItem('echo-shift-v1'); localStorage.removeItem(key); } catch {}
  persist();
  applySettings();
  settings.close();
  home();
  toast('Progress reset');
};

const keys = { arrowup:'U', w:'U', arrowdown:'D', s:'D', arrowleft:'L', a:'L', arrowright:'R', d:'R' };
window.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || settings.open || result.open) return;
  if (e.key === 'Escape') {
    if (mode) home();
    else if (!$('#levelLibrary').hidden) $('#closeLibrary').click();
    return;
  }
  if (!playing()) return;
  const k = e.key.toLowerCase();
  if (!Object.hasOwn(keys,k) && k !== 'r' && k !== 'z') return;
  e.preventDefault();
  if (!e.repeat) k === 'r' ? restart() : k === 'z' ? undo() : move(keys[k]);
});
board.onpointerdown = e => {
  if (!playing() || !e.isPrimary || e.button !== 0) return;
  board.setPointerCapture(e.pointerId);
  pointer = e;
};
board.onpointercancel = board.onlostpointercapture = () => { pointer = null; };
board.onpointerup = e => {
  if (pointer?.pointerId !== e.pointerId) return;
  const x = e.clientX-pointer.clientX, y = e.clientY-pointer.clientY;
  pointer = null;
  if (Math.max(Math.abs(x),Math.abs(y)) >= 22) move(Math.abs(x)>Math.abs(y) ? (x>0?'R':'L') : (y>0?'D':'U'));
};

drawGrid($('#demo'), { player: 6, echo: 15, target: 9, ghostTarget: 16, walls: [2,10,12,13,19,21] });
applySettings();
home(false);
window.addEventListener('pageshow', () => { if (!mode) renderHome(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !mode) renderHome(); });
window.addEventListener('beforeinstallprompt', e => {
  installPrompt = e;
  $('#install').hidden = false;
});
$('#install').onclick = async () => {
  await installPrompt.prompt();
  $('#install').hidden = true;
  installPrompt = null;
};
const offline = $('#offline');
offline.textContent = 'Online play';
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache:'none' })
    .then(() => navigator.serviceWorker.ready)
    .then(() => { offline.textContent = 'Offline ready'; })
    .catch(() => { offline.textContent = 'Offline unavailable'; });
}
