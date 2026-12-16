export const directions = { U: -5, D: 5, L: -1, R: 1 };

export function initial(level) {
  return { level, player: level.player, echo: level.echo, queue: '', turns: 0, complete: false };
}

function step(level, cell, dir) {
  if ((dir === 'L' && cell % 5 === 0) || (dir === 'R' && cell % 5 === 4)) return cell;
  const to = cell + directions[dir];
  return to < 0 || to > 24 || level.walls.includes(to) ? cell : to;
}

// Blocked attempts still enter the two-slot input queue.
export function applyTurn(state, dir) {
  if (state.complete || !Object.hasOwn(directions, dir)) return state;
  const { level, queue, turns } = state;
  const player = step(level, state.player, dir);
  const echo = queue.length === 2 ? step(level, state.echo, queue[0]) : state.echo;
  return { level, player, echo, queue: (queue + dir).slice(-2), turns: turns + 1,
    complete: player === level.target && echo === level.ghostTarget };
}

export function replay(level, inputs) {
  return [...inputs].reduce(applyTurn, initial(level));
}

// Breadth first search over position pairs and the last two inputs.
// Also used for optional, single-step hints from the player's actual position.
export function solve(start) {
  if (start.complete) return '';
  const pending = [[start, '']];
  const seen = new Set();
  for (let i = 0; i < pending.length; i++) {
    const [state, path] = pending[i];
    for (const dir of Object.keys(directions)) {
      const next = applyTurn(state, dir);
      if (next.complete) return path + dir;
      const key = (next.player * 25 + next.echo) + ':' + next.queue;
      if (seen.has(key)) continue;
      seen.add(key);
      pending.push([next, path + dir]);
    }
  }
  return null;
}
