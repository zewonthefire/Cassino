// Table talk: what the computer players say out loud after a move, and the cries Alex asked for.
// - slap: a computer makes a big play against your side (takes your build, or wins 5 cards or more):
//   a loud card slap "comme dans les townships".
// - burned: a computer's build is captured or taken over: it cries "Ebanaaah !".
// - haibo: a surprise (a whole table swept, two cards stolen in one turn): "Haïbo !".
// - hint: at 4 players, the computer partner says which build it keeps for the team (public facts only,
//   never its hand).
// - announce: a computer lays a card alone as a build and says so (Alex: the build must be announced).
// Bots never read these phrases. Only the three orders to a computer partner (packages/bots/src/orders.ts) change how
// computers play: the partner follows them, and the opponents hear them.
import { takeoverFrom, teamOf, type Move, type State } from '@kassino/engine';
import { sweptCount } from './narrate.ts';

export type TalkKind = 'slap' | 'burned' | 'haibo' | 'hint' | 'announce';

export interface TalkEvent {
  kind: TalkKind;
  /** The computer seat that speaks. */
  speaker: number;
  /** Which phrase of the kind's list, chosen from the move so the journal shows the same one again. */
  pick: number;
  /** Build value, for hints and announcements. */
  value?: number;
}

/** Cards won by a capture: the played card, loose cards, stolen cards, the captured build, sets moved first. */
export function cardsWon(before: State, m: Move): number {
  if (m.type !== 'capture') return 0;
  const build = before.builds.find((b) => b.value === m.value);
  return 1 + m.take.length + m.steals.length + m.preSteals.length + m.pre.length + (build ? build.cards.length : 0);
}

/** The opposing build a move captures or takes over, if any. */
export function victimBuild(before: State, seat: number, m: Move) {
  const side = teamOf(before, seat);
  if (m.type === 'capture') return before.builds.find((b) => b.value === m.value && teamOf(before, b.owner) !== side);
  if (m.type === 'takeover') return before.builds.find((b) => b.value === takeoverFrom(m) && teamOf(before, b.owner) !== side);
  return undefined;
}

/** Seat whose pile the first stolen card came from. */
function stealVictim(before: State, m: Move): number {
  const c = m.preSteals[0] ?? m.steals[0];
  if (c === undefined) return -1;
  return before.piles.findIndex((p) => p.length > 0 && p[p.length - 1] === c);
}

/** At most one line per move. humans: the seats people play; computers are the others. */
export function talkFor(before: State, seat: number, m: Move, humans: number[]): TalkEvent | null {
  const n = before.hands.length;
  const isBot = (x: number) => x >= 0 && !humans.includes(x);
  if (humans.length !== 1) return null; // two people on one device: no computer to talk
  const you = humans[0];
  const yourSide = teamOf(before, you);
  const pick = m.card + before.loose.length + m.take.length;

  const victim = victimBuild(before, seat, m);
  if (victim) {
    if (isBot(victim.owner) && teamOf(before, victim.owner) !== yourSide) return { kind: 'burned', speaker: victim.owner, pick };
    if (teamOf(before, victim.owner) === yourSide && isBot(seat)) return { kind: 'slap', speaker: seat, pick };
  }

  const steals = m.steals.length + m.preSteals.length;
  const otherBuilds = before.builds.filter((b) => !(m.type === 'capture' && b.value === m.value));
  const swept = m.type === 'capture' && sweptCount(before, m) === 0 && otherBuilds.length === 0 && before.loose.length + before.builds.length >= 3;
  if (steals >= 2 || swept) {
    const robbed = stealVictim(before, m);
    if (isBot(seat) && robbed >= 0 && teamOf(before, robbed) === yourSide) return { kind: 'slap', speaker: seat, pick };
    // Someone not on the mover's side gasps: the robbed computer first, else the next computer seat.
    let speaker = isBot(robbed) && teamOf(before, robbed) !== teamOf(before, seat) ? robbed : -1;
    for (let k = 1; speaker < 0 && k < n; k++) {
      const x = (seat + k) % n;
      if (isBot(x) && teamOf(before, x) !== teamOf(before, seat)) speaker = x;
    }
    if (speaker >= 0) return { kind: 'haibo', speaker, pick };
  }

  if (isBot(seat) && teamOf(before, seat) !== yourSide && cardsWon(before, m) >= 5) return { kind: 'slap', speaker: seat, pick };

  // A card laid alone as a build is announced out loud.
  if (isBot(seat) && m.type === 'build' && m.take.length + m.steals.length === 0 && !before.builds.some((b) => b.value === m.value)) {
    return { kind: 'announce', speaker: seat, pick, value: m.value };
  }

  // Four players: the computer partner names the build it just made for the team.
  if (n === 4 && isBot(seat) && teamOf(before, seat) === yourSide && m.type === 'build' && !before.builds.some((b) => b.owner === seat)) {
    return { kind: 'hint', speaker: seat, pick, value: m.value };
  }
  return null;
}

/** Quick phrases the person can say, and what a computer answers. Keys into t.talk.quick / t.talk.reply. */
export const QUICK = ['wellPlayed', 'haibo', 'eish', 'hurry', 'ebanah', 'partner'] as const;
export type Quick = (typeof QUICK)[number];

/** The words of a talk event, in the interface language. */
export function talkText(ev: TalkEvent, t: { talk: { slap: string[]; burned: string[]; haibo: string[]; hint: (v: number) => string; announce: (v: number) => string } }): string {
  if (ev.kind === 'hint') return t.talk.hint(ev.value ?? 0);
  if (ev.kind === 'announce') return t.talk.announce(ev.value ?? 0);
  const list = t.talk[ev.kind];
  return list[ev.pick % list.length];
}
