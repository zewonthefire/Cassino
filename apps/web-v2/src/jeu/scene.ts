// Moves told beat by beat, on two layers of the game: one over everything, one inside the cases. The game is already
// played; the screen catches up, one move at a time. What flies is a copy, placed in the game's own units, so that
// enlarging the game never matters. Only transform and opacity move.
import { takeoverFrom, type Move } from '@kassino/engine';
import { styleCourant } from '../styles/charger.ts';
import { CH, CW, type Cle } from '../styles/contrat.ts';
import type { Place } from './convives.ts';
import { dessus, menue, type Geometrie, type Petite } from './plan.ts';
import { play as sound, type Cue } from './son.ts';

const never = new Promise<never>(() => {});
/** The curves of mouvement.md. */
export const GLISSE = 'cubic-bezier(.3,0,.2,1)';
export const ARRIVE = 'cubic-bezier(.2,.8,.2,1)';
export const PART = 'cubic-bezier(.4,0,.7,.4)';
export const REBOND = 'cubic-bezier(.3,1.5,.5,1)';

export interface Etat {
  x: number;
  y: number;
  r: number;
  s: number;
}
export interface Copy {
  el: HTMLElement;
  now: Etat;
}
/** Which drawing of its face a card has at some place: the usual one, the small one, or the one on top of a pile. */
const faceOf = (small: Petite | null | undefined) => (!small ? '' : small.cl.includes('tas') ? 'menue tas' : 'menue');

