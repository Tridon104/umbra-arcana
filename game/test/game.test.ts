import { describe, expect, it } from 'vitest';
import { CARDS, DECK, type CardId } from '../src/cards.ts';
import { RULES, believe, blow, canBlow, call, canCall, canPlay, endTurn, laneLit, newGame, play, setCard, type State } from '../src/game.ts';
import { MISTER_SMOKE, suspicion } from '../src/smoke.ts';
import { playOut, rng } from './sim.ts';

const setUp = (mine: CardId[], his: CardId[], wax = RULES.wax): State => {
  const s = newGame(rng(1));
  s.wax = wax;
  s.hands = [mine.map((id, i) => ({ uid: 100 + i, id })), his.map((id, i) => ({ uid: 200 + i, id }))];
  return s;
};

describe('rules', () => {
  it('has a twenty-card deck', () => expect(DECK).toHaveLength(20));

  it('lets you play until you have burned more wax than the other side', () => {
    const s = setUp(['imp', 'bogeye', 'toad'], []);
    s.burned = [0, 1];
    play(s, 0, 100, 0, null);
    expect(canPlay(s, 0)).toBe(true);
    play(s, 0, 101, 1, null);
    expect(canPlay(s, 0)).toBe(false);
    expect(s.wax).toBe(RULES.wax - 2);
  });

  it('darkens the sides first, then everything', () => {
    const s = setUp([], []);
    s.wax = RULES.sidesDark;
    expect([0, 1, 2].map(l => laneLit(s, l))).toEqual([false, true, false]);
    s.wax = 0;
    expect(laneLit(s, 1)).toBe(false);
  });

  it('charges the same for every card in the dark', () => {
    const s = setUp(['bogeye'], [], 10);
    play(s, 0, 100, 0, 'smoke');
    expect(s.burned[0]).toBe(RULES.darkCost);
    expect(s.lanes[0][0]).toMatchObject({ claim: 'smoke', real: 'bogeye', hp: CARDS.smoke.hp });
  });

  it('burns a liar and spares the caller', () => {
    const s = setUp(['bogeye'], [], 10);
    play(s, 0, 100, 0, 'smoke');
    expect(canCall(s, 1, 0)).toBe(true);
    expect(call(s, 1, 0)[0]).toMatchObject({ t: 'caught', real: 'bogeye' });
    expect(s.lanes[0][0]).toBeNull();
    expect(s.health[1]).toBe(RULES.health);
    expect(s.matches[1]).toBe(RULES.matches - 1);
  });

  it('hurts whoever doubts an honest card, and leaves the card face up', () => {
    const s = setUp(['smoke'], [], 10);
    play(s, 0, 100, 0, 'smoke');
    call(s, 1, 0);
    expect(s.health[1]).toBe(RULES.health - CARDS.smoke.atk);
    expect(s.lanes[0][0]).toMatchObject({ claim: null, real: 'smoke' });
  });

  it('lets a believed lie work as a spell', () => {
    const s = setUp(['imp'], [], 10);
    play(s, 0, 100, 2, 'vial');
    believe(s);
    expect(s.health[1]).toBe(RULES.health - 4);
    expect(s.hands[0]).toHaveLength(0);
  });

  it('gives each player one last turn, then burns liars and strikes once more', () => {
    const s = setUp(['bogeye', 'imp'], [], 2);
    play(s, 0, 100, 0, 'smoke');
    believe(s);
    endTurn(s);
    expect(s.lastTurns).toBe(2);
    endTurn(s);
    const before = s.health[1];
    const events = endTurn(s);
    expect(events.map(e => e.t)).toContain('finale');
    expect(events.some(e => e.t === 'caught' && e.real === 'bogeye')).toBe(true);
    expect(s.health[1]).toBe(before - CARDS.smoke.atk);
    expect(s.over?.reason).toBe('candle');
  });

  it('knows a third Old Diver is impossible', () => {
    const s = setUp([], ['imp'], 10);
    s.known[1] = ['diver', 'diver'];
    s.turn = 1;
    expect(suspicion(s, 1, 'diver', 200)).toBe(1);
  });
});

describe('balance', () => {
  const rate = (a: Partial<typeof MISTER_SMOKE>, games = 700) => {
    let score = 0;
    for (let i = 0; i < games; i++) {
      const { s } = playOut(i * 7919 + 13, [{ ...MISTER_SMOKE, ...a }, MISTER_SMOKE], (i % 2) as 0 | 1);
      score += s.over!.winner === 0 ? 1 : s.over!.winner === null ? 0.5 : 0;
    }
    return score / games;
  };
  it('never makes honesty, reckless lying or blind trust the best plan', () => {
    expect(rate({ lies: 0 })).toBeLessThan(0.56);
    expect(rate({ fear: 0.4 })).toBeLessThan(0.45);
    expect(rate({ doubts: 0 })).toBeLessThan(0.45);
  }, 60000);
});

describe('cards and the face-down set', () => {
  it('lets Bog Eye draw when it lands', () => {
    const s = setUp(['bogeye'], []);
    s.decks[0] = [{ uid: 9, id: 'imp' }];
    play(s, 0, 100, 1, null);
    expect(s.hands[0].map(c => c.id)).toEqual(['imp']);
  });

  it('keeps a set card from attacking until the lane is hit', () => {
    const s = setUp(['cheddar'], ['imp']);
    setCard(s, 0, 100, 1);
    expect(s.lanes[0][1]).toMatchObject({ set: true, real: 'cheddar' });
    endTurn(s);
    expect(s.health[1]).toBe(RULES.health);
    s.turn = 1;
    play(s, 1, 200, 1, null);
    expect(s.lanes[0][1]).toMatchObject({ set: false, real: 'cheddar' });
    expect(s.health[0]).toBe(RULES.health + 2);
    endTurn(s);
    expect(s.lanes[0][1]).toBeNull();
  });
});

describe('the blow', () => {
  it('takes wax off the candle, once a match, and can put the sides in the dark', () => {
    const s = setUp([], [], 20);
    expect(canBlow(s, 0)).toBe(true);
    const events = blow(s, 0);
    expect(s.wax).toBe(20 - RULES.blow);
    expect(events.some(e => e.t === 'dark')).toBe(true);
    expect(canBlow(s, 0)).toBe(false);
    expect(canBlow(s, 1)).toBe(false);
  });
});
