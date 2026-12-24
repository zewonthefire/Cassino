// Moves told beat by beat, on two layers of the game: one over everything, one inside the cases. The game is already
// played; the screen catches up, one move at a time. What flies is a copy, placed in the game's own units, so that
// enlarging the game never matters. Only transform and opacity move.
import { takeoverFrom, type Move } from '@kassino/engine';
import { styleCourant } from '../styles/charger.ts';
import { CH, CW, type Cle } from '../styles/contrat.ts';
import type { Place } from './convives.ts';
import { menue, type Geometrie } from './plan.ts';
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
  /** ?vitesse=4 */
  speed: number;
  private hurried = false;
  private left = false;
  private running = new Set<Animation>();
  private hidden: HTMLElement[] = [];
  still: boolean;

  constructor(layer: HTMLElement, inside: HTMLElement, speed: number) {
    this.layer = layer;
    this.inside = inside;
    this.speed = speed;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  rate = () => this.speed * (this.hurried ? 4 : 1);

  /** Touching the table during the opponent's move: the rest of it goes four times faster. */
  hurry() {
    this.hurried = true;
    for (const a of this.running) a.updatePlaybackRate(this.rate());
  }
  calm() {
    this.hurried = false;
  }
  /** Leaving the game: nothing that was waiting ever goes on. */
  leave() {
    this.left = true;
    for (const a of this.running) a.cancel();
    this.clear();
  }

  run(el: HTMLElement, frames: Keyframe[], ms: number, easing = GLISSE, delay = 0, fill: FillMode = 'both'): Promise<void> {
    if (this.left) return never;
    const a = el.animate(frames, { duration: Math.max(1, ms), delay, easing, fill });
    a.playbackRate = this.rate();
    this.running.add(a);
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

  /** A copy of something in the game, ready to fly; the original is hidden until clear(). */
  copy(el: HTMLElement, hide = true): Copy {
    const c = el.cloneNode(true) as HTMLElement;
    for (const k of ['id', 'data-item', 'data-hand', 'data-rove', 'aria-pressed']) c.removeAttribute(k);
    for (const x of c.querySelectorAll('button')) x.remove();
    for (const x of c.querySelectorAll<HTMLElement>('.pose')) x.style.transform = '';
    c.setAttribute('aria-hidden', 'true');
    c.tabIndex = -1;
    c.classList.add('vol-copie');
    this.layer.appendChild(c);
    if (hide) {
      el.style.visibility = 'hidden';
      this.hidden.push(el);
    }
    const now = etatDe(el);
    c.style.transform = pose(now);
    return { el: c, now };
  }
  /** A card that was not in the game yet. `back`: seen from behind; `ring`: whose pile it comes from. */
  card(c: string, now: Etat, o: { back?: boolean; ring?: Cle; inside?: boolean; small?: string | null } = {}): Copy {
    const el = document.createElement('div');
    el.className = `carte vol-copie${o.ring ? ` cerclee de-${o.ring}` : ''}${o.back ? ' a-dos' : ''}${o.small ? ' menue' : ''}`;
    if (o.small) el.style.setProperty('--rang', o.small);
    el.setAttribute('aria-hidden', 'true');
    const { recto, verso } = styleCourant();
    el.innerHTML = `<span class="pose"><span class="flip">${recto(c, undefined, undefined, o.small ? 'menue' : '')}${o.back ? verso() : ''}</span></span>`;
    el.style.transform = pose(now);
    (o.inside ? this.inside : this.layer).appendChild(el);
    return { el, now };
  }
  /** On its way to a small place: the small drawing comes over the usual one. */
  shrink(c: Copy, name: string, small: string | null, delay = 0): void {
    if (!small || c.el.classList.contains('menue') || c.el.querySelector('.fondu')) return;
    c.el.style.setProperty('--rang', small);
    const over = document.createElement('span');
    over.className = 'fondu';
    over.innerHTML = styleCourant().recto(name, undefined, undefined, 'menue');
    c.el.querySelector('.pose')!.appendChild(over);
    void this.run(over, [{ opacity: 0 }, { opacity: 1 }], 200, 'linear', delay);
  }
  /** Shows its face while it flies. */
  turn(c: Copy, ms: number, delay: number): void {
    const flip = c.el.querySelector<HTMLElement>('.flip')!;
    void this.run(flip, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], this.still ? 1 : ms, GLISSE, delay);
  }

  /** Moves a copy. Reduced motion: same time, a fade instead. */
  async fly(c: Copy, to: Partial<Etat>, ms: number, o: { easing?: string; delay?: number } = {}): Promise<void> {
    const [from, end] = [pose(c.now), { ...c.now, ...to }];
    c.now = end;
    if (this.still) {
      await this.run(c.el, [{ transform: from, opacity: 1 }, { transform: from, opacity: 0 }], ms / 2, 'linear', o.delay);
      await this.run(c.el, [{ transform: pose(end), opacity: 0 }, { transform: pose(end), opacity: 1 }], ms / 2, 'linear');
      return;
    }
    await this.run(c.el, [{ transform: from }, { transform: pose(end) }], ms, o.easing ?? GLISSE, o.delay);
  }
  /** What is hit answers: a little larger, then back. */
  beat(c: Copy, ms: number, by = 1.06): void {
    if (!this.still) void this.run(c.el, [{ transform: pose(c.now) }, { transform: pose({ ...c.now, s: c.now.s * by }) }, { transform: pose(c.now) }], ms, 'linear');
  }

  /** Changes the page, and slides to its new place whatever was there already. */
  glide(root: HTMLElement, selector: string, change: () => void, ms: number): void {
    const key = (el: HTMLElement) => el.dataset.hand ?? el.dataset.item;
    const was = new Map([...root.querySelectorAll<HTMLElement>(selector)].map((el) => [key(el), el.style.transform]));
    change();
    if (this.still || this.left) return;
    for (const el of root.querySelectorAll<HTMLElement>(selector)) {
      const from = was.get(key(el));
      if (from && from !== el.style.transform) void this.run(el, [{ transform: from }, { transform: el.style.transform }], ms, GLISSE, 0, 'none');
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

/** Milliseconds of each beat of somebody else's move. */
export interface Rhythm {
  /** The card leaves the hand, turns over and falls. */
  play: number;
  /** What is taken opens on the side of whoever takes; stays to be read. */
  gather: number;
  hold: number;
  /** One card into the case, and the time between two. */
  away: number;
  next: number;
}
/** One opponent: laying 0.7 s, taking 1.6 s. */
export const DUEL: Rhythm = { play: 420, gather: 280, hold: 420, away: 240, next: 45 };
/** Two or three others in a row: laying 0.5 s, taking 1.3 s; and never less than READ between two of them. */
export const ROUND: Rhythm = { play: 380, gather: 230, hold: 300, away: 210, next: 35 };

/** With several others: how long a move is the last one written, at least, before the next one is. */
export const READ = 1300;
/** The least time from the start of a turn to its sentence: a pause, then the card and its fall. */
const LEAD = 150 + ROUND.play;
/** What is left to wait before the next player starts, `since` milliseconds of play after the last sentence came up. */
export const restOf = (since: number): number => Math.max(0, READ - LEAD - since);

export interface MoveScene {
  root: HTMLElement;
  g: Geometrie;
  move: Move;
  place: Place;
  /** The person's own move is shorter: they already know it. */
  mine: boolean;
  rhythm: Rhythm;
  /** Where the hand of whoever plays is. */
  fist: Etat;
  name: (card: number) => string;
  /** Whose pile a card comes from. */
  from: (card: number) => { place: Place; cle: Cle };
  /** Takes a card off the top of a pile on screen, so that the one beneath shows. */
  peel: (card: number) => void;
  /** The board makes room for one card more, while it falls: never before. */
  room: () => void;
  /** Where a card laid will lie; where the cards of a build will. */
  slot: () => Etat;
  inBuild: (card: number) => Etat;
  /** The cards of a build on the table, at the places its drawing gives them. */
  open: (value: number) => { card: number; at: Etat }[];
  /** Called at the moment the card hits: the sentence tells the move. */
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

/** Stolen cards told one after the other. */
const STEPS = 5;

/** A fan on the side of whoever takes: `i` of `n`. */
function fan(g: Geometrie, place: Place, i: number, n: number): Etat {
  const p = g.prises[place];
  const w = CW * p.s;
  const step = place === 'moi' ? Math.min(0.74, (g.zone.w - 30 - w) / w / Math.max(1, n - 1)) : Math.min(0.62, (g.prises.largeur / w - 1) / Math.max(1, n - 1));
  const u = i - (n - 1) / 2;
  return { x: p.x + u * w * step - w / 2, y: p.y - (CH * p.s) / 2 + Math.abs(u) * 1.5, s: p.s, r: n > 6 ? u : u * 3 };
}
/** Above a case, then in it. */
const over = (g: Geometrie, place: Place): Etat => ({ ...g.tas[place], y: g.tas[place].y - g.etui.h * 0.42, s: g.sp, r: 0 });
const within = (g: Geometrie, place: Place): Etat => ({ ...g.tas[place], s: g.sp, r: 0 });

/** One by one into the case: over everything as far as its edge, then behind its front. */
async function putAway(stage: Stage, g: Geometrie, place: Place, all: Copy[], r: { away: number; next: number }): Promise<void> {
  // Past six cards they follow closer: a big capture is not longer to watch.
  const gap = Math.min(r.next, (r.next * 6) / all.length);
  await Promise.all(
    all.map(async (c, i) => {
      await stage.fly(c, over(g, place), r.away, { delay: i * gap });
      stage.inside.appendChild(c.el);
      await stage.fly(c, within(g, place), 100, { easing: PART });
    }),
  );
}

export async function tellMove(stage: Stage, o: MoveScene): Promise<void> {
  const { root, g, move: m, place, mine, rhythm: r } = o;
  const item = (k: string) => q(root, `[data-item="${k}"]`);
  const loose = (cards: readonly number[]) => cards.map((c) => ({ c, el: item(`L:${c}`) })).filter((x): x is { c: number; el: HTMLElement } => !!x.el).map(({ c, el }) => ({ c, copy: stage.copy(el) }));
  const plain = m.type === 'discard' && !m.preValue;

  /** A card out of a case: up behind its front, then free. Yours are already out, waiting on your row. */
  const steal = async (c: number): Promise<{ c: number; copy: Copy }> => {
    const waiting = mine && item(`P:${c}`);
    if (waiting) return { c, copy: stage.copy(waiting) };
    const { place: whose, cle } = o.from(c);
    const copy = stage.card(o.name(c), within(g, whose), { ring: cle, inside: true });
    o.peel(c);
    await stage.fly(copy, over(g, whose), 130);
    stage.layer.appendChild(copy.el);
    return { c, copy };
  };
  const stealAll = async (cards: readonly number[]) => {
    const out: { c: number; copy: Copy }[] = [];
    for (const [i, c] of cards.entries()) {
      if (i < STEPS) sound('vol', false, i);
      const x = steal(c);
      // Past five, together.
      if (i < STEPS) out.push(await x);
      else void x.then((y) => out.push(y));
    }
    return out;
  };

  // 1. Sets that go into a build before the card is played.
  const early = m.preValue ? [...loose(m.pre), ...(await stealAll(m.preSteals))] : [];
  const apart = m.preValue !== 0 && !(m.type === 'capture' && m.value === m.preValue);
  if (early.length && apart) await Promise.all(early.map((x) => stage.fly(x.copy, o.inBuild(x.c), 260)));

  // 2. The card: from the person's hand, or from the fist of whoever plays, turning over on its way.
  const start = mine ? q(root, `[data-hand="${m.card}"]`) : null;
  const ends = m.type === 'discard' ? o.slot().s : g.prises[place].s;
  const card = start ? stage.copy(start) : stage.card(o.name(m.card), o.fist, { back: true, small: menue(g, ends) });
  if (start) stage.shrink(card, o.name(m.card), menue(g, ends), 160);
  card.el.style.zIndex = '5';
  const speed = mine ? 260 : r.play;
  const fall = (to: Etat) => {
    if (!start) stage.turn(card, speed * 0.65, speed * 0.25);
    return stage.fly(card, to, speed, { easing: ARRIVE });
  };
  const strike = () => {
    sound(cueOf(m), o.hard);
    o.onStrike();
  };
  if (m.type === 'discard') o.room();
  if (plain) {
    await fall(o.slot());
    strike();
    return void (await stage.wait(60));
  }

  // 3. What it hits: a build opens into its cards, at the same places.
  const hit = m.type === 'takeover' ? takeoverFrom(m) : m.type === 'capture' ? m.value : 0;
  const block = hit ? item(`B:${hit}`) : null;
  const opened = block ? o.open(hit).map(({ card: c, at }) => ({ c, copy: stage.card(o.name(c), at) })) : [];
  if (block) {
    // The coaster fades under its own cards.
    const paper = stage.copy(block);
    stage.layer.prepend(paper.el);
    void stage.run(paper.el, [{ opacity: 1 }, { opacity: 0 }], 160, 'linear', speed);
  }
  const taken = loose(m.take);
  const target = opened[0] ?? taken[0];
  const s = g.prises[place].s;
  const fallen: Etat = target ? { x: target.copy.now.x + 22 * s * 2, y: target.copy.now.y + 24 * s * 2, r: mine ? 0 : 4, s } : m.type === 'discard' ? o.slot() : { ...fan(g, place, 0, 1) };
  await fall(fallen);
  strike();
  for (const x of [...opened, ...taken]) stage.beat(x.copy, 160);

  // 4. Stolen cards come out one at a time, each with its own sound: a long theft is seen and heard for what it is.
  const stolen = await stealAll(m.steals);
  if (m.type === 'discard') return void (await stage.wait(120));
  const all = [...opened, ...(apart ? [] : early), ...taken, ...stolen, { c: m.card, copy: card }];

  if (m.type === 'capture') {
    // 5. Everything opens on the side of whoever takes, stays to be read, then falls into their case.
    all.forEach((x, i) => {
      x.copy.el.style.zIndex = String(i + 1);
      stage.shrink(x.copy, o.name(x.c), menue(g, s));
    });
    await Promise.all(all.map((x, i) => stage.fly(x.copy, fan(g, place, i, all.length), mine ? 220 : r.gather, { delay: Math.min(i, 6) * 18 })));
    await stage.wait(mine ? 200 : r.hold);
    await putAway(stage, g, place, all.map((x) => x.copy), r);
  } else {
    // 5. The cards of a build go where it will show them; then it is there.
    await Promise.all(all.map((x, i) => stage.fly(x.copy, o.inBuild(x.c), mine ? 240 : r.gather + 60, { delay: Math.min(i, 6) * 25 })));
    await stage.wait(mine ? 40 : 100);
  }
}

/** Once the table is up to date: a build is born, a case takes the shock. */
export function tellAfter(stage: Stage, root: HTMLElement, move: Move, seat: number): void {
  if (stage.still) return;
  const grow = (el: HTMLElement | null, from: number, ms: number) => {
    if (!el) return;
    const at = etatDe(el);
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    void stage.run(el, [{ transform: pose({ ...at, x: at.x + (w * (1 - from)) / 2, y: at.y + (h * (1 - from)) / 2, s: from }) }, { transform: pose(at) }], ms, REBOND, 0, 'none');
  };
  if (move.type === 'build' || move.type === 'takeover' || move.preValue) grow(q(root, `[data-de="${seat}"]`), 0.94, 220);
  if (move.type === 'capture') for (const el of root.querySelectorAll<HTMLElement>(`[data-etui="${seat}"]`)) {
    const at = etatDe(el);
    void stage.run(el, [at, { ...at, y: at.y + 3 }, { ...at, y: at.y - 2 }, at].map((e) => ({ transform: pose(e) })), 260, 'linear', 0, 'none');
  }
}

/** The last capturer picks up what is left on the table. */
export async function tellSweep(stage: Stage, root: HTMLElement, g: Geometrie, place: Place): Promise<void> {
  const cards = [...root.querySelectorAll<HTMLElement>('.table [data-item^="L:"]')].map((e) => stage.copy(e));
  if (!cards.length) return;
  await stage.wait(500);
  sound('balayage');
  await Promise.all(cards.map((x, i) => stage.fly(x, fan(g, place, i, cards.length), 260, { delay: Math.min(i, 6) * 20 })));
  await stage.wait(260);
  await putAway(stage, g, place, cards, { away: 240, next: 45 });
}

/** New cards slide into the hand from the middle of the table. */
export async function tellDeal(stage: Stage, root: HTMLElement, g: Geometrie): Promise<void> {
  const cards = [...root.querySelectorAll<HTMLElement>('[data-hand]')];
  const middle = { x: g.c - (CW * 0.5) / 2, y: g.zone.y + g.zone.h / 2 - (CH * 0.5) / 2, r: 0, s: 0.5 };
  await Promise.all(cards.map((el, i) => stage.run(el, stage.still ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: pose(middle), opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: pose(etatDe(el)), opacity: 1 }], 260, ARRIVE, i * 45, 'backwards')));
}
