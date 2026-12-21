import { RANK, cardName, ownBuild, type Move, type State } from '@kassino/engine';
import type { Dict } from '../i18n.ts';

const names = (cards: readonly number[], t: Dict) => cards.map(cardName).join(t.verbs.and);

/** A move in words, for the move picker, the log and hints. `s` is the state before the move. */
export function describeMove(s: State, m: Move, t: Dict): string {
  const v = t.verbs;
  const card = cardName(m.card);
  let pre = '';
  if (m.preValue > 0) pre = v.pre(names([...m.pre, ...m.preSteals], t), m.preValue);
  const steals = m.steals.length ? v.steal(names(m.steals, t)) : '';
  let main: string;
  switch (m.type) {
    case 'capture': {
      const parts: string[] = [];
      if (m.take.length || m.steals.length) parts.push(names([...m.take, ...m.steals], t));
      if (s.builds.some((b) => b.value === m.value) || m.preValue === m.value) parts.push(v.theBuild(m.value));
      main = v.capture(card, parts.join(t.verbs.and));
      break;
    }
    case 'build': {
      const extra = [...m.take, ...m.steals];
      const mine = ownBuild(s, s.toMove);
      if (mine) main = v.augment(card, m.value, names(extra, t));
      else main = extra.length ? v.build(card, m.value, names(extra, t)) : v.buildAlone(card, m.value);
      break;
    }
    case 'takeover':
      main = v.takeover(card, m.value - RANK[m.card], m.value);
      break;
    case 'discard':
      main = v.discard(card);
      break;
  }
  return pre + (pre ? main.charAt(0).toLowerCase() + main.slice(1) : main) + steals;
}

/** Table items a move uses, as keys: L:<card> loose, B:<value> build, P:<card> pile card. */
export function moveItems(s: State, m: Move): Set<string> {
  const items = new Set<string>();
  for (const c of m.take) items.add(`L:${c}`);
  for (const c of m.pre) items.add(`L:${c}`);
  for (const c of m.steals) items.add(`P:${c}`);
  for (const c of m.preSteals) items.add(`P:${c}`);
  const mine = ownBuild(s, s.toMove);
  if (m.type === 'capture' && s.builds.some((b) => b.value === m.value)) items.add(`B:${m.value}`);
  if (m.type === 'build' && mine) items.add(`B:${mine.value}`);
  if (m.type === 'takeover') items.add(`B:${m.value - RANK[m.card]}`);
  if (m.preValue > 0 && mine) items.add(`B:${mine.value}`);
  return items;
}
