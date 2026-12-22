import { POINTS, RANK, cardName, ownBuild, takeoverFrom, teamOf, type Move, type State } from '@kassino/engine';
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
      if (teamBuild(s, m.value)) main = v.augment(card, m.value, names(extra, t));
      else main = extra.length ? v.build(card, m.value, names(extra, t)) : v.buildAlone(card, m.value);
      break;
    }
    case 'takeover':
      main = v.takeover(card, takeoverFrom(m), m.value) + (m.take.length ? ` + ${names(m.take, t)}` : '');
      break;
    case 'discard':
      main = v.discard(card);
      break;
  }
  // A take-over to the value of your own build joins the two (you own one build at most).
  const merge = m.type === 'takeover' && (teamBuild(s, m.value) || m.preValue === m.value) ? v.mergeOwn(m.value) : '';
  return pre + (pre ? main.charAt(0).toLowerCase() + main.slice(1) : main) + steals + merge;
}

/** The mover's build (own or partner's) of that value, which a build move grows or a take-over joins. */
function teamBuild(s: State, value: number) {
  return s.builds.find((b) => b.value === value && teamOf(s, b.owner) === teamOf(s, s.toMove));
}

/**
 * Items a move uses without the player having to point at them: the build a capture must take anyway,
 * and the player's own build that a build move or table sets go into.
 */
export function implicitItems(s: State, m: Move): Set<string> {
  const out = new Set<string>();
  const mine = ownBuild(s, s.toMove);
  if (m.type === 'capture' && s.builds.some((b) => b.value === m.value)) out.add(`B:${m.value}`);
  if (((m.type === 'build' && mine?.value === m.value) || m.preValue > 0) && mine) out.add(`B:${mine.value}`);
  // A take-over to your own build's value merges the two; pointing at your build is optional.
  if (m.type === 'takeover' && mine && mine.value === m.value) out.add(`B:${mine.value}`);
  // Your partner's build that a build move grows or a take-over joins.
  if ((m.type === 'build' || m.type === 'takeover') && teamBuild(s, m.value)) out.add(`B:${m.value}`);
  return out;
}

/** Why a hand card dropped on a target gives no legal move, in words, when a common reason applies. */
export function dropRefusal(s: State, card: number, target: string, t: Dict): string {
  const me = s.toMove;
  const [kind, raw] = target.split(':');
  const n = Number(raw);
  const rank = RANK[card];
  const holds = (v: number) => s.hands[me].some((c) => c !== card && RANK[c] === v);
  if (kind === 'B') {
    const b = s.builds.find((x) => x.value === n);
    if (!b) return t.refuse.generic;
    if (b.owner === me) return t.refuse.ownBuild(n);
    if (teamOf(s, b.owner) === teamOf(s, me) && rank !== n) return t.refuse.partnerBuild(n);
    if (b.sets >= 2) return t.refuse.locked(n);
    if (n + rank > 10) return t.refuse.over10;
    if (!holds(n + rank)) return t.refuse.needCard(n + rank);
    return t.refuse.generic;
  }
  if (kind === 'L') {
    const sum = rank + RANK[n];
    if (rank !== RANK[n] && sum <= 10 && !holds(sum)) return t.refuse.needCard(sum);
    return t.refuse.generic;
  }
  if (kind === 'P') return t.refuse.steal;
  return t.refuse.generic;
}

/** Why the current selection gives no legal move, in words. */
export function explainSelection(s: State, card: number | null, items: Set<string>, t: Dict): string {
  const me = s.toMove;
  const keys = [...items];
  const steal = keys.find((k) => k.startsWith('P:'));
  const buildKey = keys.find((k) => k.startsWith('B:'));
  const build = buildKey ? s.builds.find((b) => b.value === Number(buildKey.slice(2))) : undefined;
  if (steal) {
    // Which pile each stolen card sits on.
    const pileOf = (c: number) => s.piles.findIndex((p) => p.includes(c));
    const stolen = keys.filter((k) => k.startsWith('P:')).map((k) => pileOf(Number(k.slice(2))));
    if (stolen.some((p) => p >= 0 && teamOf(s, p) === teamOf(s, me))) return t.refuse.stealPartner;
    if (build && build.owner !== me) return t.refuse.stealOppBuild;
    if (build && build.owner === me) return t.refuse.stealJoin(build.value);
    return t.refuse.steal;
  }
  if (card !== null && buildKey) return dropRefusal(s, card, buildKey, t);
  const loose = keys.find((k) => k.startsWith('L:'));
  if (card !== null && loose) return dropRefusal(s, card, loose, t);
  if (card !== null && items.size === 0) return t.refuse.cardStuck;
  return t.refuse.generic;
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
  if (m.type === 'build' && mine && mine.value === m.value) items.add(`B:${mine.value}`);
  if (m.type === 'takeover') items.add(`B:${takeoverFrom(m)}`);
  if (m.type === 'takeover' && mine && mine.value === m.value) items.add(`B:${mine.value}`);
  if ((m.type === 'build' || m.type === 'takeover') && teamBuild(s, m.value)) items.add(`B:${m.value}`);
  if (m.preValue > 0 && mine) items.add(`B:${mine.value}`);
  return items;
}

/** What a move brings, in one plain sentence, for the help mode's list of possible moves. */
export function explainMove(s: State, m: Move, t: Dict): string {
  const e = t.explain;
  switch (m.type) {
    case 'capture': {
      const won = [m.card, ...m.take, ...m.steals];
      for (const b of s.builds) if (b.value === m.value) won.push(...b.cards);
      if (m.preValue === m.value) won.push(...m.pre, ...m.preSteals);
      const pts = won.reduce((n, c) => n + POINTS[c], 0);
      return e.capture(won.length, pts) + (m.steals.length ? ` ${e.steal(new Set(m.steals.map((c) => s.piles.findIndex((p) => p.includes(c)))).size)}` : '');
    }
    case 'build': {
      const b = s.builds.find((x) => x.value === m.value && teamOf(s, x.owner) === teamOf(s, s.toMove));
      const sets = (b ? b.sets : 0) + m.sets;
      return (sets >= 2 ? e.buildLocked(m.value) : e.build(m.value)) + (m.steals.length ? ` ${e.steal(new Set(m.steals.map((c) => s.piles.findIndex((p) => p.includes(c)))).size)}` : '');
    }
    case 'takeover':
      return e.takeover(m.value) + (m.steals.length ? ` ${e.steal(new Set(m.steals.map((c) => s.piles.findIndex((p) => p.includes(c)))).size)}` : '');
    case 'discard':
      return e.discard;
  }
}
