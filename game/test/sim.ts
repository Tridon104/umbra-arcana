import { choosePlan, PROFILES } from '../src/rules/bot.ts';
import { createMatch, resolveRound } from '../src/rules/engine.ts';

let wins = 0, losses = 0, draws = 0;
const n = 200;
for (let seed = 1; seed <= n; seed++) {
  const state = createMatch(seed);
  let guard = 0;
  while (state.phase === 'plan' && guard++ < 24) {
    resolveRound(state, [choosePlan(state, 0, PROFILES.smoke, guard), choosePlan(state, 1, PROFILES.cheddar, guard)]);
  }
  if (state.outcome === 'win') wins++;
  else if (state.outcome === 'loss') losses++;
  else draws++;
}
console.log(`${n} duels: player ${wins}, cheddar ${losses}, draws ${draws}`);
