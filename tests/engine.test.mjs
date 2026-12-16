import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levels, pack, dailyIndex, flowIndex } from '../levels.mjs';
import { applyTurn, initial, replay, solve } from '../engine.mjs';
import { load, timeline, record } from '../progress.mjs';

test('30 distinct boards, six lessons and optimal solutions in ascending difficulty', () => {
  assert.equal(levels.length, 30);
  assert.equal(levels.filter(l => l.cue).length, 6);
  const known = new Set();
  for (const [i,l] of levels.entries()) {
    const cells = [l.player, l.echo, l.target, l.ghostTarget, ...l.walls];
    assert.equal(new Set(cells).size, cells.length);
    assert.ok(cells.every(n => Number.isInteger(n) && n >= 0 && n < 25));
    assert.ok(!known.has(cells.join()));
    known.add(cells.join());
    assert.equal(l.id,i+1);
    assert.equal(replay(l,l.solution).complete,true,l.name);
    assert.equal(solve(initial(l)).length,l.par,l.name);
    assert.ok(l.par >= (levels[i-1]?.par ?? 3));
  }
});

test('two turns of silence, then the exact ordered input, including blocked moves', () => {
  const level = {player:0, echo:20, walls:[1,16], target:4, ghostTarget:9};
  const start = initial(level);
  const first = applyTurn(start,'R');
  assert.equal(first.player,0);
  assert.equal(first.echo,20);
  assert.equal(start.queue,'');
  const second = applyTurn(first,'U');
  assert.equal(second.echo,20);
  const third = applyTurn(second,'L');
  assert.equal(third.echo,21);
  const fourth = applyTurn(third,'D');
  assert.equal(fourth.echo,21);
  assert.equal(fourth.queue,'LD');
  assert.equal(applyTurn(fourth,'D').echo,20);
  assert.equal(applyTurn(fourth,'?'),fourth);
  const long = 'RULDDRL'.repeat(100);
  assert.equal(replay(level,long).turns,long.length);
  assert.equal(replay(level,long).queue,'RL');
  assert.deepEqual(replay(level,long),replay(level,long));
});

test('horizontal boundaries never wrap, and only simultaneous matching exits win', () => {
  const l = {player:4, echo:5, walls:[], target:5, ghostTarget:4};
  assert.equal(applyTurn(initial(l),'R').player,4);
  assert.equal(replay(l,'LRR').echo,5);
  assert.equal(applyTurn(initial(l),'U').complete,false);
  assert.equal(applyTurn(initial({...l,target:4}),'U').complete,false);
  assert.equal(applyTurn(initial({...l,ghostTarget:5}),'U').complete,false);
  const won = replay(levels[0],'RRR');
  assert.equal(won.complete,true);
  assert.equal(applyTurn(won,'D'),won);
});

test('restore, undo, restart and malformed saves', () => {
  const states = timeline(0,'RDLU');
  states.pop();
  assert.deepEqual(states.at(-1),replay(levels[0],'RDL'));
  assert.deepEqual(timeline(0),[initial(levels[0])]);
  assert.deepEqual(timeline(0,'RRR'),timeline(0));
  const raw = {pack, paused:{learn:{index:0, inputs:'RD'},flow:{index:200,inputs:'L'}},settings:{sound:false},solved:null,best:{1:-7}};
  assert.deepEqual(Object.keys(load(raw).paused),['learn']);
  assert.deepEqual(load(raw).best,{});
  assert.equal(load(raw).settings.sound,false);
  assert.deepEqual(load(null),load());
  const migrated = load({...raw,solved:{1:true},best:{1:8}},true);
  assert.deepEqual(migrated.solved,{1:true});
  assert.deepEqual(migrated.best,{});
});

test('Daily repeats only after a full cycle, saves the started date, keeps fastest result', () => {
  const dates = Array.from({length:24},(_,i)=>'2026-03-'+String(i+1).padStart(2,'0'));
  assert.equal(new Set(dates.map(dailyIndex)).size,24);
  const day = dates[0], board = levels[dailyIndex(day)], save = load();
  const won = replay(board,board.solution);
  record(save,won,'daily',day,0);
  record(save,{...won,turns:55},'daily',day,0);
  assert.deepEqual(load(save).daily,{[day]:board.par});
  assert.equal(load(save).daily[dates[1]],undefined);
});

test('Flow persists the next stage on completion, including wraparound', () => {
  const save = load();
  for (let run=0;run<49;run++) {
    const l=levels[flowIndex(run)];
    record(save,replay(l,l.solution),'flow','',run);
    assert.equal(load(save).paused.flow.index,flowIndex(run+1));
    assert.equal(save.flowBest,run+1);
  }
});

test('pre-cache includes every local gameplay module and all install icons', () => {
  const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
  const sw = read('sw.js');
  const html = read('index.html');
  for (const item of [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)]) assert.ok(sw.includes("'" + item[1] + "'"),item[1]);
  for (const match of read('app.js').matchAll(/from '\.\/(.+?)'/g)) assert.ok(sw.includes(match[1]));
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(sw.includes(icon.src));
  JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
});
