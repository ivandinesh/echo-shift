// Row-major cells 0–24. Fields are name, two starts, two exits, walls,
// shortest input sequence, and optional teaching cue. All are checked in CI.
const boards = [
  ['First echo', 5,15,8,16,[], 'RRR', 'Tap right three times. The diamond follows on turn three.'],
  ['Corner turn', 1,3,17,13,[], 'DDDR', 'Go down three times, then right. Watch the diamond repeat your second move.'],
  ['Hold the wall', 5,15,7,18,[8,11,12], 'RRRUD', 'Push right into the wall. That blocked move still counts for your echo.'],
  ['Separate paths', 20,4,12,14,[6,8,16], 'DDRRUU', 'Start with two moves down against the edge to send the diamond down.'],
  ['Room to move', 0,20,14,22,[6,7,16,17,23], 'DDRRRR', 'The edge can hold your echo still while the circle moves.'],
  ['Crosscurrent', 20,18,12,11,[0,8,9,13,21], 'ULULRR', 'Line up both shapes with their outlines on the same turn. Try a hint if stuck.'],
  ['Slipstream', 3,14,15,16,[8,18,23], 'LLDLDD'],
  ['Side step', 13,10,7,16,[9,14,22], 'DLLRUU'],
  ['Fork', 20,24,8,19,[1,7,16,21], 'UURDRRU'],
  ['Night train', 16,9,14,13,[4,11,19], 'RUUDLRR'],
  ['Half light', 24,16,6,5,[2,3,8,12,17], 'LLULUUU'],
  ['Afterimage', 21,10,13,4,[9,14,19], 'UURRRRUD'],
  ['Undertow', 20,15,9,0,[2,7,8,12,16], 'RRRUUURU'],
  ['Phase line', 23,21,8,13,[4,6,7,11,12,16,18,20], 'RRRUULUL'],
  ['Overhang', 9,0,4,14,[11,16,21,23], 'UDRRDRRUU'],
  ['Ghost note', 17,8,0,13,[6,11,18], 'UUULDDRLL'],
  ['Cut through', 20,13,2,8,[1,4,6,7,12,16], 'RRURUULUL'],
  ['Parallax', 7,14,0,20,[2,5,10,15], 'DDLLLLUUUL'],
  ['Detour', 5,0,14,23,[2,7,9,11,16], 'DDDRDRRRUU'],
  ['Low orbit', 8,6,23,15,[1,9,10,11,13,18,21], 'LDRRDDLLDR'],
  ['Ripple', 24,1,7,13,[10,14,17,22], 'ULUURDDRRLL'],
  ['Halftone', 7,12,19,1,[0,3,11,20], 'ULLRDDDDURR'],
  ['Switchback', 19,14,5,24,[2,6,11,21,22], 'LLLDLURRRDUU'],
  ['Nightfall', 23,20,1,9,[3,4,5,13,19], 'UULLRURRRUUL'],
  ['Long division', 7,9,22,23,[8,10,12,14,18,21,24], 'ULLDLDDRDDRUD'],
  ['Signal loss', 6,10,21,3,[0,2,14,19], 'URRRUDRDDULDD'],
  ['Pulse', 14,17,16,4,[1,10,20], 'ULLLLURURDRUDD'],
  ['Return trip', 7,10,20,3,[5,9,12,18,19], 'LDDRUUUURRRLDL'],
  ['Last light', 16,1,3,10,[4,11,12,17,20,23], 'LUURRRDLLULDDUR'],
  ['Full circle', 10,18,0,20,[2,5,11,12,16,24], 'DDRRURUULDDDLLLUL']
];

export const levels = boards.map(([name, player, echo, target, ghostTarget, walls, solution, cue], index) =>
  ({ id: index + 1, name, player, echo, target, ghostTarget, walls, solution, par: solution.length, cue }));

export const pack = '02';
export function dailyIndex(day) {
  // The key already describes a local date. UTC arithmetic avoids DST jumps.
  return 6 + (Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) * 7 % 24 + 24) % 24;
}

export function flowIndex(run) {
  return 6 + run % 24;
}
