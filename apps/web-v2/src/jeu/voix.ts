// Who says what, and when. Alex's cries come first (« Haïbo ! », « Ebanaaah ! », the slap), then, rarely,
// a line of character. Worked out from the list of moves alone, so a resumed game says the same things.
import { teamOf } from '@kassino/engine';
import { cardsWon, talkFor, victimBuild } from '../../../web/src/game/talk.ts';
import type { Entry } from './partie.ts';
import type { LineKind } from './personnages.ts';

export interface Voice {
  /** A cry, shown large. */
  cry?: 'haibo' | 'ebanah';
  /** A line of character: kind, and which of its two lines. */
  line?: { kind: LineKind; pick: number };
  /** The township slap: a computer's big move against you. */
  slap?: boolean;
  announce?: number;
}

/** Lines of character per game, besides the first and the last. */
export const MAX_LINES = 3;
/** Moves between two lines, so that they stay rare. */
const PAUSE = 4;

export function voices(log: readonly Entry[], me: number, level: string): Voice[] {
  const said = new Set<string>();
  let lines = 0;
  let lastLine = -PAUSE;
  let burned = false;
  const out: Voice[] = [];
  log.forEach((e, i) => {
    const v: Voice = {};
    const { before, seat, move } = e;
    const ev = talkFor(before, seat, move, [me]);
    if (ev?.kind === 'slap') v.slap = true;
    if (ev?.kind === 'haibo') v.cry = 'haibo';
    if (ev?.kind === 'announce') v.announce = ev.value;
    const say = (kind: LineKind) => {
      if (lines >= MAX_LINES || i - lastLine < PAUSE) return;
      const pick = [move.card % 2, 1 - (move.card % 2)].find((k) => !said.has(`${kind}${k}`));
      if (pick === undefined) return;
      said.add(`${kind}${pick}`);
      lines++;
      lastLine = i;
      v.line = { kind, pick };
    };
    const victim = victimBuild(before, seat, move);
    const robbed = seat === me && move.steals.length + move.preSteals.length > 0;
    if (seat === me && victim && teamOf(before, victim.owner) !== teamOf(before, me)) {
      if (!burned) {
        burned = true;
        v.cry = 'ebanah';
      } else say('burned');
    } else if (!v.cry && robbed && (level === 'rookie' || level === 'casual')) say('burned');
    else if (!v.cry && seat !== me) {
      if (move.steals.length + move.preSteals.length) say('steal');
      else if (cardsWon(before, move) >= 5) say('capture');
    }
    out.push(v);
  });
  return out;
}
