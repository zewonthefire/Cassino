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

  private rate = () => this.speed * (this.hurried ? 4 : 1);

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

export interface MoveScene {
  root: HTMLElement;
  move: Move;
  /** The person's own move is shorter: they already know it. */
  mine: boolean;
  /** Opponent: shows the played card large, and returns its element. */
  reveal: (card: number) => HTMLElement;
  /** Takes the top card off a pile on screen, so that the one beneath shows. */
  peel: (owner: 'moi' | 'lui') => void;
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

export function cueOf(m: Move): Cue {
  if (m.steals.length || m.preSteals.length) return 'vol';
  if (m.type === 'takeover') return 'reprise';
  return m.type === 'capture' ? 'prise' : m.type === 'build' ? 'construction' : 'pose';
}

export async function tellMove(stage: Stage, o: MoveScene): Promise<void> {
  const { root, move: m, mine } = o;
  // Pile cards: data-item on the opponent's pile (it can be touched), data-pris on the person's own.
  const item = (k: string) => q(root, `[data-item="${k}"], [data-pris="${k}"]`);
  const pileBox = (who: 'moi' | 'lui') => q(root, `[data-tas="${who}"]`)!.getBoundingClientRect();

  // 1. The card: from the person's hand, or shown large by the opponent.
  const start = mine ? q(root, `[data-hand="${m.card}"]`)! : o.reveal(m.card);
  const card = stage.copy(start);
  card.el.style.zIndex = '5';
  const plainLay = m.type === 'discard' && !m.preValue;
  if (!mine) await stage.wait(plainLay ? 350 : 500);

  // 2. Table sets that go into a build before the card is played.
  const loose = (c: number) => item(`L:${c}`);
  const lift: Copy[] = [];
  const steal = async (c: number): Promise<Copy | null> => {
    const el = item(`P:${c}`);
    if (!el) return null;
    const x = stage.copy(el, mine);
    if (!mine) o.peel('moi');
    void stage.fly(x, x.box.left, x.box.top - 10, 120);
    return x;
  };
  if (m.preValue) {
    const own = m.type === 'capture' && m.value === m.preValue ? null : o.buildAt();
    const at = own ?? { x: 0, y: 0 };
    const pre = [...m.pre.map((c) => loose(c)).filter((e): e is HTMLElement => !!e).map((e) => stage.copy(e))];
    for (const c of m.preSteals) {
      const x = await steal(c);
      if (x) pre.push(x);
    }
    await Promise.all(pre.map((x, i) => stage.fly(x, at.x + 60 + i * 22, at.y + 6, 260, { scale: 0.8 })));
  }

  // 3. What the card is about to hit.
  const buildKey = m.type === 'takeover' ? `B:${takeoverFrom(m)}` : m.type === 'capture' || m.type === 'build' ? `B:${m.value}` : '';
  const buildEl = buildKey ? item(buildKey) : null;
  const build = buildEl ? stage.copy(buildEl) : null;
  const table = m.take.map((c) => loose(c)).filter((e): e is HTMLElement => !!e).map((e) => stage.copy(e));
  if (o.against && build) await stage.fly(build, build.box.left, build.box.top - 12, 200);

  // 4. The strike.
  const w = card.box.width;
  const strikeMs = plainLay ? 250 : 150;
  if (plainLay || (m.type === 'build' && !build && !table.length)) {
    const at = m.type === 'build' ? o.buildAt() : o.slot();
    await stage.fly(card, at.x, at.y, mine ? 200 : strikeMs, { easing: STRIKE, scale: m.type === 'build' ? 1 : (o.slot().w / w) });
    sound(cueOf(m), o.hard);
    o.onStrike();
    await stage.wait(100);
    return;
  }
  const first = build ?? table[0] ?? null;
  const target = first ? first.box : pileBox(mine ? 'lui' : 'moi');
  const big = 0.92;
  const hx = target.left + (build ? Math.min(60, target.width * 0.3) : target.width * 0.18);
  const hy = target.top + (build ? 2 : target.height * 0.22) - (o.against && build ? 12 : 0);
  await stage.fly(card, hx, hy, mine ? 200 : strikeMs, { easing: STRIKE, scale: big });
  sound(cueOf(m), o.hard);
  o.onStrike();

  // 5. The rest gathers around it, stolen cards last.
  for (const c of m.steals) {
    const x = await steal(c);
    if (x) lift.push(x);
  }
  if (lift.length) await stage.wait(o.against && !build ? 200 : 120);
  const around = [...table.filter((x) => x !== first), ...lift];
  // Fanned to the right of the card, tighter when there are many; stolen cards on top, so that they are seen.
  const x0 = hx + (build ? 70 : w * 0.45);
  const right = root.getBoundingClientRect().right - 14 - w * 0.8;
  const gap = Math.min(30, Math.max(8, (right - x0) / Math.max(1, around.length - 1)));
  for (const x of lift) x.el.style.zIndex = '6';
  await Promise.all(around.map((x, i) => stage.fly(x, x0 + i * gap, hy - 10 + (i % 2) * 16, 250)));
  if (!around.length) await stage.wait(mine ? 60 : 250);
  await stage.wait(mine ? 220 : 400);

  // 6. A capture flies to its pile; a build settles where it will stay.
  const all = [...(build ? [build] : []), ...table, ...lift, card];
  if (m.type === 'capture') {
    const to = pileBox(mine ? 'moi' : 'lui');
    await Promise.all(all.map((x, i) => stage.fly(x, to.left, to.top, 300 - Math.min(all.length - 1, 5) * 20, { scale: Math.min(1, to.width / x.box.width), delay: Math.min(i, 5) * 20, fade: x === build })));
  } else {
    const to = o.buildAt();
    await Promise.all(all.filter((x) => x !== build).map((x, i) => stage.fly(x, to.x + 58 + i * 18, to.y + 6, 200, { scale: Math.min(0.9, 58 / x.box.width) })));
  }
}

/** The last capturer picks up what is left on the table. */
export async function tellSweep(stage: Stage, root: HTMLElement, who: 'moi' | 'lui'): Promise<void> {
  const cards = [...root.querySelectorAll<HTMLElement>('.table [data-item^="L:"]')].map((e) => stage.copy(e));
  if (!cards.length) return;
  await stage.wait(500);
  sound('balayage');
  const to = q(root, `[data-tas="${who}"]`)!.getBoundingClientRect();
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

