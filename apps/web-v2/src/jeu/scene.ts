// Moves told beat by beat on a layer above the table. The game is already played; the screen catches up,
// one move at a time. Cards in flight are copies: nothing on the page itself moves.
import { takeoverFrom, type Move } from '@kassino/engine';
import { play as sound, type Cue } from './son.ts';

const never = new Promise<never>(() => {});
const EASE = 'cubic-bezier(.3,0,.2,1)';
const STRIKE = 'cubic-bezier(.5,0,1,.6)';

interface Copy {
  el: HTMLElement;
  /** Where the copy was taken. */
  box: DOMRect;
  now: string;
}

/** One clock for every wait and every animation: speeding up or leaving acts on all of them at once. */
export class Stage {
  layer: HTMLElement;
  /** ?vitesse=4 */
  speed: number;
  private hurried = false;
  private left = false;
  private running = new Set<Animation>();
  private hidden: HTMLElement[] = [];
  still: boolean;

  constructor(layer: HTMLElement, speed: number) {
    this.layer = layer;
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

  run(el: HTMLElement, frames: Keyframe[], ms: number, easing = EASE, delay = 0): Promise<void> {
    if (this.left) return never;
    const a = el.animate(frames, { duration: Math.max(1, ms), delay, easing, fill: 'both' });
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
    return this.run(this.layer, [{ visibility: 'visible' }, { visibility: 'visible' }], ms, 'linear');
  }

  /** A copy of something on the page, ready to fly; the original is hidden until clear(). */
  copy(el: HTMLElement, hide = true): Copy {
    const box = el.getBoundingClientRect();
    const c = el.cloneNode(true) as HTMLElement;
    c.removeAttribute('id');
    c.removeAttribute('data-item');
    c.removeAttribute('data-hand');
    c.setAttribute('aria-hidden', 'true');
    c.tabIndex = -1;
    c.style.cssText += `;position:absolute;margin:0;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;`;
    c.classList.add('vol-copie');
    // On the layer, the sizes given by the place it lay in no longer reach it.
    const look = getComputedStyle(el);
    for (const v of ['--cw', '--ch', '--fs', '--tb', '--coul', '--tete']) c.style.setProperty(v, look.getPropertyValue(v));
    // Marks that belong to the place or to the turn, not to the card.
    for (const x of c.querySelectorAll('.derniere, .langu, .coche')) x.remove();
    c.classList.remove('dedans', 'cible');
    this.layer.appendChild(c);
    if (hide) {
      el.style.visibility = 'hidden';
      this.hidden.push(el);
    }
    return { el: c, box, now: 'none' };
  }

  /** Moves a copy so that its top left corner lands on (x, y). Reduced motion: same time, a fade instead. */
  async fly(c: Copy, x: number, y: number, ms: number, o: { scale?: number; easing?: string; delay?: number; fade?: boolean } = {}): Promise<void> {
    const to = `translate(${x - c.box.left}px, ${y - c.box.top}px) scale(${o.scale ?? 1})`;
    const from = c.now;
    c.now = to;
    c.el.style.transformOrigin = '0 0';
    if (this.still) {
      await this.run(c.el, [{ transform: from, opacity: 1 }, { transform: from, opacity: 0 }], ms / 2, 'linear', o.delay);
      await this.run(c.el, [{ transform: to, opacity: 0 }, { transform: to, opacity: o.fade ? 0 : 1 }], ms / 2, 'linear');
      return;
    }
    await this.run(c.el, [{ transform: from, opacity: 1 }, { transform: to, opacity: o.fade ? 0.2 : 1 }], ms, o.easing ?? EASE, o.delay);
  }

  /** Removes every copy and shows the page's own cards again. */
  clear() {
    for (const c of [...this.layer.querySelectorAll('.vol-copie')]) c.remove();
    for (const el of this.hidden) el.style.visibility = '';
    this.hidden = [];
  }
}

// ---------------------------------------------------------------- one move

/** Milliseconds of each beat of somebody else's move. */
export interface Rhythm {
  /** Shown before a card is laid, before it takes something. */
  lay: number;
  hit: number;
  /** The fall of a card laid; then of a card that takes. */
  fall: number;
  strike: number;
  /** What is taken gathers, stays to be read, flies away. */
  gather: number;
  hold: number;
  away: number;
  /** Between two stolen cards. */
  next: number;
}
/** One opponent: laying 0.7 s, taking 1.6 s. */
export const DUEL: Rhythm = { lay: 350, hit: 500, fall: 250, strike: 150, gather: 250, hold: 400, away: 300, next: 180 };
/** Two or three others in a row: laying 0.6 s, taking 1.2 s, stealing 1.5 s; and never less than READ between two of them. */
export const ROUND: Rhythm = { lay: 300, hit: 370, fall: 200, strike: 150, gather: 200, hold: 230, away: 250, next: 120 };

/** With several others: how long a move is the last one written, at least, before the next one is. */
export const READ = 1300;
/** The least time from the start of a turn to its sentence: a pause, the card shown, its fall. */
const LEAD = 150 + ROUND.lay + ROUND.fall;
/** What is left to wait before the next player starts, `since` milliseconds of play after the last sentence came up. */
export const restOf = (since: number): number => Math.max(0, READ - LEAD - since);

export interface MoveScene {
  root: HTMLElement;
  move: Move;
  seat: number;
  /** The person's own move is shorter: they already know it. */
  mine: boolean;
  rhythm: Rhythm;
  /** Somebody else: shows the played card large, and returns its element. */
  reveal: (card: number) => HTMLElement;
  /** Takes a card off the top of a pile on screen, so that the one beneath shows. */
  peel: (card: number) => void;
  /** Where a card or a new build will lie. */
  slot: () => { x: number; y: number; w: number };
  buildAt: () => { x: number; y: number };
  /** Called at the moment the card hits: the sentence tells the move. */
  onStrike: () => void;
  /** The township slap. */
  hard: boolean;
  /** Takes something from the person: 200 ms more, the target rises first. */
  against: boolean;
}

const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel);
const pileOf = (root: HTMLElement, seat: number) => q(root, `[data-tas="${seat}"]`)!.getBoundingClientRect();

