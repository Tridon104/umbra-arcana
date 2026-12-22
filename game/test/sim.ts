import { RULES, believe, call, canCall, endTurn, newGame, other, play, setCard, type Event, type Side } from '../src/game.ts';
import { MISTER_SMOKE, doubts, plan, type Temper } from '../src/smoke.ts';

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function playOut(seed: number, tempers: [Temper, Temper], first: Side) {
  const rnd = rng(seed);
  const s = newGame(rnd, first);
  const n = { plays: 0, dark: 0, lies: 0, calls: 0, right: 0 };
  const log: Event[] = [];
  const track = (e: Event[]) => { log.push(...e); return e; };
  for (let guard = 0; !s.over && guard < 200; guard++) {
    const me = s.turn;
    for (let lane = 0; lane < 3; lane++) if (!s.over && canCall(s, me, lane) && doubts(s, me, lane, tempers[me], rnd)) {
      n.calls++;
      if (track(call(s, me, lane))[0].t === 'caught') n.right++;
    }
    for (let p = s.over ? null : plan(s, me, tempers[me], rnd); p && !s.over; p = plan(s, me, tempers[me], rnd)) {
      n.plays++;
      const real = s.hands[me].find(c => c.uid === p!.uid)!.id;
      track(p.set ? setCard(s, me, p.uid, p.lane) : play(s, me, p.uid, p.lane, p.claim));
      if (!s.pending) continue;
      n.dark++;
      if (p.claim !== real) n.lies++;
      const foe = other(me);
      if (canCall(s, foe, p.lane) && doubts(s, foe, p.lane, tempers[foe], rnd)) {
        n.calls++;
        if (track(call(s, foe, p.lane))[0].t === 'caught') n.right++;
      } else track(believe(s));
    }
    if (!s.over) track(endTurn(s));
  }
  return { s, n, log };
}

function series(name: string, a: Temper, b: Temper, games = Number(process.env.GAMES ?? 3000)) {
  let wins = 0, draws = 0, firstWins = 0, turns = 0, candle = 0;
  const sum = { plays: 0, dark: 0, lies: 0, calls: 0, right: 0 };
  for (let i = 0; i < games; i++) {
    const first = (i % 2) as Side;
    const { s, n } = playOut(i * 7919 + 13, [a, b], first);
    if (!s.over) throw new Error('match never ended');
    if (s.over.winner === 0) wins++;
    if (s.over.winner === null) draws++;
    if (s.over.winner === first) firstWins++;
    if (s.over.reason === 'candle') candle++;
    turns += s.turnCount;
    for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += n[k];
  }
  const pc = (x: number, y = games) => `${((100 * x) / y).toFixed(0)}%`;
  console.log(`${name.padEnd(28)} A wins ${pc(wins)}  draws ${pc(draws)}  first ${pc(firstWins)}  turns ${(turns / games).toFixed(1)}  plays ${(sum.plays / games).toFixed(1)}  dark ${(sum.dark / games).toFixed(1)}  lies ${pc(sum.lies, sum.dark)}  calls ${(sum.calls / games).toFixed(1)} (${pc(sum.right, sum.calls)} right)  to the candle ${pc(candle)}`);
}

if (!process.env.VITEST) {
  const S = MISTER_SMOKE;
  // Try other numbers without editing the rules: RULES='{"wax":30}' npm run sim
  Object.assign(RULES, JSON.parse(process.env.RULES ?? '{}'));
  series('Smoke v Smoke', S, S);
  series('always honest v Smoke', { ...S, lies: 0 }, S);
  series('reckless liar v Smoke', { ...S, fear: 0.4 }, S);
  series('never doubts v Smoke', { ...S, doubts: 0 }, S);
  series('doubts everything v Smoke', { ...S, doubts: 4 }, S);
  series('careless v Smoke', { ...S, noise: 8 }, S);
}
