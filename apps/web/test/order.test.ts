// How long an order to the computer partner lasts.
import { describe, expect, it } from 'vitest';
import { makeRules, newGame, Rng, type State } from '@kassino/engine';
import { orderAfter, orderFits } from '../src/game/useGame.ts';

const at = (toMove: number, owners: number[]): State => {
  const s = newGame(makeRules('khasino'), new Rng(1), 4);
  s.toMove = toMove;
  s.builds = owners.map((owner, i) => ({ owner, value: 8 + i, cards: [], sets: 1 }));
  return s;
};

describe('orders to the partner', () => {
  it('"take it" ends with the partner\'s next move, not with an opponent\'s', () => {
    expect(orderAfter('take', at(1, [0]), at(2, [0]), 0)).toBe('take');
    expect(orderAfter('take', at(2, [0]), at(3, [0]), 0)).toBe(null);
  });
  it('"leave it" lasts as long as the person\'s build', () => {
    expect(orderAfter('leave', at(2, [0]), at(3, [0]), 0)).toBe('leave');
    expect(orderAfter('leave', at(3, [0, 1]), at(0, [1]), 0)).toBe(null);
  });
  it('"protect the points" lasts until the game ends', () => {
    expect(orderAfter('protect', at(2, []), at(3, []), 0)).toBe('protect');
    expect(orderAfter('protect', at(2, []), { ...at(3, []), done: true }, 0)).toBe(null);
  });
  it('can be given only when it means something', () => {
    expect(orderFits('leave', at(0, [1]), 0)).toBe(false);
    expect(orderFits('take', at(0, [1]), 0)).toBe(true);
    expect(orderFits('take', at(0, []), 0)).toBe(false);
    expect(orderFits('protect', at(0, []), 0)).toBe(true);
  });
});