/** The card that hits; each stolen card then has its own slide. */
export function cueOf(m: Move): Cue {
  if (m.type === 'takeover') return 'reprise';
  return m.type === 'capture' ? 'prise' : m.type === 'build' ? 'construction' : 'pose';
}

/** Stolen cards told one after the other. */
const STEPS = 5;
/** The rank and suit at the top of a card: what must stay in sight of a card taken. */
const TOP = 34;

export async function tellMove(stage: Stage, o: MoveScene): Promise<void> {
  const { root, move: m, mine, rhythm: r } = o;
  // Pile cards: data-item on somebody else's pile (it can be touched), data-pris on the person's own.
  const item = (k: string) => q(root, `[data-item="${k}"], [data-pris="${k}"]`);
  const table = q(root, '.table')!.getBoundingClientRect();

  // 1. The card: from the person's hand, or shown large by whoever plays.
  const start = mine ? q(root, `[data-hand="${m.card}"]`)! : o.reveal(m.card);
  const card = stage.copy(start);
  card.el.style.zIndex = '5';
  const plainLay = m.type === 'discard' && !m.preValue;
  if (!mine) await stage.wait(plainLay ? r.lay : r.hit);

  // 2. Table sets that go into a build before the card is played.
  const loose = (c: number) => item(`L:${c}`);
  const lift: Copy[] = [];
  const steal = async (c: number): Promise<Copy | null> => {
    const el = item(`P:${c}`);
    if (!el) return null;
    const x = stage.copy(el, mine);
    if (!mine) o.peel(c);
    void stage.fly(x, x.box.left, x.box.top - 10, 120);
    return x;
  };
  if (m.preValue) {
    const own = m.type === 'capture' && m.value === m.preValue ? null : o.buildAt();
    const at = own ?? { x: 0, y: 0 };
    const pre = [...m.pre.map((c) => loose(c)).filter((e): e is HTMLElement => !!e).map((e) => stage.copy(e))];
    for (const [i, c] of m.preSteals.entries()) {
      const x = await steal(c);
      if (!x) continue;
      pre.push(x);
      if (i < STEPS) sound('vol', false, i);
      if (i < Math.min(STEPS, m.preSteals.length - 1)) await stage.wait(r.next);
    }
    await Promise.all(pre.map((x, i) => stage.fly(x, at.x + 60 + i * 22, at.y + 6, 260, { scale: 0.8 })));
  }

  // 3. What the card is about to hit.
  const buildKey = m.type === 'takeover' ? `B:${takeoverFrom(m)}` : m.type === 'capture' || m.type === 'build' ? `B:${m.value}` : '';
  const buildEl = buildKey ? item(buildKey) : null;
  const build = buildEl ? stage.copy(buildEl) : null;
  const taken = m.take.map((c) => loose(c)).filter((e): e is HTMLElement => !!e).map((e) => stage.copy(e));
  if (o.against && build) await stage.fly(build, build.box.left, build.box.top - 12, 200);

  // 4. The strike.
  const w = card.box.width;
  if (plainLay || (m.type === 'build' && !build && !taken.length)) {
    const at = m.type === 'build' ? o.buildAt() : o.slot();
    await stage.fly(card, at.x, at.y, mine ? 200 : r.fall, { easing: STRIKE, scale: m.type === 'build' ? 1 : o.slot().w / w });
    sound(cueOf(m), o.hard);
    o.onStrike();
    await stage.wait(100);
    return;
  }
  const first = build ?? taken[0] ?? null;
  const robbed = first ? null : (item(`P:${m.steals[0]}`)?.getBoundingClientRect() ?? table);
  const target = first ? first.box : robbed!;
  const big = 0.92;
  // On loose cards: lower than they are, so that the rank of each one stays in sight, but never over the sentence.
  const hx = build ? target.left + Math.min(60, target.width * 0.3) : Math.min(target.left + target.width * 0.18, table.right - w * big);
  const hy = build ? target.top + 2 - (o.against ? 12 : 0) : first ? Math.min(target.top + TOP, table.bottom - card.box.height * big - 2) : target.top + target.height * 0.3;
  await stage.fly(card, hx, hy, mine ? 200 : r.strike, { easing: STRIKE, scale: big });
  sound(cueOf(m), o.hard);
  o.onStrike();

  // 5. The rest gathers around it, stolen cards last: above the card that takes, side by side, or in front of it on a build.
  // One at a time, each with its own sound, so that a long theft is seen and heard for what it is; past five, together.
  for (const [i, c] of m.steals.entries()) {
    const x = await steal(c);
    if (!x) continue;
    lift.push(x);
    if (i < STEPS) {
      sound('vol', false, i);
      if (i < m.steals.length - 1) await stage.wait(r.next);
    }
  }
  if (lift.length) await stage.wait(o.against && !build ? 200 : 100);
  const around = [...taken.filter((x) => x !== first), ...lift];
  const widest = Math.max(0, ...around.map((x) => x.box.width));
  const y = build ? hy + TOP : hy - TOP;
  const x0 = build ? hx + 14 : target.left;
  const count = around.length + (build || !first ? 0 : 1);
  const step = Math.min(32, (table.width - 12 - widest) / Math.max(1, count - 1));
  const from = Math.max(table.left + 4, Math.min(x0, table.right - 4 - widest - (count - 1) * step));
  const row = build || !first ? around : [first, ...around];
  row.forEach((x, i) => (x.el.style.zIndex = build ? String(6 + i) : lift.includes(x) ? '4' : '3'));
  if (around.length || (first && !build && first.box.top !== y)) await Promise.all(row.map((x, i) => stage.fly(x, from + i * step, y, r.gather)));
  else await stage.wait(mine ? 60 : r.gather);
  await stage.wait(mine ? 220 : r.hold);

  // 6. A capture flies to its pile; a build settles where it will stay.
  const all = [...(build ? [build] : []), ...taken, ...lift, card];
  if (m.type === 'capture') {
    const to = pileOf(root, o.seat);
    await Promise.all(all.map((x, i) => stage.fly(x, to.left, to.top, r.away - Math.min(all.length - 1, 5) * 20, { scale: Math.min(1, to.width / x.box.width), delay: Math.min(i, 5) * 20, fade: x === build })));
  } else {
    const to = o.buildAt();
    await Promise.all(all.filter((x) => x !== build).map((x, i) => stage.fly(x, to.x + 58 + i * 18, to.y + 6, 200, { scale: Math.min(0.9, 58 / x.box.width) })));
  }
}

