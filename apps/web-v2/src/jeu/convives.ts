// Who sits where. A game knows a level per seat; the screen speaks of places around the table: you at the
// bottom, the next player on your right, your partner (or your only opponent) across, the last one on your left.
import { LEVELS } from '@kassino/bots';
import { teamOf } from '@kassino/engine';
import type { Lang } from '../textes.ts';
import type { Saved } from './partie.ts';
import { peopleOf, personaOf, type Drawing } from './personnages.ts';
import type { Cle } from '../styles/contrat.ts';

export type Players = 2 | 3 | 4;
export type Place = 'moi' | 'droite' | 'face' | 'gauche';

/** In the order they play, starting with you. */
const PLACES: Record<Players, Place[]> = { 2: ['moi', 'face'], 3: ['moi', 'droite', 'gauche'], 4: ['moi', 'droite', 'face', 'gauche'] };
export const placesOf = (players: Players): Place[] => PLACES[players];
export const placeOf = (seat: number, me: number, players: number): Place => PLACES[players as Players][(seat - me + players) % players];
export const seatAt = (place: Place, me: number, players: number): number => (me + PLACES[players as Players].indexOf(place)) % players;

export interface Guest {
  place: Place;
  level: string;
  name: Record<Lang, string>;
  /** Their drawing and their colours, in every look: "virgule", "virgule-bis" for the second one of the same level. */
  cle: Cle;
  /** Somebody on this phone who chose no face: their initial stands for it, in the colours of `cle`. */
  initiale?: string;
}

/**
 * With several others, three different characters unless the person chooses: the usual one on the right, the next
 * level on the left, and across the table, on your side, one more. The level on trial is never given unasked.
 */
export function usualAt(level: string, place: Place): string {
  const list = LEVELS.filter((x) => x !== 'deep') as string[];
  const i = list.indexOf(level);
  const near = list.filter((x) => x !== level).sort((a, b) => Math.abs(list.indexOf(a) - i) - Math.abs(list.indexOf(b) - i) || list.indexOf(b) - list.indexOf(a));
  return place === 'gauche' ? near[0] : place === 'face' ? near[1] : level;
}

/** The three people of a level: the same drawing in three skins, see base.css. */
const CLES = ['', '-bis', '-ter'];
/** The colour each of the three wears: the second ones all wear the same, the third ones borrow one. */
const colourOf = (drawing: Drawing, who: number) => ['own ' + drawing, 'bis', drawing === 'malice' ? 'own gourmand' : 'own malice'][who];

/**
 * The computers around the table, from the levels chosen for their places. A level always sends one of its own three
 * people, each with a name and a skin that never change: `turn`, one more at each new game, says who comes.
 * Two people never wear the same colour at one table: the next of the three comes instead. Two others take two
 * colours at most, so one of the three is always free.
 */
export function guestsAt(players: Players, levelAt: (p: Place) => string, turn = 0): Guest[] {
  const worn = new Set<string>();
  const out: Guest[] = [];
  const list = PLACES[players].slice(1).map((place) => ({ place, level: levelAt(place) }));
  for (const { place, level } of list) {
    const p = personaOf(level);
    const who = [0, 1, 2].map((x) => (turn + x) % 3).find((x) => !worn.has(colourOf(p.drawing, x)))!;
    worn.add(colourOf(p.drawing, who));
    out.push({ place, level, name: peopleOf(level)[who], cle: p.drawing + CLES[who] });
  }
  return out;
}

/** Somebody playing on this same phone: their number, and their name if they gave one. */
export interface Person {
  n: 1 | 2;
  name: string;
  /** The character whose face they borrow, if they chose one. */
  head?: string;
}
/** Without a face, two people are told apart by two colours that are never next to each other. */
const PEOPLE: Record<1 | 2, Cle> = { 1: 'malice', 2: 'gourmand' };
/** The first letter as it is read: an emoji is one letter, even when it is made of several signs. */
const initial = (name: string) => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(name)][0].segment : [...name][0]).toUpperCase();
/** With the face they chose, or a token with their initial. `level` starts with "@": nobody of ours. `other`: the second one with the same face takes another skin. */
export function personGuest(p: Person, other?: Person): Guest {
  const name = { fr: p.name || `Joueur ${p.n}`, en: p.name || `Player ${p.n}` };
  if (!p.head) return { place: 'face', level: '@', name, cle: PEOPLE[p.n], initiale: p.name ? initial(p.name) : `${p.n}` };
  return { place: 'face', level: '@', name, cle: personaOf(p.head).drawing + (p.n === 2 && other?.head === p.head ? '-bis' : '') };
}
/** Two people nobody could tell apart: "Pass the phone to Ana" has to say to which one. */
export const sameNames = (a: Person, b: Person) => (['fr', 'en'] as const).some((l) => personGuest(a).name[l].trim().toLowerCase() === personGuest(b).name[l].trim().toLowerCase());
export const personAt = (g: Pick<Saved, 'people'>, seat: number): Guest => personGuest(g.people![seat], g.people![1 - seat]);

export interface Table {
  players: Players;
  me: number;
  /** By seat; the person's own is null. */
  guests: (Guest | null)[];
  /** The seat across, on your side: four players only. */
  partner: number | null;
}

export function tableOf(g: Pick<Saved, 'players' | 'seat' | 'levels' | 'teams' | 'people' | 'turn'>): Table {
  const { players, seat: me } = g;
  if (g.people) return { players, me, guests: g.people.map((_, seat) => (seat === me ? null : personAt(g, seat))), partner: null };
  const around = guestsAt(players, (p) => g.levels[seatAt(p, me, players)], g.turn);
  const guests = g.levels.map((_, seat) => around.find((x) => x.place === placeOf(seat, me, players)) ?? null);
  const partner = g.teams.findIndex((team, seat) => seat !== me && team === g.teams[me]);
  return { players, me, guests, partner: partner < 0 ? null : partner };
}

/** Same side of the table. */
export const together = (s: { teams?: number[] }, a: number, b: number) => teamOf(s, a) === teamOf(s, b);