/** Where something of the game stands: what `forme` wrote. */
export function etatDe(el: HTMLElement): Etat {
  const f = el.style.transform;
  const n = (k: RegExp, or: number) => Number(k.exec(f)?.[1] ?? or);
  return { x: n(/translate\((-?[\d.]+)px/, 0), y: n(/translate\(-?[\d.]+px, (-?[\d.]+)px/, 0), r: n(/rotate\((-?[\d.]+)deg/, 0), s: n(/scale\((-?[\d.]+)/, 1) };
}
/** Always the same three functions, so that the browser slides each one. */
const pose = (e: Etat) => `translate(${e.x.toFixed(2)}px, ${e.y.toFixed(2)}px) rotate(${e.r.toFixed(2)}deg) scale(${e.s.toFixed(4)})`;

/** One clock for every wait and every animation: speeding up or leaving acts on all of them at once. */
export class Stage {
  layer: HTMLElement;
  /** Between the back of the cases and their front. */
  inside: HTMLElement;
  /** ?vitesse=4, for the tests. */
  speed: number;
  /** The pace the person chose. What follows their finger, or presses nobody, ignores it: `own`. */
  pace: number;
  private hurried = false;
  private left = false;
  private running = new Map<Animation, boolean>();
  private hidden: HTMLElement[] = [];
  still: boolean;

  constructor(layer: HTMLElement, inside: HTMLElement, speed: number, pace: number) {
    this.layer = layer;
    this.inside = inside;
    this.speed = speed;
    this.pace = pace;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  rate = (own = false) => this.speed * (own ? 1 : this.pace) * (this.hurried ? 4 : 1);

  /** Touching the table during the opponent's move: the rest of it goes four times faster. */
  hurry() {
    this.hurried = true;
    for (const [a, own] of this.running) a.updatePlaybackRate(this.rate(own));
  }
  calm() {
    this.hurried = false;
  }
  /** Leaving the game: nothing that was waiting ever goes on. */
  leave() {
    this.left = true;
    for (const a of this.running.keys()) a.cancel();
    this.clear();
  }

  run(el: HTMLElement, frames: Keyframe[], ms: number, easing = GLISSE, delay = 0, fill: FillMode = 'both', own = false): Promise<void> {
    if (this.left) return never;
    const a = el.animate(frames, { duration: Math.max(1, ms), delay, easing, fill });
    a.playbackRate = this.rate(own);
    this.running.set(a, own);
    return a.finished.then(
      () => {
        this.running.delete(a);
        return this.left ? never : undefined;
      },
      () => never,
    );
  }
  wait(ms: number): Promise<void> {
    return this.run(this.layer, [{ visibility: 'visible' }, { visibility: 'visible' }], ms, 'linear', 0, 'none');
  }

  /** Until clear(). */
  hide(el: HTMLElement) {
    el.style.visibility = 'hidden';
    this.hidden.push(el);
  }
  /** A copy of something in the game, ready to fly; the original is hidden until clear(). */
  copy(el: HTMLElement, hide = true): Copy {
    const c = el.cloneNode(true) as HTMLElement;
    for (const k of ['id', 'data-item', 'data-hand', 'data-rove', 'aria-pressed']) c.removeAttribute(k);
    for (const x of c.querySelectorAll('button')) x.remove();
    for (const x of c.querySelectorAll<HTMLElement>('.pose')) x.style.transform = '';
    c.setAttribute('aria-hidden', 'true');
    c.tabIndex = -1;
    c.style.visibility = '';
    c.classList.add('vol-copie');
    this.layer.appendChild(c);
    if (hide) this.hide(el);
    const now = etatDe(el);
    c.style.transform = pose(now);
    return { el: c, now };
  }
  /** A card that was not in the game yet. `back`: seen from behind, and only the back is drawn when no card is named; `ring`: whose pile it comes from. */
  card(c: string, now: Etat, o: { back?: boolean; ring?: Cle; inside?: boolean; small?: Petite | null } = {}): Copy {
    const el = document.createElement('div');
    el.className = `carte vol-copie${o.ring ? ` cerclee de-${o.ring}` : ''}${o.back ? ' a-dos' : ''}${o.small ? ` ${o.small.cl}` : ''}`;
    if (o.small) el.style.setProperty('--rang', o.small.rang);
    el.setAttribute('aria-hidden', 'true');
    const { recto, verso } = styleCourant();
    el.innerHTML = `<span class="pose"><span class="flip">${c && recto(c, undefined, undefined, faceOf(o.small))}${o.back ? verso() : ''}</span></span>`;
    el.style.transform = pose(now);
    (o.inside ? this.inside : this.layer).appendChild(el);
    return { el, now };
  }
  /** On its way to a place where it is drawn otherwise, small or on top of a pile: that drawing comes over the one it has. */
  shrink(c: Copy, name: string, small: Petite | null, delay = 0): void {
    const over = document.createElement('span');
    const has = [...c.el.querySelectorAll('.flip > .recto, .fondu > .recto')].at(-1)!;
    const [now, next] = [has.classList.contains('tas') ? 'menue tas' : has.classList.contains('menue') ? 'menue' : '', faceOf(small)];
    // A small card is not drawn large again on its way to a larger place; from a pile it is, its star goes back to its corner.
    if (now === next || (now === 'menue' && !next)) return;
    over.className = 'fondu';
    if (small) over.style.setProperty('--rang', small.rang);
    over.innerHTML = styleCourant().recto(name, undefined, undefined, next);
    c.el.querySelector('.pose')!.appendChild(over);
    void this.run(over, [{ opacity: 0 }, { opacity: 1 }], 140, 'linear', delay);
  }
  /** Shows its face: the back until it stands on its edge, the face from there on. */
  async turn(c: Copy, ms: number, delay: number): Promise<void> {
    const flip = c.el.querySelector<HTMLElement>('.flip')!;
    const swap = (from: number): Keyframe[] => [{ opacity: from }, { opacity: from, offset: 0.5 }, { opacity: 1 - from, offset: 0.5 }, { opacity: 1 - from }];
    const time = this.still ? 1 : ms;
    await Promise.all([
      this.run(flip, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], time, GLISSE, delay),
      this.run(flip.querySelector<HTMLElement>(':scope > .recto')!, swap(0), time, GLISSE, delay),
      this.run(flip.querySelector<HTMLElement>(':scope > .verso')!, swap(1), time, GLISSE, delay),
    ]);
  }

  /** Moves a copy. Reduced motion: it fades, changes place half way and comes back, in the same time. */
  async fly(c: Copy, to: Partial<Etat>, ms: number, o: { easing?: string; delay?: number } = {}): Promise<void> {
    const [from, end] = [pose(c.now), { ...c.now, ...to }];
    c.now = end;
    await this.run(c.el, this.way(from, pose(end)), ms, this.still ? 'linear' : (o.easing ?? GLISSE), o.delay);
  }
  private way(from: string, to: string): Keyframe[] {
    if (!this.still) return [{ transform: from }, { transform: to }];
    return [{ transform: from, opacity: 1 }, { transform: from, opacity: 0, offset: 0.5 }, { transform: to, opacity: 0, offset: 0.5 }, { transform: to, opacity: 1 }];
  }
  /** What is hit answers: a little larger, then back, from its middle. */
  beat(c: Copy, ms: number, by = 1.06): void {
    if (this.still) return;
    const grown = { ...c.now, s: c.now.s * by, x: c.now.x - (c.el.offsetWidth * c.now.s * (by - 1)) / 2, y: c.now.y - (c.el.offsetHeight * c.now.s * (by - 1)) / 2 };
    void this.run(c.el, [{ transform: pose(c.now) }, { transform: pose(grown) }, { transform: pose(c.now) }], ms, 'linear');
  }

  /** Changes the page, and slides to its new place whatever was there already. */
  glide(root: HTMLElement, selector: string, change: () => void, ms: number): void {
    const key = (el: HTMLElement) => el.dataset.hand ?? el.dataset.item;
    const was = new Map([...root.querySelectorAll<HTMLElement>(selector)].map((el) => [key(el), el.style.transform]));
    change();
    if (this.left) return;
    for (const el of root.querySelectorAll<HTMLElement>(selector)) {
      const from = was.get(key(el));
      if (from && from !== el.style.transform) void this.run(el, this.way(from, el.style.transform), ms, this.still ? 'linear' : GLISSE, 0, 'none', true);
    }
  }

  /** Removes every copy and shows the page's own cards again. */
  clear() {
    for (const layer of [this.layer, this.inside]) for (const c of [...layer.querySelectorAll('.vol-copie')]) c.remove();
    for (const el of this.hidden) el.style.visibility = '';
    this.hidden = [];
  }
}

// ---------------------------------------------------------------- one move

/** Milliseconds, at the normal pace (mouvement.md of the validated mock-up, « En jeu »). */
const T = {
  /** The light has left for the next player: they play. */
  light: 110,
  /** Somebody's card, seen from behind, which turns over on its way; the person's own. */
  play: 280, turn: 180, turnAt: 75, mine: 300,
  /** It has fallen; what it hits answers; a build opens into its cards. */
  land: 20, beat: 100, open: 90,
  /** A card out of a case, then on its way to the capture; from one theft to the next, closer from the third on. The rest of the move starts while the last one is still on its way. */
  out: 150, steal: 390, theft: 240, theftNext: 150, follow: 260,
  /** Everything opens on the side of whoever takes, one card after the other, and stays to be read. */
  spread: 190, spreadGap: 30, read: 180, readMine: 200, readDuel: 420,
  /** One card to its case, from one to the next, all of them at most, then in it. */
  away: 160, awayGap: 45, awayAll: 180, drop: 100,
  /** Cards that join a build; those of a build taken over; then it is born. */
  join: 240, joinGap: 30, raise: 280, raiseGap: 50, born: 150,
  /** A case takes the shock. */
  shock: 170,
  /** Before the next player: the trace appears, the numbers change. A move that was long to tell has been read already. */
  after: 380, afterLong: 160,
} as const;
/** What slides on the board and in the hand once a card is played: it presses nobody, at any pace. */
export const SLIDE = 300;

/** With several others: how long a move is the last one told, at least, before the next one is. */
export const READ = 1300;
/** What is left to wait before the next player starts, `since` milliseconds of play after the last sentence came up. */
export const restOf = (since: number): number => Math.max(since < READ ? T.after : T.afterLong, READ - T.light - since);
/** From the end of a move to the next player's card. One opponent takes the time to think. */
export const pauseOf = (round: boolean): number => (round ? T.light : 450);

export interface MoveScene {
  root: HTMLElement;
  g: Geometrie;
  move: Move;
  place: Place;
  /** The card on top of their pile once a capture is in it. */
  top: number | undefined;
  /** The person's own move: they already know it. */
  mine: boolean;
  /** Two or three others in a row; one opponent leaves more time to read. */
  round: boolean;
  /** Where the hand of whoever plays is. */
  fist: Etat;
  name: (card: number) => string;
  /** Whose pile a card comes from. */
  from: (card: number) => { place: Place; cle: Cle };
  /** Takes a card off the top of a pile on screen, so that the one beneath shows. */
  peel: (card: number) => void;
  /** The first stolen card leaves: what it costs shows. */
  onTheft: () => void;
  /** The board makes room for one card more, while it falls: never before. */
  room: () => void;
  /** Where a card laid will lie; where the cards of a build will. */
  slot: () => Etat;
  inBuild: (card: number) => Etat;
  /** The cards of a build on the table, at the places its drawing gives them. */
  open: (value: number) => { card: number; at: Etat }[];
  /** The card leaves: the sentence tells the move. */
  onPlay: () => void;
  /** The card hits. */
  onStrike: () => void;
  /** The township slap. */
  hard: boolean;
}

const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel);

/** The card that hits; each stolen card then has its own slide. */
export function cueOf(m: Move): Cue {
  if (m.type === 'takeover') return 'reprise';
  return m.type === 'capture' ? 'prise' : m.type === 'build' ? 'construction' : 'pose';
}

/** Stolen cards told one after the other; past five, together. */
const STEPS = 5;
/** When the `i`th one leaves, after the first. */
const leaves = (i: number): number => (i ? T.theft + (Math.min(i, STEPS) - 1) * T.theftNext : 0);

/** A fan on the side of whoever takes: `i` of `n`. */
function fan(g: Geometrie, place: Place, i: number, n: number): Etat {
  const p = g.prises[place];
  const w = CW * p.s;
  const step = place === 'moi' ? Math.min(0.74, (g.zone.w - 30 - w) / w / Math.max(1, n - 1)) : Math.min(0.62, (g.prises.largeur / w - 1) / Math.max(1, n - 1));
  const u = i - (n - 1) / 2;
  return { x: p.x + u * w * step - w / 2, y: p.y - (CH * p.s) / 2 + Math.abs(u) * 1.5, s: p.s, r: n > 6 ? u : u * 3 };
}
/** Above a case, clear of its front; then in it. Across, the name stands above: cards come straight in. */
const over = (g: Geometrie, place: Place, out = false): Etat => ({ ...g.tas[place], y: g.tas[place].y - (place === 'face' && !out ? 0 : g.etui.h * 0.4), s: g.sp, r: 0 });
const within = (g: Geometrie, place: Place): Etat => ({ ...g.tas[place], s: g.sp, r: 0 });

interface Held {
  c: number;
  copy: Copy;
}
/** One by one into the case: over everything as far as its edge, then behind its front. */
async function putAway(stage: Stage, g: Geometrie, place: Place, held: Held[], top: number | undefined, name: (card: number) => string): Promise<void> {
  // The one that stays in sight goes in last, already drawn as it will be there.
  const all = [...held.filter((x) => x.c !== top), ...held.filter((x) => x.c === top)];
  // Past four cards they follow closer: a big capture is not longer to watch.
  const gap = Math.min(T.awayGap, T.awayAll / Math.max(1, all.length - 1));
  await Promise.all(
    all.map(async ({ c: card, copy: c }, i) => {
      c.el.style.zIndex = String(i + 1);
      if (card === top) stage.shrink(c, name(card), dessus(g), i * gap);
      await stage.fly(c, over(g, place), T.away, { delay: i * gap });
      stage.inside.appendChild(c.el);
      await stage.fly(c, within(g, place), T.drop, { easing: PART });
    }),
  );
}

export async function tellMove(stage: Stage, o: MoveScene): Promise<void> {
  const { root, g, move: m, place, mine } = o;
  const item = (k: string) => q(root, `[data-item="${k}"]`);
  const lift = (cards: readonly number[]): Held[] => cards.map((c) => ({ c, el: item(`L:${c}`) })).filter((x): x is { c: number; el: HTMLElement } => !!x.el).map(({ c, el }) => ({ c, copy: stage.copy(el) }));

  // A set added to a build before the card is played: on its own, unless the card takes that build.
  const apart = !!m.preValue && !(m.type === 'capture' && m.value === m.preValue);
  const hit = m.type === 'takeover' ? takeoverFrom(m) : m.type === 'capture' ? m.value : 0;
  const block = hit ? item(`B:${hit}`) : null;
  const inside = block ? o.open(hit) : [];
  // A capture opens in this order, the card that takes last; anything else goes where the build will show it.
  const order = [...inside.map((x) => x.card), ...(apart ? [] : [...m.pre, ...m.preSteals]), ...m.take, ...m.steals, m.card];
  const goal = (c: number): Etat => (m.type === 'capture' && order.includes(c) ? fan(g, place, order.indexOf(c), order.length) : o.inBuild(c));
  const big = menue(g, g.prises[place].s);

  /** Cards out of the cases: each one up behind its front, then free, to its place in the move. Yours are already out, waiting on your row. */
  const steal = async (cards: readonly number[], held: Held[]): Promise<void> => {
    if (cards.length && !mine) o.onTheft();
    await Promise.all(cards.map(async (c, i) => {
      const waiting = mine && item(`P:${c}`);
      if (waiting) return void held.push({ c, copy: stage.copy(waiting) });
      const { place: whose, cle } = o.from(c);
      if (i) await stage.wait(leaves(i));
      if (i < STEPS) sound('vol', false, i);
      const copy = stage.card(o.name(c), within(g, whose), { ring: cle, inside: true, small: dessus(g) });
      held.push({ c, copy });
      o.peel(c);
      await stage.fly(copy, over(g, whose, true), T.out);
      stage.layer.appendChild(copy.el);
      copy.el.style.zIndex = String(order.indexOf(c) + 1);
      stage.shrink(copy, o.name(c), menue(g, goal(c).s), 100);
      await stage.fly(copy, goal(c), T.steal);
    }));
  };

  // 1. The set that goes into a build before the card is played.
  const early = m.preValue ? lift(m.pre) : [];
  if (m.preValue) await steal(m.preSteals, early);
  if (early.length && apart) await Promise.all(early.map((x, i) => stage.fly(x.copy, o.inBuild(x.c), T.join, { delay: i * T.joinGap })));

  // 2. The card: from the person's hand, or from the fist of whoever plays, turning over on its way.
  if (m.type === 'discard') o.room();
  const taken = lift(m.take);
  const paper = block && stage.copy(block);
  const target = inside.at(-1)?.at ?? taken[0]?.copy.now;
  const s = g.prises[place].s;
  const fallen: Etat =
    m.type === 'discard' ? o.slot()
    : m.type === 'build' ? o.inBuild(m.card)
    : mine && m.type === 'capture' ? { x: g.prises.moi.x - (CW * s) / 2, y: g.prises.moi.y - (CH * s) / 2, s, r: 0 }
    : target ? { x: target.x + 24 * target.s, y: target.y - 12 * target.s, s: target.s, r: 6 }
    : fan(g, place, 0, 1);
  const start = mine ? q(root, `[data-hand="${m.card}"]`) : null;
  const card = start ? stage.copy(start) : stage.card(o.name(m.card), o.fist, { back: true, small: menue(g, fallen.s) });
  if (start) stage.shrink(card, o.name(m.card), menue(g, fallen.s), 120);
  else void stage.turn(card, T.turn, T.turnAt);
  card.el.style.zIndex = '40';
  o.onPlay();
  await stage.fly(card, fallen, mine ? T.mine : T.play, { easing: mine ? GLISSE : ARRIVE });
  sound(cueOf(m), o.hard);
  o.onStrike();
  await stage.wait(T.land);
  if (m.type === 'discard') return;

  // 3. What it hits answers.
  if (!mine && m.type !== 'build') {
    for (const x of [...(paper ? [paper] : []), ...taken.map((y) => y.copy)]) stage.beat(x, T.beat);
    await stage.wait(T.beat);
  }
  // 4. Stolen cards come out one at a time, each with its own sound: a long theft is seen and heard for what it is.
  const stolen: Held[] = [];
  const thefts = steal(m.steals, stolen);
  if (mine) await thefts;
  else if (m.steals.length) await stage.wait(leaves(m.steals.length - 1) + T.follow);

  // 5. A build opens into its cards, at the same places; its coaster fades under them.
  const opened = inside.map(({ card: c, at }) => ({ c, copy: stage.card(o.name(c), at, { small: menue(g, at.s) }) }));
  if (paper) {
    stage.layer.prepend(paper.el);
    void stage.run(paper.el, [{ opacity: 1 }, { opacity: 0 }], T.open, 'linear');
  }
  const last: Held = { c: m.card, copy: card };
  if (m.type === 'capture') {
    // 6. Everything opens on the side of whoever takes, stays to be read, then falls into their case.
    const all = [...opened, ...(apart ? [] : early), ...taken, ...stolen, last];
    const move = mine ? all : all.filter((x) => !stolen.includes(x));
    all.forEach((x, i) => (x.copy.el.style.zIndex = String(i + 1)));
    const gap = Math.min(T.spreadGap, (T.spreadGap * 6) / move.length);
    await Promise.all(move.map((x, i) => {
      stage.shrink(x.copy, o.name(x.c), big);
      return stage.fly(x.copy, goal(x.c), T.spread, { delay: 30 + i * gap });
    }));
    await thefts;
    await stage.wait(mine ? T.readMine : o.round ? T.read : T.readDuel);
    await putAway(stage, g, place, all, o.top, o.name);
    return;
  }
  // 6. The cards of a build go where it will show them; then it is there.
  const raised = m.type === 'takeover';
  const all = [...opened, ...taken, ...(mine ? stolen : []), ...(raised ? [last] : [])];
  await Promise.all(all.map((x, i) => {
    stage.shrink(x.copy, o.name(x.c), menue(g, goal(x.c).s));
    return stage.fly(x.copy, goal(x.c), raised ? T.raise : T.join, { delay: Math.min(i, 6) * (raised ? T.raiseGap : T.joinGap) });
  }));
  await thefts;
  await stage.wait(40);
}

/** Once the table is up to date: a build is born, a case takes the shock. `owner`: whose build. */
export function tellAfter(stage: Stage, root: HTMLElement, move: Move, seat: number, owner = seat): void {
  if (stage.still) return;
  const grow = (el: HTMLElement | null, from: number, ms: number) => {
    if (!el) return;
    const at = etatDe(el);
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    void stage.run(el, [{ transform: pose({ ...at, x: at.x + (w * (1 - from)) / 2, y: at.y + (h * (1 - from)) / 2, s: from }) }, { transform: pose(at) }], ms, REBOND, 0, 'none');
  };
  if (move.type === 'build' || move.type === 'takeover' || move.preValue) grow(q(root, `[data-de="${owner}"]`), 0.94, T.born);
  if (move.type === 'capture') for (const el of root.querySelectorAll<HTMLElement>(`[data-etui="${seat}"]`)) {
    const at = etatDe(el);
    void stage.run(el, [at, { ...at, y: at.y + 3 }, { ...at, y: at.y - 2 }, at].map((e) => ({ transform: pose(e) })), T.shock, 'linear', 0, 'none');
  }
}

/** The last capturer picks up what is left on the table. */
export async function tellSweep(stage: Stage, root: HTMLElement, g: Geometrie, place: Place, loose: readonly number[], name: (card: number) => string): Promise<void> {
  const cards = loose.map((c) => ({ c, el: q(root, `.table [data-item="L:${c}"]`) })).filter((x): x is { c: number; el: HTMLElement } => !!x.el).map(({ c, el }) => ({ c, copy: stage.copy(el) }));
  if (!cards.length) return;
  // The sentence that says why is read first.
  await stage.wait(500);
  sound('balayage');
  cards.forEach((x, i) => (x.copy.el.style.zIndex = String(i + 1)));
  await Promise.all(cards.map((x, i) => stage.fly(x.copy, fan(g, place, i, cards.length), T.spread, { delay: Math.min(i, 6) * T.spreadGap })));
  await stage.wait(T.read);
  await putAway(stage, g, place, cards, loose.at(-1), name);
}

export interface DealScene {
  root: HTMLElement;
  g: Geometrie;
  /** Where the hand of each of the others is, in the order they are served. */
  fists: { at: Etat; lean: number }[];
  /** A second deal: what is on the table stays there, the pack lies on the person's row. */
  again: boolean;
}
/** How the cards are dealt: three, three, then what is left. */
const ROUNDS = [3, 3, 4];
/** The pack in the middle, then each hand in threes; the person's shows its faces, then sorts itself. */
export async function tellDeal(stage: Stage, { root, g, fists, again }: DealScene): Promise<void> {
  const hand = [...root.querySelectorAll<HTMLElement>('[data-hand]')];
  if (!hand.length) return;
  if (stage.still) return void (await Promise.all(hand.map((el, i) => stage.run(el, [{ opacity: 0 }, { opacity: 1 }], 260, 'linear', i * 45, 'backwards'))));
  // The table appears first, with an empty hand; the deal is prepared just after.
  for (const el of hand) stage.hide(el);
  await stage.wait(1);
  const pack: Etat = { x: g.c - (CW * 0.69) / 2, y: (again ? g.prises.moi.y : g.zone.y + g.zone.h / 2) - (CH * 0.69) / 2, s: 0.69, r: 0 };
  const back = (at: Etat) => {
    const c = stage.card('', at, { back: true });
    c.el.querySelector<HTMLElement>('.flip')!.style.transform = 'rotateY(180deg)';
    return c;
  };
  const left = [2, -1.5, 1, 0].map((r, i) => back({ ...pack, x: pack.x + i * 0.6, y: pack.y - i * 2.5, r }));
  // The order they come in: any order but the sorted one.
  const cards = hand.map((el) => ({ el, home: etatDe(el), copy: stage.copy(el) }));
  const dealt = cards.map((x, i) => ({ x, key: (Number(x.el.dataset.hand) * 17 + i) % 41 })).sort((a, b) => a.key - b.key).map(({ x }) => x);
  const { verso } = styleCourant();
  for (const { copy } of cards) {
    const flip = copy.el.querySelector<HTMLElement>('.flip')!;
    flip.insertAdjacentHTML('beforeend', verso());
    flip.style.transform = 'rotateY(180deg)';
    copy.el.classList.add('a-dos');
    copy.now = pack;
  }
  // In two rows, the lower one lies over the foot of the upper one.
  const upper = Math.max(...cards.map((x) => x.home.y)) - Math.min(...cards.map((x) => x.home.y)) > 30 ? Math.ceil(cards.length / 2) : 0;
  // A card is drawn for the place it is at, not for the one it will have once sorted: no foot of a big sign under the lower row, none missing on it.
  const rank = (i: number) => (upper && i >= upper ? '1' : '0');
  const lies = (el: HTMLElement, i: number) => {
    el.style.zIndex = rank(i);
    el.classList.toggle('couvert', cards[i].el.classList.contains('couvert'));
  };
  dealt.forEach(({ copy }, k) => lies(copy.el, k));
  // One other only: they get their cards one by one, like you. Several: one each time stands for all, or the deal would last.
  const [far, near] = [50, 33];
  const each = (n: number) => (fists.length > 1 ? 1 : n);
  // Each part in its own frame, unseen: a slow phone draws them without a stop.
  const unseen = (c: Copy) => {
    c.el.style.opacity = '0';
    return c;
  };
  for (const { copy } of cards) unseen(copy);
  await stage.wait(1);
  const theirs = Array.from({ length: fists.length * ROUNDS.reduce((a, n) => a + each(n), 0) }, () => unseen(back(pack)));
  await stage.wait(1);
  let t = 0;
  let k = 0;
  const flights: Promise<void>[] = [];
  const show = (c: Copy, at: number) => void stage.run(c.el, [{ opacity: 0 }, { opacity: 1 }], 1, 'linear', at);
  ROUNDS.forEach((n, round) => {
    for (const { at, lean } of fists) for (let i = 0; i < each(n); i++) {
      const c = theirs.pop()!;
      show(c, t);
      flights.push(stage.fly(c, { ...at, r: lean }, 215, { easing: ARRIVE, delay: t }).then(() => stage.run(c.el, [{ opacity: 1 }, { opacity: 0 }], 50, 'linear')));
      t += fists.length > 1 ? far : near;
    }
    const upTo = round === ROUNDS.length - 1 ? dealt.length : k + n;
    for (; k < upTo; k++) {
      show(dealt[k].copy, t);
      flights.push(stage.fly(dealt[k].copy, cards[k].home, 215, { easing: ARRIVE, delay: t }));
      t += near;
    }
  });
  left.reverse().forEach((c, i) => void stage.run(c.el, [{ opacity: 1 }, { opacity: 0 }], 1, 'linear', Math.max(0, t - 200 + i * 45)));
  await Promise.all(flights);
  await Promise.all(dealt.map(({ copy }, i) => stage.turn(copy, 120, i * 15)));
  await Promise.all(cards.map(({ copy, home }, i) => {
    // Halfway, it takes the look of the place it goes to: the big sign goes a little before it slips under the lower row, or comes back once nothing lies over it.
    const under = cards[i].el.classList.contains('couvert');
    void stage.wait(105 + i * 9).then(() => (copy.el.style.zIndex = rank(i)));
    void stage.wait((under ? 70 : 134) + i * 9).then(() => copy.el.classList.toggle('couvert', under));
    return stage.fly(copy, home, 210, { delay: i * 9 });
  }));
  stage.clear();
}