/** The last capturer picks up what is left on the table. */
export async function tellSweep(stage: Stage, root: HTMLElement, seat: number): Promise<void> {
  const cards = [...root.querySelectorAll<HTMLElement>('.table [data-item^="L:"]')].map((e) => stage.copy(e));
  if (!cards.length) return;
  await stage.wait(500);
  sound('balayage');
  const to = pileOf(root, seat);
  await Promise.all(cards.map((x, i) => stage.fly(x, to.left, to.top, 380, { scale: Math.min(1, to.width / x.box.width), delay: i * 45 })));
}

/** New cards slide into the hand from the middle of the table. */
export async function tellDeal(stage: Stage, root: HTMLElement): Promise<void> {
  const t = q(root, '.table')!.getBoundingClientRect();
  const cards = [...root.querySelectorAll<HTMLElement>('[data-hand]')];
  await Promise.all(
    cards.map((el, i) => {
      const b = el.getBoundingClientRect();
      const frames = stage.still
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: `translate(${t.left + t.width / 2 - b.left - b.width / 2}px, ${t.top + t.height / 2 - b.top - b.height / 2}px)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }];
      return stage.run(el, frames, 260, EASE, i * 45);
    }),
  );
  // The hand's own elements must not keep a finished animation.
  for (const el of cards) for (const a of el.getAnimations()) a.cancel();
}

