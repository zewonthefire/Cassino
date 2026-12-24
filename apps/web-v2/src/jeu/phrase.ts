// The big sentence and the buttons while the person composes a turn. Pure: the texts decide the words,
// this file decides what is worth saying.
import { cardName, type Move } from '@kassino/engine';
import type { Names, Texts } from '../textes.ts';
import { buttonsFor, type Button, type Position, type Turn, type View } from './tour.ts';

const itemName = (k: string) => (k[0] === 'B' ? k.slice(2) : cardName(Number(k.slice(2))));

const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

export interface ButtonFace {
  button: Button;
  label: string;
  /** Yellow: the move is complete and chosen, or the only one. Otherwise an outline. */
  strong: boolean;
}

/**
 * The words on Confirm, or the moves themselves when there are several. A button that lays a card always says so, and is yellow only when that card can do nothing
 * else. `told`: a refusal was just shown, so the button names its move instead of a bare "Confirm".
 */
export function buttonFaces(p: Position, turn: Turn, view: View, t: Texts, told = false, names: Names = { me: p.s.toMove, of: () => '' }): ButtonFace[] {
  const layOnly = p.moves.every((m) => m.card !== turn.card || m.type === 'discard');
  const row = buttonsFor(view.options, turn.path);
  const faces = row.map((button): ButtonFace => {
    if (button.kind === 'ask') {
      const m = button.moves[0];
      const word = button.by === 'verb' ? t.verbOf(m.type) : button.by === 'value' ? t.verb(p.s, m, names) : t.verbOf('rest');
      return { button, label: t.ask(word), strong: false };
    }
    const word = t.button(p.s, button.move, view.options);
    const lays = button.move.type === 'discard';
    return { button, label: row.length > 1 ? capital(word) : view.full && !lays && !told ? t.confirm : t.confirmDo(word), strong: lays ? layOnly && !told : view.full || row.length > 1 };
  });
  // Same words for two moves: say how many cards each one uses.
  for (const f of faces) {
    if (f.button.kind === 'play' && faces.some((o) => o !== f && o.label === f.label)) {
      const m = f.button.move;
      f.label += ` (${t.cards(1 + m.take.length + m.steals.length)})`;
    }
  }
  return faces;
}

export function composing(p: Position, turn: Turn, view: View, t: Texts, names: Names, o: { help: boolean }): string[] {
  const touched = turn.touched.map(itemName).join(' + ');
  if (turn.card === null) return t.whichCard(touched);
  const card = cardName(turn.card);
  const { options } = view;
  if (options.length > 1) {
    const verbs = [...new Set(options.map((m) => t.verb(p.s, m, names)))];
    const label = touched ? `${card} + ${touched}` : card;
    return verbs.length > 3 || verbs.length < 2 ? [t.question(label, ['', ''])[1]] : t.question(label, verbs);
  }
  if (options.length === 1 && view.full) {
    const said = t.mine(p.s, options[0], names);
    if (o.help && view.bigger) {
      const more = t.also(p.s, options[0], view.bigger);
      const both = said.map((x) => `${x} ${more}`);
      // A step to do before is lit on the table: the sentence always says it.
      return more && view.bigger.preValue ? both : more ? [...both, ...said] : said;
    }
    return said;
  }
  if (touched) return t.goOn([card, touched].join(' + '));
  const has = (x: Move['type']) => view.pool.some((m) => m.type === x && !m.preValue);
  const next = t.touchNext(card, { take: has('capture'), build: has('build'), raise: has('takeover'), lay: options.some((m) => m.type === 'discard') });
  return o.help ? next : next.slice(1);
}
