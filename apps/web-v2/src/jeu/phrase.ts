// The big sentence and the buttons while the person composes a turn. Pure: the texts decide the words,
// this file decides what is worth saying.
import { RANK, cardName, takeoverFrom, type Move } from '@kassino/engine';
import type { Names, Piece, Texts } from '../textes.ts';
import { buttonsFor, read, touchItem, type Button, type Position, type Turn, type View } from './tour.ts';

const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

export interface ButtonFace {
  button: Button;
  label: string;
  /** The same as it is drawn: a verb, then the thing, as a small card or a small build. */
  drawn: Piece[];
  /** The move is complete and chosen, or the only one: the button says "Confirm" when it is alone. */
  strong: boolean;
  /** Yellow. Light as long as the card can still go with something on the table: the button never gets ahead of a capture. */
  ready: boolean;
}

/** What the end of these words stands for: "construire 8", "poser 10♣", "prendre (3 cartes)", "prendre". */
function drawn(words: string, m: Move, { s }: Position): Piece[] {
  const [, verb, value, card, count] = /^(.*?)(?: (\d+)| ((?:A|\d+)[♠♥♦♣])| \((.*)\))?$/.exec(words)!;
  if (value) return [verb, { build: Number(value), seat: s.builds.find((b) => b.value === m.value)?.owner ?? s.toMove }];
  if (card) return [verb, { card: m.card }];
  if (count) return [verb, count];
  // One thing taken: it is shown.
  const [one, more] = [...m.take, ...m.steals];
  const block = m.type === 'capture' && s.builds.find((b) => b.value === m.value);
  if (block && one === undefined) return [verb, { build: block.value, seat: block.owner }];
  if (block || one === undefined || more !== undefined || m.type !== 'capture') return [verb];
  return [verb, m.steals.length ? { card: one, from: s.piles.findIndex((p) => p.includes(one)) } : { card: one }];
}

/**
 * The words on Confirm, or the moves themselves when there are several. A button that lays a card always says so, unless that card can do nothing
 * else. `told`: a refusal was just shown, so the button names its move instead of a bare "Confirm".
 */
export function buttonFaces(p: Position, turn: Turn, view: View, t: Texts, told = false, names: Names = { me: p.s.toMove, of: () => '' }): ButtonFace[] {
  const layOnly = p.moves.every((m) => m.card !== turn.card || m.type === 'discard');
  const row = buttonsFor(view.options, turn.path);
  const faces = row.map((button): ButtonFace => {
    if (button.kind === 'ask') {
      const m = button.moves[0];
      const word = button.by === 'verb' ? t.verbOf(m.type) : button.by === 'value' ? t.verb(p.s, m, names) : t.verbOf('rest');
      return { button, label: t.ask(word), drawn: [t.ask(word)], strong: false, ready: view.full };
    }
    const word = t.button(p.s, button.move, view.options);
    const lays = button.move.type === 'discard';
    const strong = lays ? layOnly && !told : view.full || row.length > 1;
    return { button, label: row.length > 1 ? capital(word) : view.full && !lays && !told ? t.confirm : t.confirmDo(word), drawn: drawn(capital(word), button.move, p), strong, ready: view.full };
  });
  // Same words for two moves: say how many cards each one uses.
  for (const f of faces) {
    if (f.button.kind === 'play' && faces.some((o) => o !== f && o.label === f.label)) {
      const m = f.button.move;
      const count = t.cards(1 + m.take.length + m.steals.length);
      f.label += ` (${count})`;
      f.drawn = [f.drawn[0], count];
    }
  }
  return faces;
}

/** The same words in the small frame of a second or third answer: a move in two steps is said shorter, one step under the other, and written tighter (`long`). */
export function inShort(drawn: readonly Piece[]): { pieces: Piece[]; long: boolean } {
  const pieces = drawn.map((x) => (typeof x === 'string' ? x.replace(/, (puis|then) /, '\n+ ') : x));
  return { pieces, long: pieces.some((x) => typeof x === 'string' && x.includes('\n')) };
}

