// Who says what, and when. Alex's cries come first (« Haïbo ! », « Ebanaaah ! », the slap), then, rarely,
// a line of character. Worked out from the list of moves alone, so a resumed game says the same things.
import { teamOf } from '@kassino/engine';
import { cardsWon, talkFor, victimBuild } from '../../../web/src/game/talk.ts';
import type { Entry } from './partie.ts';
import type { LineKind } from './personnages.ts';

export interface Voice {
  /** A cry, shown large, and the seat it comes from. */
  cry?: { kind: 'haibo' | 'ebanah'; seat: number };
  /** A line of character: whose, which kind, and which of its two lines. */
  line?: { seat: number; kind: LineKind; pick: number };
  /** The township slap: a computer's big move against you. */
  slap?: boolean;
  announce?: number;
}

/** Lines of character per game for the whole table, besides the first and the last. */
export const MAX_LINES = 3;
/** Moves of the person between two lines, so that they stay rare. */
const PAUSE = 2;

/** `levels`: by seat, empty for a person. With two people on one phone no line is made up for them: their bubble tells their move, or what they said. */
export function voices(log: readonly Entry[], me: number, levels: readonly string[]): Voice[] {
  const bots = levels.flatMap((l, seat) => (l ? [seat] : []));
  const people = levels.flatMap((l, seat) => (l ? [] : [seat]));
  const said = new Set<string>();
  const pause = PAUSE * levels.length;
  let lines = 0;
  let lastLine = -pause;
  let burned = false;
  return log.map((e, i): Voice => {
    const v: Voice = {};
    const { before, seat, move } = e;
    if (!bots.length) return v;
    const foe = (x: number) => teamOf(before, x) !== teamOf(before, me);
    const ev = talkFor(before, seat, move, people);
    if (ev?.kind === 'slap') v.slap = true;
    if (ev?.kind === 'haibo') v.cry = { kind: 'haibo', seat: ev.speaker };
    if (ev?.kind === 'announce') v.announce = ev.value;
    const say = (kind: LineKind, who: number) => {
      // Your partner never teases.
      if (!foe(who) || lines >= MAX_LINES || i - lastLine < pause) return;
      const pick = [move.card % 2, 1 - (move.card % 2)].find((k) => !said.has(`${levels[who]}${kind}${k}`));
      if (pick === undefined) return;
      said.add(`${levels[who]}${kind}${pick}`);
      lines++;
      lastLine = i;
      v.line = { seat: who, kind, pick };
    };
    const victim = victimBuild(before, seat, move);
    const stolen = move.steals.length + move.preSteals.length;
    if (seat === me && victim && foe(victim.owner)) {
      if (!burned) {
        burned = true;
        v.cry = { kind: 'ebanah', seat: victim.owner };
      } else say('burned', victim.owner);
    } else if (!v.cry && seat === me && stolen) {
      const robbed = before.piles.findIndex((p) => p.includes([...move.preSteals, ...move.steals][0]));
      if (levels[robbed] === 'rookie' || levels[robbed] === 'casual') say('burned', robbed);
    } else if (!v.cry && seat !== me) {
      if (stolen) say('steal', seat);
      else if (cardsWon(before, move) >= 5) say('capture', seat);
    }
    return v;
  });
}
