import { CARDS } from './cards.ts';
import { cloneMatch, legalPlans, resolveRound, type MatchState, type Plan, type Side } from './engine.ts';
import { pick, rngFrom } from './rng.ts';

export type Style = 'cheddar' | 'imp' | 'toad' | 'diver' | 'smoke';

export interface Profile {
  style: Style;
  /** 0 plays loosely, 1 plays the best line it can see. */
  skill: number;
  mistake: number;
}

export const PROFILES: Record<Style, Profile> = {
  cheddar: { style: 'cheddar', skill: 0.18, mistake: 0.42 },
  imp: { style: 'imp', skill: 0.7, mistake: 0.08 },
  toad: { style: 'toad', skill: 0.75, mistake: 0.06 },
  diver: { style: 'diver', skill: 0.8, mistake: 0.04 },
  smoke: { style: 'smoke', skill: 0.92, mistake: 0.02 },
};

function value(state: MatchState, side: Side, plan: Plan, style: Style) {
  const next = cloneMatch(state);
  const stay: Plan = { pass: true, uid: null, col: null, replaceUid: null, move: 0, light: {}, shadow: {} };
  const pair: [Plan, Plan] = side === 0 ? [plan, stay] : [stay, plan];
  try { resolveRound(next, pair); } catch { return -999; }
  // resolveRound has already advanced to the next anomaly. Score the actual
  // completed round, not the next one.
  const result = next.lastRound.find(event => event.type === 'SCORE');
  const opponent = side === 0 ? 1 : 0;
  const mine = result?.scores[side] ?? 0;
  const theirs = result?.scores[opponent] ?? 0;
  let score = (mine - theirs) * 5 + (next.stars[side] - next.stars[opponent]) * 8;
  if (next.outcome === (side === 0 ? 'win' : 'loss')) score += 60;
  if (next.outcome === (side === 0 ? 'loss' : 'win')) score -= 60;
  score += (next.rows[side].length - next.rows[opponent].length) * 0.8;
  if (plan.move !== 0 && next.stars[side] <= next.stars[opponent]) score -= 0.8;
  if (mine > theirs) score += 3;
  if (plan.col !== null && state.rows[side === 0 ? 1 : 0].some(c => c.col === plan.col)) score -= 1.2;
  const played = plan.uid === null ? null : state.hands[side].find(c => c.uid === plan.uid);
  if (style === 'cheddar' && plan.col !== null) {
    const near = state.rows[side].some(c => Math.abs(c.col - plan.col!) === 1);
    if (near) score += 2;
  }
  if (style === 'imp') {
    if (plan.move !== 0 && next.stars[side] > next.stars[opponent]) score += 1.5;
    if (played?.id === 'imp') score += 2;
    if (next.wax < state.wax) score += 1;
  }
  if (style === 'toad' && played && (played.id === 'toad' || played.id === 'jelly' || played.id === 'cheddar')) score += 2;
  if (style === 'diver') {
    if (played && (played.id === 'diver' || played.id === 'moth' || played.id === 'cheddar')) score += 2;
    if (plan.move !== 0) score -= 0.4;
  }
  if (style === 'smoke' && played && (played.id === 'smoke' || played.id === 'clock' || played.id === 'crow')) score += 2.5;
  if (plan.pass) score -= 0.3;
  return score;
}

/** Chooses from public state and its own hand. It never reads the other hand. */
export function choosePlan(state: MatchState, side: Side, profile: Profile, salt = 0): Plan {
  const rand = rngFrom((state.seed + state.round * 31 + side * 7 + salt) >>> 0);
  const options = legalPlans(state, side);
  if (!options.length) return { pass: true, uid: null, col: null, replaceUid: null, move: 0, light: {}, shadow: {} };
  const ranked = options
    .map(plan => ({ plan, score: value(state, side, plan, profile.style) + rand() * (1 - profile.skill) }))
    .sort((a, b) => b.score - a.score);
  if (ranked.length > 1 && rand() < profile.mistake) return ranked[1].plan;
  if (profile.skill < 0.5 && rand() < 0.2) return pick(ranked.slice(0, Math.min(4, ranked.length)), rand).plan;
  return ranked[0].plan;
}

export function tellFor(plan: Plan, style: Style) {
  if (plan.move < 0) return style === 'diver' ? 'He looks left, slowly.' : 'He glances left.';
  if (plan.move > 0) return style === 'imp' ? 'He is already leaning right.' : 'He glances right.';
  if (plan.pass) return 'He keeps his hands still.';
  const card = plan.uid;
  void card;
  if (style === 'toad') return 'He smiles at the empty cells.';
  if (style === 'cheddar') return 'He pats the seat beside him.';
  return 'He studies the candle.';
}

export function lineFor(style: Style, moment: 'open' | 'star' | 'miss' | 'win' | 'lose', n: number) {
  const lines: Record<Style, Record<typeof moment, string[]>> = {
    cheddar: {
      open: ["You're new. Great. Nobody else here laughs at my jokes anymore.", 'Sit. I saved you the sticky chair.'],
      star: ['Ha. I meant to do that.', 'Was that the light? I think that was the light.'],
      miss: ['I was looking at the cheese.', 'That one does not count. I blinked.'],
      win: ['I won? Tell everyone. Nobody will believe me.', 'Write it down. I will forget.'],
      lose: ['Good game. I believe you won.', 'Fine. Fine.'],
    },
    imp: {
      open: ['Can we finish before breakfast?', 'Do not talk. Play.'],
      star: ['Obviously.', 'Next.'],
      miss: ['Tch.', 'Whatever.'],
      win: ['Obviously.', 'Finally.'],
      lose: ['Rematch. Now.', 'You got lucky.'],
    },
    toad: {
      open: ['Smoke says I cheat. Smoke also owes me seven coins.', 'Friend. Sit. The cells are genuine.'],
      star: ['Business is business.', 'A fair result. For me.'],
      miss: ['A misunderstanding.', 'No refunds.'],
      win: ['Come again, friend.', 'Pleasure.'],
      lose: ['A discount. For next time.', 'You drive a hard bargain.'],
    },
    diver: {
      open: ['...', 'Evening.'],
      star: ['Hm.', 'Yes.'],
      miss: ['...', 'Hm.'],
      win: ['Hm.', 'The tide turns.'],
      lose: ['Well played.', 'Hm.'],
    },
    smoke: {
      open: ["Oh. You're back.", "What do you mean, you've never been here before?"],
      star: ['Naturally.', 'The candle agrees.'],
      miss: ['Hm. Must have been the wrong column.', 'You were not meant to look.'],
      win: ['The night is mine.', 'Come back tomorrow. I will be here.'],
      lose: ['Well. Well, well.', 'Enjoy the star. It was never yours.'],
    },
  };
  const list = lines[style][moment];
  return list[n % list.length];
}

export function cardName(id: string) {
  return CARDS[id as keyof typeof CARDS]?.name ?? id;
}