/** Three answers on a phone: the widest place, the last one, goes to the longest of the two that follow the first. */
export function inPlaces(all: readonly (readonly Piece[])[]): number[] {
  const long = (i: number) => inShort(all[i]).pieces.reduce((n, x) => n + (typeof x === 'string' ? x.length : 3), 0);
  return all.map((_, i) => (all.length === 3 && i && long(1) > long(2) ? 3 - i : i));
}

/** For each thing the card can do, one card or build that a single touch is enough for: tried before it is named. */
function nearest(p: Position, turn: Turn, pool: readonly Move[], t: Texts): Parameters<Texts['touchNext']>[2] {
  const { s } = p;
  const build = (value: number) => s.builds.find((b) => b.value === value);
  const named = (k: string) => (k[0] === 'B' ? t.itsBuild(Number(k.slice(2)), build(Number(k.slice(2)))!.owner === s.toMove) : cardName(Number(k.slice(2))));
  const plain = pool.filter((m) => !m.preValue && !m.steals.length);
  /** The build of that value first, then the card of that value, then any. */
  const one = (type: Move['type'], also: (m: Move) => boolean = () => true): { on: string; value: number } | undefined => {
    for (const m of plain.filter((x) => x.type === type && also(x))) {
      const target = type === 'takeover' ? build(takeoverFrom(m)) : type === 'capture' ? build(m.value) : undefined;
      const keys = [...(target ? [`B:${target.value}`] : []), ...[...m.take].sort((a, b) => Number(RANK[b] === m.value) - Number(RANK[a] === m.value)).map((c) => `L:${c}`)];
      const on = keys.find((k) => {
        const a = touchItem(p, turn, k);
        return !a.refusal && read(p, a.turn).options.some((x) => x.type === type && x.value === m.value);
      });
      if (on) return { on: named(on), value: m.value };
    }
    return undefined;
  };
  // A capture may need everything it must take with it: touching its build or its card is still where it starts.
  const first = plain.find((m) => m.type === 'capture' && (build(m.value) || m.take.some((c) => RANK[c] === m.value)));
  const start = first && named(build(first.value) ? `B:${first.value}` : `L:${first.take.find((c) => RANK[c] === first.value)}`);
  return { take: one('capture')?.on ?? start, build: one('build', (m) => m.take.length > 0 && !build(m.value)), raise: one('takeover') };
}

export function composing(p: Position, turn: Turn, view: View, t: Texts, names: Names, o: { help: boolean }): string[] {
  const mine = (v: number) => p.s.builds.some((b) => b.value === v && b.owner === p.s.toMove);
  const touched = turn.touched.map((k) => (k[0] === 'B' ? t.itsBuild(Number(k.slice(2)), mine(Number(k.slice(2)))) : cardName(Number(k.slice(2)))));
  if (turn.card === null) return t.whichCard(touched);
  const card = cardName(turn.card);
  const { options } = view;
  if (options.length > 1) {
    const verbs = [...new Set(options.map((m) => t.verb(p.s, m, names)))];
    return t.question(card, touched, verbs.length > 3 ? [] : verbs);
  }
  if (options.length === 1 && view.full) {
    const said = t.mine(p.s, options[0], names);
    if (o.help && view.bigger) {
      const more = t.also(p.s, options[0], view.bigger, names);
      const both = said.map((x) => `${x} ${more}`);
      // A step to do before is lit on the table: the sentence always says it.
      return more && view.bigger.preValue ? both : more ? [...both, ...said] : said;
    }
    return said;
  }
  if (touched.length) return t.goOn(card, touched);
  const has = (x: Move['type']) => view.pool.some((m) => m.type === x && !m.preValue);
  const lay = options.some((m) => m.type === 'discard');
  // Without help, nothing on the table is named.
  return t.touchNext(card, { take: has('capture'), build: has('build'), raise: has('takeover'), lay }, o.help ? nearest(p, turn, view.pool, t) : {});
}
