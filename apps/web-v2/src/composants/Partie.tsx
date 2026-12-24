// The game on screen. Two states live here: the engine's (`truth`, always ahead) and the one shown (`shown`),
// which catches up one move at a time through jeu/scene.ts.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { SPADE, POINTS, type Build, type Move, type State } from '@kassino/engine';
import type { Level } from '@kassino/bots';
import { askBot } from '../../../web/src/game/ai.ts';
import { useFit } from '../jeu/ajuster.ts';
import { attachDrag } from '../jeu/glisser.ts';
import { addResult, onOtherTab, saveGame, type Settings } from '../jeu/memoire.ts';
import { begun, botSeed, justAfter, lossOf, nextSlot, places, playOn, resultOf, rivals, showNext, type Game, type Shown } from '../jeu/partie.ts';
import { linesOf, personaOf, type Mood } from '../jeu/personnages.ts';
import { buttonFaces, composing } from '../jeu/phrase.ts';
import { rowOf } from '../jeu/plan.ts';
import { useLayer } from '../jeu/retour.ts';
import { Stage, tellDeal, tellMove, tellSweep } from '../jeu/scene.ts';
import { cry as shout } from '../jeu/son.ts';
import { EMPTY, cardsOf, prepare, read, tabsOf, turnOf, touchHand, touchItem, type Answer, type Turn, type View } from '../jeu/tour.ts';
import { voices, type Voice } from '../jeu/voix.ts';
import { TEXTS, aloud, type Names, type Quick, type Texts } from '../textes.ts';
import { Card, CardFace, Chip, Face, Icon, Rich, Tick, cardClasses, cardLabel } from './dessins.tsx';
import { Dire } from './Dire.tsx';
import { Hand } from './Main.tsx';
import { Counter, Journal, Menu, Rules, Sheet } from './Panneaux.tsx';
import { Phrase } from './Phrase.tsx';
import { BuildSheet, Table, tablePlan, type ItemState } from './Table.tsx';

export interface PartieProps {
  game: Game;
  /** A new deal: the cards are dealt on screen. False when a saved game is opened again. */
  fresh: boolean;
  speed: number;
  settings: Settings;
  setSettings: (s: Settings) => void;
  /** Test positions: first touches, and the computer's first move. */
  touches?: string[];
  answer?: Move;
  onHome: () => void;
  onEnd: (g: Game) => void;
}

/** What is on screen: the game up to the last move told, and the table as it stands at this beat. */
interface Screen {
  g: Game;
  x: Shown;
}
/** What is in the opponent's bubble. */
type Says = { kind: 'coup' | 'line' | 'cry' | 'announce'; i: number } | { kind: 'start' } | { kind: 'reply'; q: Quick } | null;
/** A sentence kept as a function, so that changing the language changes it too. */
type Line = (lang: Settings['lang']) => string[];
type Panel = 'menu' | 'journal' | 'rules' | 'counter' | { build: Build } | null;

