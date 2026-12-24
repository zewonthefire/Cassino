// Every different row of buttons met in simulated games with two, three and four players, whatever the person touches first. Node runs the
// TypeScript sources as they are.
import { Rng, apply, clone, dealFromDeck, fullDeck, legalMovesExhaustive, makeRules, opponentsOf } from '../../../packages/engine/src/index.ts';
import { buttonFaces } from '../src/jeu/phrase.ts';
import { EMPTY, prepare, read, touchHand, touchItem } from '../src/jeu/tour.ts';
import { TEXTS } from '../src/textes.ts';

export function rowsOfButtons(games = 36) {
  const rows = new Set();
  const see = (p, turn) => {
    for (const lang of ['fr', 'en']) {
      const go = (path, depth) => {
        const faces = buttonFaces(p, { ...turn, path }, read(p, { ...turn, path }), TEXTS[lang]);
        if (faces.length) rows.add(JSON.stringify(faces.map((f) => (faces.length === 1 && f.strong ? [TEXTS[lang].confirm] : f.drawn))));
        if (depth < 2) for (const f of faces) if (f.button.kind === 'ask') go([...path, f.button.key], depth + 1);
      };
      go([], 0);
    }
  };
  for (let g = 0; g < games; g++) {
    const rng = new Rng(100 + g);
    const players = [2, 2, 3, 4][g % 4];
    let s = dealFromDeck(makeRules('khasino'), rng.shuffle(fullDeck()), players);
    while (!s.done) {
      const p = prepare(s);
      const items = [...s.loose.map((c) => `L:${c}`), ...s.builds.map((b) => `B:${b.value}`), ...opponentsOf(s, s.toMove).flatMap((x) => s.piles[x].slice(-1)).map((c) => `P:${c}`)];
      for (const c of s.hands[s.toMove]) {
        const a = touchHand(p, EMPTY, c);
        if (a.refusal) continue;
        see(p, a.turn);
        for (const i of items) {
          const b = touchItem(p, a.turn, i);
          if (b.refusal) continue;
          see(p, b.turn);
          for (const j of items) {
            const d = j === i ? { refusal: true } : touchItem(p, b.turn, j);
            if (!d.refusal) see(p, d.turn);
          }
        }
      }
      const moves = legalMovesExhaustive(s);
      const next = clone(s);
      apply(next, moves[rng.next() % moves.length]);
      s = next;
    }
  }
  return [...rows].map((x) => JSON.parse(x));
}
