// Who sits where. A game knows a level per seat; the screen speaks of places around the table: you at the
// bottom, the next player on your right, your partner (or your only opponent) across, the last one on your left.
import { LEVELS } from '@kassino/bots';
import { teamOf } from '@kassino/engine';
import type { Lang } from '../textes.ts';
import type { Saved } from './partie.ts';
import { personaOf } from './personnages.ts';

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
  colour: string;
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

/** Colours of the seats, for a character already sitting at the table; then what is left, if that one is taken too. */
const SEAT_COLOURS: Record<Place, string> = { moi: '#FFFDF8', droite: '#FF7D66', gauche: '#7CCBEA', face: '#F0A35E' };
export const SPARE_COLOURS = [SEAT_COLOURS.droite, SEAT_COLOURS.gauche, SEAT_COLOURS.face, '#6FD0BF', '#F7A8D0'];
const AGAIN: Record<Lang, string[]> = { fr: ['', ' bis', ' ter'], en: ['', ' II', ' III'] };

/**
 * The computers around the table, from the levels chosen for their places. The same character may sit twice:
 * the second one takes the colour of its seat and says so in its name.
 */
export function guestsAt(players: Players, levelAt: (p: Place) => string): Guest[] {
  const out: Guest[] = [];
  const list = PLACES[players].slice(1).map((place) => ({ place, level: levelAt(place) }));
  // First the characters in their own colour, so that nobody else takes it.
  const own = new Set(list.map((x) => personaOf(x.level).colour));
  for (const { place, level } of list) {
    const p = personaOf(level);
    const n = out.filter((g) => g.level === level).length;
    const taken = (c: string) => own.has(c) || out.some((g) => g.colour === c);
    const colour = n === 0 ? p.colour : [SEAT_COLOURS[place], ...SPARE_COLOURS].find((c) => !taken(c)) ?? SEAT_COLOURS[place];
    out.push({ place, level, name: { fr: p.name.fr + AGAIN.fr[n], en: p.name.en + AGAIN.en[n] }, colour });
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
const PEOPLE_COLOURS = { 1: SEAT_COLOURS.droite, 2: SEAT_COLOURS.gauche };
/** The first letter as it is read: an emoji is one letter, even when it is made of several signs. */
const initial = (name: string) => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(name)][0].segment : [...name][0]).toUpperCase();
/** Drawn as a round token with their initial, or with the face they chose: `level` starts with "@", or "@=" (see Face). */
export function personGuest(p: Person): Guest {
  const name = { fr: p.name || `Joueur ${p.n}`, en: p.name || `Player ${p.n}` };
  return { place: 'face', level: p.head ? `@=${p.head}` : `@${p.name ? initial(p.name) : p.n}`, name, colour: PEOPLE_COLOURS[p.n] };
}
/** Two people nobody could tell apart: "Pass the phone to Ana" has to say to which one. */
export const sameNames = (a: Person, b: Person) => (['fr', 'en'] as const).some((l) => personGuest(a).name[l].trim().toLowerCase() === personGuest(b).name[l].trim().toLowerCase());
export const personAt = (g: Pick<Saved, 'people'>, seat: number): Guest => personGuest(g.people![seat]);

export interface Table {
  players: Players;
  me: number;
  /** By seat; the person's own is null. */
  guests: (Guest | null)[];
  /** The seat across, on your side: four players only. */
  partner: number | null;
}

export function tableOf(g: Pick<Saved, 'players' | 'seat' | 'levels' | 'teams' | 'people'>): Table {
  const { players, seat: me } = g;
  if (g.people) return { players, me, guests: g.people.map((_, seat) => (seat === me ? null : personAt(g, seat))), partner: null };
  const around = guestsAt(players, (p) => g.levels[seatAt(p, me, players)]);
  const guests = g.levels.map((_, seat) => around.find((x) => x.place === placeOf(seat, me, players)) ?? null);
  const partner = g.teams.findIndex((team, seat) => seat !== me && team === g.teams[me]);
  return { players, me, guests, partner: partner < 0 ? null : partner };
}

/** Same side of the table. */
export const together = (s: { teams?: number[] }, a: number, b: number) => teamOf(s, a) === teamOf(s, b);
