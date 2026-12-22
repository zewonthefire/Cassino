// The game log in plain sentences, told from the person's side: "Tu prends…", "Ordinateur 1 prend…".
import { cardName, takeoverFrom, teamOf, type Move, type State } from '@kassino/engine';
import type { Dict } from '../i18n.ts';

export interface Who {
  /** Name of a seat as shown in the game. */
  nameOf: (seat: number) => string;
  /** Seats spoken to as "you" (the person in solo play; nobody in local play). */
  isYou: (seat: number) => boolean;
}

const list = (cards: readonly number[], t: Dict) => cards.map(cardName).join(t.verbs.and);

/** One sentence for a move. `s` is the state before the move. */
export function narrate(s: State, m: Move, who: Who, t: Dict): string {
  const n = t.narr;
  const me = s.toMove;
  const you = who.isYou(me);
  const card = cardName(m.card);
  const buildName = (b: { owner: number; value: number }) =>
    b.owner === me && !you ? n.theirOwn(b.value) : n.buildOf(who.isYou(b.owner), who.nameOf(b.owner), b.value);
  const team = (v: number) => s.builds.find((b) => b.value === v && teamOf(s, b.owner) === teamOf(s, me));

  // Which pile each stolen card came from: the pile it was on top of, in order.
  const piles = s.piles.map((p) => p.slice());
  const fromOf = (c: number) => {
    const p = piles.findIndex((x) => x.length > 0 && x[x.length - 1] === c);
    if (p >= 0) piles[p].pop();
    return p;
  };
  // Stolen cards grouped by the pile they came from (several piles in one turn are allowed).
  const steal = (cards: number[]) => {
    if (!cards.length) return '';
    const groups: { from: number; cards: number[] }[] = [];
    for (const c of cards) {
      const from = fromOf(c);
      const g = groups.find((x) => x.from === from);
      if (g) g.cards.push(c);
      else groups.push({ from, cards: [c] });
    }
    return groups
      .map((g, i) => {
        const pile = n.pileOf(who.isYou(g.from), who.nameOf(g.from));
        return i === 0 ? n.steal(you, list(g.cards, t), pile) : n.stealMore(list(g.cards, t), pile);
      })
      .join('');
  };

  let text = '';
  if (m.preValue > 0) text += n.pre(you, list(m.pre, t), m.preValue) + steal(m.preSteals) + n.then;
  let main: string;
  switch (m.type) {
    case 'capture': {
      const parts: string[] = [];
      if (m.take.length) parts.push(list(m.take, t));
      const b = s.builds.find((x) => x.value === m.value);
      if (b) parts.push(buildName(b));
      else if (m.preValue === m.value) parts.push(t.verbs.theBuild(m.value));
      main = n.capture(you, card, parts.join(t.verbs.and) || list(m.steals, t)) + steal(m.steals);
      break;
    }
    case 'build': {
      const target = team(m.value);
      const what = [...m.take];
      main = target
        ? n.augment(you, card, list(what, t), buildName(target))
        : what.length
          ? n.build(you, card, m.value, list(what, t))
          : n.buildAlone(you, card, m.value);
      main += steal(m.steals);
      if (target && target.sets + m.sets >= 2) main += n.lock;
      break;
    }
    case 'takeover': {
      const from = takeoverFrom(m);
      const target = s.builds.find((b) => b.value === from && teamOf(s, b.owner) !== teamOf(s, me))!;
      main = n.takeover(you, card, buildName(target), m.value);
      if (m.take.length) main += ` + ${list(m.take, t)}`;
      main += steal(m.steals);
      const join = s.builds.find((b) => b !== target && b.value === m.value && teamOf(s, b.owner) === teamOf(s, me));
      if (join) main += n.join(buildName(join));
      break;
    }
    case 'discard':
      main = n.discard(you, card);
      break;
  }
  return `${n.who(you, who.nameOf(me))} ${text}${main}.`;
}

/** Loose cards the last capturer sweeps when the game's last move is played (R18). */
export function sweptCount(before: State, m: Move): number {
  const used = new Set([...m.take, ...m.pre]);
  return before.loose.filter((c) => !used.has(c)).length + (m.type === 'discard' ? 1 : 0);
}