export function Partie({ game, fresh, speed, settings, setSettings, touches, answer, onHome, onEnd }: PartieProps) {
  const t = TEXTS[settings.lang];
  const { help } = settings;
  const me = game.saved.seat;
  /** Across the table. One today: every reading of the state below goes through this seat or through `rivals`. */
  const opp = rivals(game)[0];
  const level = game.saved.level;
  const persona = personaOf(level);
  const pace = speed * (settings.fast ? 1.8 : 1);
  const name = persona.name[settings.lang];
  const namesIn = useCallback((lang: Settings['lang']): Names => ({ me, of: () => personaOf(level).name[lang] }), [me, level]);
  const names = useMemo(() => namesIn(settings.lang), [namesIn, settings.lang]);

  const truth = useRef(game);
  const [screen, setScreen] = useState<Screen>({ g: game, x: game.shown });
  const [phase, setPhase] = useState<'mine' | 'moving'>('moving');
  const [turn, setTurn] = useState<Turn>(EMPTY);
  /** Marks of the person's own move, kept on the table while it is told. */
  const [frozen, setFrozen] = useState<View | null>(null);
  /** The answer to the last touch: a refusal, or a yes to a card that was already in the move. */
  const [reply, setReply] = useState<{ lines: string[]; no: boolean } | null>(null);
  /** The sentence outside of composing: what is being told, or whose turn it is. */
  const [say, setLine] = useState<Line>(() => () => ['']);
  const setSay = useCallback((line: Line) => setLine(() => line), []);
  const [says, setSays] = useState<Says>(null);
  /** What the person says, next to their button. The answer comes when it goes. */
  const [words, setWords] = useState<Quick | null>(null);
  const answering = useRef<{ timer?: ReturnType<typeof setTimeout>; until: number }>({ until: 0 });
  /** The hand as it was when the turn began: holes close at that moment only. */
  const [row, setRow] = useState<number[]>([]);
  const [shownCard, setShownCard] = useState<number | null>(null);
  const [peeled, setPeeled] = useState(0);
  const [bigCry, setBigCry] = useState<'haibo' | null>(null);
  const [gain, setGain] = useState<{ who: 'moi' | 'lui'; n: number; id: number } | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  /** The note on building is on the table. */
  const [tip, setTip] = useState(false);
  useLayer(onHome, false);

  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLElement>(null);
  const hand = useRef<HTMLElement>(null);
  const spot = useRef<HTMLSpanElement>(null);
  const stage = useRef<Stage | null>(null);
  const sizes = useSizes(root, table, hand);
  useFit(root);
  const now = useRef({ t, screen, sizes, turn, phase, settings, names });
  now.current = { t, screen, sizes, turn, phase, settings, names };

  const { s } = screen.x;
  const mine = phase === 'mine' && screen.g === truth.current && s.toMove === me && !s.done;
  const position = useMemo(() => (mine ? prepare(s) : null), [mine, s]);
  const view = useMemo(() => (position ? read(position, turn) : null), [position, turn]);
  const tabs = useMemo(() => (position && help ? tabsOf(position) : null), [position, help]);
  const talk = useMemo<Voice[]>(() => voices(screen.g.log, me, level), [screen.g.log, me, level]);

  // ---------------------------------------------------------------- the story, move by move

  /** Tells one move already played by the engine, then shows the table after it. */
  const tell = useCallback(async (before: Game, after: Game) => {
    const st = stage.current!;
    const entry = after.log[after.log.length - 1];
    const { move } = entry;
    const isMine = entry.seat === me;
    const mid = justAfter(entry.before, move);
    const midShown = showNext(before.shown, mid);
    const voice = voices(after.log, me, level).at(-1)!;
    // Where things will lie: the table as it stands once the move is played.
    const plan = () => tablePlan(now.current.sizes.table, midShown);
    const tableBox = () => table.current!.getBoundingClientRect();
    const build = mid.builds.find((b) => b.owner === entry.seat);
    await tellMove(st, {
      root: root.current!,
      move,
      mine: isMine,
      reveal: (c) => {
        flushSync(() => setShownCard(c));
        return spot.current!;
      },
      peel: () => flushSync(() => setPeeled((n) => n + 1)),
      slot: () => {
        const p = plan().loose(nextSlot(before.shown, [...move.take, ...move.pre]));
        const b = tableBox();
        return { x: b.left + p.x, y: b.top + p.y, w: p.w };
      },
      buildAt: () => {
        const p = plan().build(rowOf({ owner: entry.seat }, me), build?.cards.length ?? 1);
        const b = tableBox();
        return { x: b.left + p.x, y: b.top + p.y };
      },
      onStrike: () => {
        if (!isMine) flushSync(() => setSay((lang) => TEXTS[lang].theirs(entry.before, move, namesIn(lang))));
      },
      hard: !!voice.slap,
      against: !!lossOf(entry, me),
    });
    const i = after.log.length - 1;
    const settled = !after.s.done && after.s.deal === mid.deal;
    flushSync(() => {
      setScreen({ g: after, x: settled ? after.shown : midShown });
      setShownCard(null);
      setPeeled(0);
      setFrozen(null);
      // An answer to the person is left the time to be read: the big sentence tells the move anyway.
      if (performance.now() < answering.current.until) {
        if (voice.cry === 'ebanah') setSays({ kind: 'cry', i });
      } else if (!isMine) setSays({ kind: voice.announce ? 'announce' : 'coup', i });
      else if (voice.cry === 'ebanah') setSays({ kind: 'cry', i });
      else if (voice.line) setSays({ kind: 'line', i });
      if (move.type === 'capture') setGain({ who: isMine ? 'moi' : 'lui', n: cardsOf(entry.before, move).length, id: i });
      if (voice.cry === 'haibo') setBigCry('haibo');
    });
    st.clear();
    if (voice.cry) shout(voice.cry, now.current.settings.lang);
    if (voice.cry === 'haibo') void st.wait(900).then(() => setBigCry(null));
    if (!isMine && voice.line) void st.wait(1600).then(() => setSays((x) => (x && x.kind === 'coup' && x.i === i ? { kind: 'line', i } : x)));

    if (after.s.done) {
      const left = mid.loose.length;
      if (left && mid.lastCapturer >= 0) {
        const who = mid.lastCapturer === me ? 'moi' : 'lui';
        setSay((lang) => TEXTS[lang].sweep(who === 'moi' ? null : personaOf(level).name[lang], left));
        await tellSweep(st, root.current!, who);
        flushSync(() => {
          setScreen({ g: after, x: after.shown });
          setGain({ who, n: left, id: i + 1000 });
        });
        st.clear();
      }
      await st.wait(1300);
      return;
    }
    if (after.s.deal !== mid.deal) {
      setSay((lang) => TEXTS[lang].secondDeal);
      await st.wait(500);
      flushSync(() => setScreen({ g: after, x: after.shown }));
      await tellDeal(st, root.current!);
      await st.wait(300);
    } else if (voice.cry) await st.wait(500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keep = (g: Game) => {
    truth.current = g;
    if (g.test) return;
    // Until the person plays, the game left on the home screen stays there. The last one stays until its score is seen.
    if (begun(g)) saveGame(g.saved);
    if (g.s.done) {
      const r = resultOf(g);
      addResult(level, r.mine > r.theirs);
    }
  };

  /** Closes the holes of the hand, but never under a finger: then when it lifts. */
  const pressed = useRef(false);
  const settle = useRef(() => {});
  settle.current = () => {
    if (!pressed.current) setRow(truth.current.s.hands[me]);
  };
  useEffect(() => {
    const down = (e: PointerEvent) => {
      pressed.current = !!hand.current?.contains(e.target as Node);
    };
    const up = () => {
      if (!pressed.current) return;
      pressed.current = false;
      // After the gesture itself has been read.
      setTimeout(() => now.current.phase === 'mine' && settle.current());
    };
    const on = [['pointerdown', down], ['pointerup', up], ['pointercancel', up]] as const;
    for (const [k, f] of on) window.addEventListener(k, f as EventListener, true);
    return () => {
      for (const [k, f] of on) window.removeEventListener(k, f as EventListener, true);
    };
  }, []);

  const myTurn = useCallback((note?: Line) => {
    const g = truth.current;
    stage.current!.calm();
    const p = prepare(g.s);
    const last = g.log[g.log.length - 1];
    const loss = last ? lossOf(last, me) : null;
    const told = last && last.seat !== me && last.before.deal === g.s.deal ? last : null;
    const idle = p.moves.every((m) => m.type === 'discard');
    setSay(
      note ??
      ((lang) => {
        const x = TEXTS[lang];
        return told ? x.yourTurnAfter(told.before, told.move, namesIn(lang), loss, idle) : idle ? x.nothingToTake : x.yourTurn;
      }),
    );
    // A card chosen while waiting stays chosen if it can still be played.
    setTurn((old) => (old.card !== null && p.moves.some((m) => m.card === old.card) ? { ...EMPTY, card: old.card } : EMPTY));
    setPhase('mine');
    settle.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const theirTurns = useCallback(async (first?: Move) => {
    const st = stage.current!;
    let note: Line | undefined;
    while (!truth.current.s.done && truth.current.s.toMove !== me) {
      const g = truth.current;
      let waiting = true;
      const pause = st.wait(450);
      void st.wait(700).then(() => waiting && setSay((lang) => TEXTS[lang].thinking(personaOf(level).name[lang])));
      const bot = first ? { move: first, level } : await askBot(g.s, level as Level, botSeed(g));
      first = undefined;
      await pause;
      waiting = false;
      // The hardest levels need a network; when it cannot load, another level answers. Said once.
      if (bot.level !== level && !g.log.some((e) => e.seat !== me)) note = (lang) => TEXTS[lang].standIn(personaOf(level).name[lang]);
      const after = playOn(g, bot.move);
      keep(after);
      await tell(g, after);
    }
    if (truth.current.s.done) onEnd(truth.current);
    else myTurn(note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const st = new Stage(layer.current!, pace);
    stage.current = st;
    let live = true;
    const begin = async () => {
      if (fresh && !game.log.length) {
        setSays({ kind: 'start' });
        setSay(() => ['Cassino 40']);
        // The hand is drawn once its zone is measured, at the end of this same task.
        await null;
        await tellDeal(st, root.current!);
      } else if (game.log.length) {
        const i = game.log.map((e) => e.seat === opp).lastIndexOf(true);
        if (i >= 0) setSays({ kind: 'coup', i });
      }
      if (!live) return;
      if (game.s.toMove === me) {
        myTurn();
        if (touches) {
          const p = prepare(game.s);
          let a: Answer = { turn: EMPTY };
          for (const k of touches) a = k[0] === 'H' ? touchHand(p, a.turn, Number(k.slice(2))) : touchItem(p, a.turn, k);
          take(a, p.s);
        }
      } else await theirTurns(answer);
    };
    void begin();
    const talk = answering.current;
    return () => {
      live = false;
      clearTimeout(talk.timer);
      st.leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage.current) stage.current.speed = pace;
  }, [pace]);
  // The same game played further in another tab: this one goes home, where the game waits.
  useEffect(() => onOtherTab((g) => !game.test && g && (g.id !== game.saved.id || g.moves.length > truth.current.saved.moves.length) && onHome()), [game, onHome]);

  // ---------------------------------------------------------------- composing

  const take = (a: Answer, state: State = s) => {
    asked.current = false;
    const { t: x, names: who } = now.current;
    setTurn(a.turn);
    setReply(a.refusal ? { lines: x.refuse(state, a.refusal, who), no: true } : a.yes ? { lines: x.yes(state, a.yes, who), no: false } : null);
    if (a.pulse) root.current?.querySelector(`[data-item="${a.pulse}"]`)?.animate([{ filter: 'none', scale: 1 }, { scale: 1.07 }, { scale: 1 }], 150);
  };
  /** Refused: the card touched shakes its head. */
  const shake = (key: string) => {
    if (stage.current?.still) return;
    root.current?.querySelector(key[0] === 'H' ? `[data-hand="${key.slice(2)}"]` : `[data-item="${key}"]`)?.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], 180);
  };

  const onHand = (card: number) => {
    const { phase: ph } = now.current;
    if (ph !== 'mine') {
      // Waiting: a card can be chosen ahead of time.
      setTurn((old) => (old.card === card ? EMPTY : { ...EMPTY, card }));
      return;
    }
    if (!position) return;
    const a = touchHand(position, turn, card);
    take(a);
    if (a.refusal) shake(`H:${card}`);
  };
  const onItem = (key: string) => {
    if (!position) {
      stage.current?.hurry();
      return;
    }
    const a = touchItem(position, turn, key);
    take(a);
    if (a.refusal) shake(key);
  };

  // One list of drag callbacks, always the latest ones.
  const beforeDrag = useRef<Turn>(EMPTY);
  /** A drag began; a finger that only slips is a tap and never lifts. */
  const lifted = useRef(false);
  /** The hand card was refused when lifted: dropping it changes nothing, and the refusal stays. */
  const blocked = useRef(false);
  const drags = useRef({ lift: (_k: string) => {}, drop: (_k: string, _t: string) => {}, tap: (_k: string) => {}, cancel: () => {} });
  drags.current = {
    lift: (key) => {
      beforeDrag.current = turn;
      lifted.current = true;
      blocked.current = false;
      if (!position || key[0] !== 'H' || turn.card === Number(key.slice(2))) return;
      const a = touchHand(position, turn, Number(key.slice(2)));
      take(a);
      if (a.refusal) {
        blocked.current = true;
        shake(key);
      }
    },
    tap: (key) => {
      const was = lifted.current;
      lifted.current = false;
      if (key[0] !== 'H') return onItem(key);
      if (!was) return onHand(Number(key.slice(2)));
      // Lifting already chose the card; coming back is a tap on the turn as it was.
      if (blocked.current) return;
      if (!position) return onHand(Number(key.slice(2)));
      take(touchHand(position, beforeDrag.current, Number(key.slice(2))));
    },
    drop: (key, target) => {
      lifted.current = false;
      if (!position) return key[0] === 'H' ? onHand(Number(key.slice(2))) : undefined;
      if (blocked.current) return shake(key);
      const { turn: held } = now.current;
      const steps: string[] = [];
      // Lifted during the opponent's move: the card is chosen only now.
      if (key[0] === 'H' && held.card !== Number(key.slice(2))) steps.push(key);
      if (key[0] !== 'H' && !held.touched.includes(key)) steps.push(key);
      if (target !== 'table' && !held.touched.includes(target)) steps.push(target);
      let a: Answer = { turn: held };
      for (const k of steps) {
        a = k[0] === 'H' ? touchHand(position, a.turn, Number(k.slice(2))) : touchItem(position, a.turn, k);
        if (a.refusal) {
          shake(k);
          // Nothing is prepared by a refused drop.
          take({ ...a, turn: beforeDrag.current });
          return;
        }
      }
      if (steps.length) take({ ...a, pulse: undefined, yes: undefined });
    },
    cancel: () => {
      lifted.current = false;
      setTurn(beforeDrag.current);
    },
  };
  useEffect(
    () =>
      attachDrag(root.current!, layer.current!, {
        can: () => true,
        lift: (k) => flushSync(() => drags.current.lift(k)),
        drop: (k, x) => drags.current.drop(k, x),
        tap: (k) => drags.current.tap(k),
        cancel: () => drags.current.cancel(),
      }),
    [],
  );

  const refused = !!reply?.no && mine;
  const faces = position && view ? buttonFaces(position, turn, view, t, refused, names) : [];
  // A button whose words just changed ignores presses for 300 ms: a double tap must not play another move.
  const signature = faces.map((f) => f.label + f.button.key + turn.card + turn.touched.join()).join('|');
  const changedAt = useRef(0);
  const oldSignature = useRef('');
  useLayoutEffect(() => {
    if (oldSignature.current !== signature) {
      oldSignature.current = signature;
      changedAt.current = performance.now();
    }
  }, [signature]);

  // Pressed too early, a button whose words are still the same at the end of the 300 ms counts all the same.
  const early = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<(key: string, words: string) => void>(() => {});
  latest.current = (key, words) => {
    const f = faces.find((x) => x.button.key === key && x.label === words);
    if (f && signature === oldSignature.current) void confirm(f);
  };
  /** The row changed because a button was pressed: a second press there is a double tap, not a choice. */
  const asked = useRef(false);
  useEffect(() => () => clearTimeout(early.current), [signature]);

  const confirm = async (f: (typeof faces)[number]) => {
    if (!mine) return;
    const left = 300 / speed - (performance.now() - changedAt.current);
    if (left > 0) {
      clearTimeout(early.current);
      if (!asked.current) early.current = setTimeout(() => latest.current(f.button.key, f.label), left + 1);
      return;
    }
    if (f.button.kind === 'ask') {
      asked.current = true;
      setTurn({ ...turn, path: [...turn.path, f.button.key] });
      return;
    }
    const before = truth.current;
    const after = playOn(before, f.button.move);
    // The keyboard's focus goes to the neighbour of the card that leaves.
    const cards = [...hand.current!.querySelectorAll<HTMLElement>('[data-hand]')];
    const at = cards.findIndex((c) => c.dataset.hand === String(f.button.kind === 'play' ? f.button.move.card : ''));
    (cards[at + 1] ?? cards[at - 1])?.focus({ preventScroll: true });
    keep(after);
    // The sentence of the move stays while it is told.
    const said = composing(position!, turn, view!, t, names, { help: false });
    flushSync(() => {
      setSay(() => (view!.options.length === 1 ? said : t.mine(before.s, (f.button as { move: Move }).move, names)));
      setReply(null);
      setPhase('moving');
      setFrozen(view);
      setTurn(EMPTY);
    });
    await tell(before, after);
    if (after.s.done) onEnd(after);
    else await theirTurns();
  };
  // The first time a build is offered, a note on the table says what building is, where the build will lie.
  const newBuild = help && view && turn.card !== null && !s.builds.some((b) => b.owner === me) ? view.options.find((m) => m.type === 'build') : undefined;
  useEffect(() => {
    if (!newBuild) setTip(false);
    else if (!settings.buildTip) {
      setTip(true);
      setSettings({ ...settings, buildTip: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newBuild]);

  // Once per device, on the first turn: what the tabs on the hand cards mean. It leaves at the first touch.
  const [tabNote, setTabNote] = useState(false);
  const signs = !!tabs && [...tabs.values()].some((x) => x.take || x.build);
  const lastMove = screen.g.log.at(-1);
  const atRest = signs && mine && !(lastMove && lossOf(lastMove, me)) && turn.card === null && !turn.touched.length && !reply && !s.builds.some((b) => b.owner === me);
  useEffect(() => {
    if (!atRest) setTabNote(false);
    else if (!settings.tabTip) {
      setTabNote(true);
      setSettings({ ...settings, tabTip: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atRest]);

  const hint = async () => {
    if (!mine || !position) return;
    const { move } = await askBot(s, 'regular', botSeed(truth.current));
    if (now.current.phase !== 'mine' || truth.current.s !== s) return;
    take({ turn: turnOf(position, move) });
    setReply({ lines: now.current.t.advice(s, move, now.current.names), no: false });
  };

  const cancel = () => {
    setTurn(EMPTY);
    setReply(null);
  };

  // ---------------------------------------------------------------- keyboard

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (mine && !panel && !root.current!.querySelector('.phrases')) cancel();
      return;
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-rove]');
    if (!step || !at) return;
    const all = [...root.current!.querySelectorAll<HTMLElement>(`[data-rove="${at.dataset.rove}"]`)];
    e.preventDefault();
    all[(all.indexOf(at) + step + all.length) % all.length].focus();
  };
  // One Tab stop per group: the table, the hand, the buttons.
  useLayoutEffect(() => {
    for (const group of ['table', 'main', 'valider', 'dire']) {
      const all = [...root.current!.querySelectorAll<HTMLElement>(`[data-rove="${group}"]`)];
      const on = all.find((x) => x === document.activeElement) ??
        // The table opens on the first card that can be added, else on a card, never on the pile above it.
        (group === 'table' ? all.find((x) => x.closest('.table .cible')) ?? all.find((x) => x.closest('.table')) : all.find((x) => x.tabIndex === 0)) ??
        all[0];
      for (const x of all) x.tabIndex = x === on ? 0 : -1;
    }
  });

  // ---------------------------------------------------------------- drawing

  const drawn = view ?? frozen;
  const stateOf = (k: string): ItemState => (drawn?.done.has(k) ? 'done' : help && view?.possible.has(k) ? 'possible' : '');
  const composed = !!position && (turn.card !== null || turn.touched.length > 0);
  const lines = reply && mine ? reply.lines : composed ? composing(position!, turn, view!, t, names, { help }) : say(settings.lang);
  const last = screen.g.log[screen.g.log.length - 1];
  const loss = mine && last ? lossOf(last, me) : null;

  // The opponent's pile: stolen cards of the turn come off it and show the one beneath.
  const theirPile = s.piles[opp];
  const stolen: number[] = [];
  if (drawn) for (let i = theirPile.length - 1; i >= 0 && drawn.done.has(`P:${theirPile[i]}`); i--) stolen.push(theirPile[i]);
  const theirTop = theirPile[theirPile.length - 1 - stolen.length];
  const myPile = s.piles[me].slice(0, s.piles[me].length - peeled);
  const myTop = myPile[myPile.length - 1];

  const lay = view && turn.card !== null && !view.done.size && view.options.length ? turn.card : null;
  const mood: Mood = says?.kind === 'reply' ? MOODS[says.q] : !last ? '' : last.seat === opp ? (lossOf(last, me) || cardsOf(last.before, last.move).length >= 4 ? 'content' : '') : talk[talk.length - 1]?.cry === 'haibo' ? 'oh' : lossFor(last.before, last.move, opp) ? 'aie' : '';

  let bubble = '';
  if (says?.kind === 'start') bubble = linesOf(level, settings.lang, 'start')[game.saved.seed % 3];
  else if (says?.kind === 'reply') bubble = t.reply[says.q];
  else if (says && 'i' in says) {
    const e = screen.g.log[says.i];
    const v = talk[says.i];
    if (e) bubble = says.kind === 'line' && v?.line ? linesOf(level, settings.lang, v.line.kind)[v.line.pick] : says.kind === 'cry' ? t.cries.ebanah : says.kind === 'announce' && v?.announce ? t.announce(v.announce) : t.bubble(e.before, e.move);
  }
  const counts = (seat: number) => {
    const pile = s.piles[seat];
    return { cards: pile.length, spades: pile.reduce((n, c) => n + SPADE[c], 0), points: pile.filter((c) => POINTS[c] > 0) };
  };
  const theirs = counts(opp);
  const ours = counts(me);
  const wide = sizes.wide;

  const talkNow = (q: Quick) => {
    const a = answering.current;
    clearTimeout(a.timer);
    if (settings.sound && (q === 'haibo' || q === 'ebanah')) shout(q, settings.lang);
    setWords(q);
    // On its own clock: neither speeding the table up nor the opponent's move cuts a sentence short.
    a.timer = setTimeout(() => {
      setWords(null);
      setSays({ kind: 'reply', q });
      a.until = performance.now() + 1500 / speed;
    }, 1400 / speed);
  };

  let sheet: ReactNode = null;
  if (panel === 'menu')
    sheet = (
      <Menu t={t} settings={settings} setSettings={setSettings} onOpen={setPanel} onQuit={onHome} kept={!game.test && begun(screen.g)} />
    );
  else if (panel === 'journal') sheet = <Journal g={screen.g} me={me} t={t} names={names} />;
  else if (panel === 'rules') sheet = <Rules t={t} help={help} preset={game.saved.preset} />;
  else if (panel === 'counter') sheet = <Counter s={s} me={me} t={t} names={names} />;
  const titles = { menu: t.menu, journal: t.journal, rules: t.rules, counter: t.counter };

  return (
    <div className={`partie${wide ? ' large' : ''}`} ref={root} onKeyDown={onKey}>
      <main className="jeu" inert={!!panel}>
        <header className="haut" style={{ '--coul': persona.colour } as React.CSSProperties}>
          <div className="coin">
            <button type="button" className="ico" onClick={onHome} aria-label={t.back}>
              <Icon name="back" />
            </button>
            {!wide && (
              <button type="button" className="ico" onClick={() => setPanel('journal')} aria-label={t.journal}>
                <Icon name="journal" />
              </button>
            )}
          </div>
          <div className="lui">
            <div className="portrait">
              <Face level={level} mood={mood} />
              <b>{name}</b>
            </div>
            <div className="infos">
              <div className="dire">{bubble ? <p className="bulle"><Rich text={bubble} t={t} /></p> : <p className="niveau">{persona.level[settings.lang]}</p>}</div>
              <div className="avoir">
                <div className="tas" data-tas="lui">
                  {theirTop !== undefined ? (
                    <button type="button" className={cardClasses(theirTop, `dessus ${stateOf(`P:${theirTop}`) === 'possible' ? 'cible' : ''}`)} data-item={`P:${theirTop}`} data-rove="table" onClick={() => onItem(`P:${theirTop}`)} aria-label={`${t.theirPile(name)} : ${cardLabel(theirTop, t, stateOf(`P:${theirTop}`) === 'possible' ? t.state.possible : undefined)}`}>
                      <CardFace c={theirTop} body={false} />
                      {s.lastCapturer === opp && <span className="derniere" data-ajuste>{t.lastTakerShort}</span>}
                    </button>
                  ) : (
                    <span className="vide" role="img" aria-label={`${t.theirPile(name)} : ${t.emptyPile}`} />
                  )}
                  {gain?.who === 'lui' && <Gain key={gain.id} n={gain.n} />}
                  {stolen.length > 0 && (
                    <span className="volees">
                      {stolen.map((c) => (
                        <button type="button" key={c} className={cardClasses(c, 'dedans')} data-item={`P:${c}`} data-rove="table" onClick={() => onItem(`P:${c}`)} aria-label={cardLabel(c, t, t.state.inTurn)}>
                          <CardFace c={c} body={false} />
                          <span className="vole"><VoleTag text={t.stolenTag('')} /></span>
                          <Tick />
                        </button>
                      ))}
                    </span>
                  )}
                </div>
                <ul className="comptes">
                  <li data-ajuste>{t.inHand(s.hands[opp].length - (shownCard !== null ? 1 : 0))}</li>
                  <li data-ajuste>{t.cards(theirs.cards)}</li>
                  <li data-ajuste>{t.spades(theirs.spades)}</li>
                </ul>
                <Points cards={theirs.points} t={t} />
              </div>
            </div>
          </div>
          <div className="coin">
            <button type="button" className="ico" onClick={() => setPanel('menu')} aria-label={t.menu}>
              <Icon name="menu" />
            </button>
            {help && (
              <button type="button" className="ico" onClick={hint} aria-label={t.hint} aria-disabled={!mine}>
                <Icon name="hint" />
              </button>
            )}
          </div>
        </header>

        <section className="table" ref={table} aria-label={t.table} onClick={() => phase === 'moving' && stage.current?.hurry()}>
          {sizes.table.w > 0 && (
            <Table x={screen.x} look={settings.table} me={me} size={sizes.table} level={level} name={name} t={t} stateOf={stateOf} onItem={onItem} onOpen={(build) => setPanel({ build })} ghost={lay !== null ? { card: lay, slot: nextSlot(screen.x) } : null} note={tip && newBuild ? t.buildNote(s, newBuild) : tabNote ? t.signs : null} trace={loss?.build !== undefined && !loss.raised ? { value: loss.build } : null} />
          )}
          {shownCard !== null && (
            <span className="montre">
              <Card c={shownCard} t={t} ref={spot} />
            </span>
          )}
          {bigCry && <strong className="cri" aria-hidden="true">{t.cries.haibo}</strong>}
        </section>

        {sizes.table.w > 0 && <Dire corner={tablePlan(sizes.table, screen.x).corner} words={words} onSay={talkNow} t={t} />}

        <Phrase lines={lines} t={t} refused={refused} width={sizes.w} />

        <section className="main" ref={hand} aria-label={t.yourHand}>
          {sizes.hand.w > 0 && (
            <Hand places={places(screen.g, s, row)} size={sizes.hand} wide={wide} t={t} chosen={turn.card} possible={help && turn.card === null && turn.touched.length && view ? view.hand : null} tabs={turn.card === null && !turn.touched.length ? tabs : null} onCard={onHand} />
          )}
        </section>

        <section className="moi">
          <div className="tas" data-tas="moi">
            {myTop !== undefined ? (
              <span className={cardClasses(myTop, 'dessus')} data-pris={`P:${myTop}`} role="img" aria-label={`${t.yourPile} : ${cardLabel(myTop, t, s.lastCapturer === me ? t.lastTaker : undefined)}`}>
                <CardFace c={myTop} body={false} />
                {s.lastCapturer === me && <span className="derniere" data-ajuste>{t.lastTakerShort}</span>}
              </span>
            ) : (
              <span className="vide" role="img" aria-label={`${t.yourPile} : ${t.emptyPile}`} />
            )}
            {gain?.who === 'moi' && <Gain key={gain.id} n={gain.n} />}
          </div>
          <ul className="comptes">
            <li data-ajuste>{t.cards(ours.cards)}</li>
            {loss?.cards.length ? (
              <li className="perte" data-ajuste>
                <Rich text={loss.cards.length > 1 ? t.stolenMany(loss.cards.length) : t.stolenTag(cardText(loss.cards[0]))} t={t} />
              </li>
            ) : (
              <li data-ajuste>{t.spades(ours.spades)}</li>
            )}
          </ul>
          <Points cards={ours.points} t={t} />
          <div className={`actions n${Math.max(1, faces.length)}`}>
            {faces.length ? (
              faces.map((f) => (
                <button type="button" key={f.button.key} className={`btn${f.strong ? '' : ' second'}`} data-rove="valider" data-ajuste onClick={() => void confirm(f)}>
                  <span><Rich text={f.label} t={t} /></span>
                </button>
              ))
            ) : (
              <button type="button" className="btn repos" data-rove="valider" data-ajuste aria-disabled="true">
                {t.confirm}
              </button>
            )}
          </div>
        </section>
      </main>

      {wide && (
        <aside className="colonne" inert={!!panel}>
          <h2>{t.journal}</h2>
          <Journal g={screen.g} me={me} t={t} names={names} />
        </aside>
      )}

      {typeof panel === 'object' && panel && (
        <div className="voile" onClick={() => setPanel(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <BuildSheet b={panel.build} name={panel.build.owner === me ? null : name} t={t} onClose={() => setPanel(null)} />
          </div>
        </div>
      )}
      {typeof panel === 'string' && (
        <Sheet key={panel} title={titles[panel]} t={t} onClose={() => setPanel(null)}>
          {sheet}
        </Sheet>
      )}
      <div className="calque" ref={layer} />
      <div className="lu" role="status">
        {aloud(lines[0], t)}
      </div>
    </div>
  );
}

/** The opponent's face while it answers. */
const MOODS: Record<Quick, Mood> = { wellPlayed: 'content', thanks: 'content', haibo: 'oh', eish: 'aie', ebanah: 'aie', hurry: '' };
const cardText = (c: number) => `${c % 10 ? (c % 10) + 1 : 'A'}${'♠♥♦♣'[Math.floor(c / 10)]}`;
/** The cards that score, in a pile: always in sight, for both sides. */
const Points = ({ cards, t }: { cards: number[]; t: Texts }) => (
  <div className="points" data-ajuste role="group" aria-label={t.points(cards.reduce((n, c) => n + POINTS[c], 0))}>
    {cards.map((c) => (
      <Chip key={c} c={c} t={t} />
    ))}
  </div>
);
const VoleTag = ({ text }: { text: string }) => <>{text.trim()}</>;
const Gain = ({ n }: { n: number }) => (
  <span className="gain" aria-hidden="true">
    +{n}
  </span>
);

/** Did this move take something from `seat`? */
function lossFor(before: State, m: Move, seat: number): boolean {
  return m.steals.length + m.preSteals.length > 0 || m.type === 'takeover' || (m.type === 'capture' && before.builds.some((b) => b.owner === seat && b.value === m.value));
}

interface Sizes {
  w: number;
  wide: boolean;
  table: { w: number; h: number };
  hand: { w: number; h: number };
}
function useSizes(root: React.RefObject<HTMLElement | null>, table: React.RefObject<HTMLElement | null>, hand: React.RefObject<HTMLElement | null>): Sizes {
  const [sizes, set] = useState<Sizes>({ w: 0, wide: isWide(), table: { w: 0, h: 0 }, hand: { w: 0, h: 0 } });
  useLayoutEffect(() => {
    const measure = () => {
      const a = table.current!;
      const b = hand.current!;
      set((old) => {
        const next: Sizes = { w: a.clientWidth, wide: isWide(), table: { w: a.clientWidth, h: a.clientHeight }, hand: { w: b.clientWidth, h: b.clientHeight } };
        return JSON.stringify(old) === JSON.stringify(next) ? old : next;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root.current!);
    ro.observe(table.current!);
    ro.observe(hand.current!);
    return () => ro.disconnect();
  }, [root, table, hand]);
  return sizes;
}
/** Same limits as the "large" rules of style.css. */
export const isWide = () => typeof innerWidth !== 'undefined' && innerWidth >= 1000 && innerHeight >= 480;
