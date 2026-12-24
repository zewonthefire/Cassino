// The game on screen. Two states live here: the engine's (`truth`, always ahead) and the one shown (`shown`),
// which catches up one move at a time through jeu/scene.ts.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Level, Order } from '@kassino/bots';
import { RANK, exactMoveKey, takeoverFrom, type Build, type Move, type State } from '@kassino/engine';
import { askBot, type BotMove } from '../../../web/src/game/ai.ts';
import { orderFits } from '../../../web/src/game/useGame.ts';
import { useFit } from '../jeu/ajuster.ts';
import { placeOf, seatAt, tableOf } from '../jeu/convives.ts';
import { attachDrag } from '../jeu/glisser.ts';
import { PACES, addResult, modeOf, onOtherTab, recordKey, saveGame, type Settings } from '../jeu/memoire.ts';
import { begun, botSeed, givenOf, harm, justAfter, lossesOf, lostBy, nextSlot, places, playOn, playedElsewhere, resultOf, rewind, roundOf, saidTo, showNext, sinceMine, type Entry, type Game, type Loss, type Shown } from '../jeu/partie.ts';
import { linesOf, repliesOf, type Mood, type ReplyKind } from '../jeu/personnages.ts';
import { buttonFaces, composing } from '../jeu/phrase.ts';
import { isWide, showAt, type Box } from '../jeu/plan.ts';
import { scripted } from '../jeu/positions.ts';
import { arrived, useLoad } from '../jeu/reseau.ts';
import { useLayer } from '../jeu/retour.ts';
import { DUEL, ROUND, Stage, restOf, tellDeal, tellMove, tellSweep } from '../jeu/scene.ts';
import { clink, cry as shout } from '../jeu/son.ts';
import { EMPTY, cardsOf, prepare, read, tabsOf, turnOf, touchHand, touchItem, whyOf, type Answer, type Turn, type View } from '../jeu/tour.ts';
import { voices, type Voice } from '../jeu/voix.ts';
import { TEXTS, aloud, type Names, type Quick } from '../textes.ts';
import { Card, CardFace, Rich, cardClasses, cardLabel } from './dessins.tsx';
import { Dire } from './Dire.tsx';
import { Gain, Haut, Points, Tally, sideOf, type PileView } from './Haut.tsx';
import { Hand } from './Main.tsx';
import { Counter, Journal, Menu, Rules, Sheet } from './Panneaux.tsx';
import { Phrase, Recit, type Told } from './Phrase.tsx';
import { BuildSheet, Table, tablePlan, type ItemState } from './Table.tsx';

export interface PartieProps {
  game: Game;
  /** A new deal: the cards are dealt on screen. False when a saved game is opened again. */
  fresh: boolean;
  speed: number;
  settings: Settings;
  setSettings: (s: Settings) => void;
  /** Test positions: first touches, and the computers' first moves. */
  touches?: string[];
  answers?: ((m: Move) => boolean)[];
  onHome: () => void;
  onEnd: (g: Game) => void;
  /** Two people on one phone: what comes after the person's move, instead of a computer's turn. */
  pass?: (g: Game, said: Quick | null) => void;
  /** Two people on one phone: what the other one said during their turn. */
  told?: Quick | null;
  onMoved?: (g: Game) => void;
}

/** What is on screen: the game up to the last move told, and the table as it stands at this beat. */
interface Screen {
  g: Game;
  x: Shown;
}
/** What is in a bubble, and whose it is. */
type Says = ({ kind: 'dit'; q: Quick; seat: number } | { kind: 'understood'; seat: number } | { kind: 'coup' | 'line' | 'cry' | 'announce'; i: number; seat: number } | { kind: 'start'; seat: number } | { kind: 'reply'; q: ReplyKind; pick: number; seat: number }) | null;
/** A sentence kept as a function, so that changing the language changes it too. */
type Line = (lang: Settings['lang']) => string[];
type Panel = 'menu' | 'journal' | 'rules' | 'counter' | { build: Build } | null;

export function Partie({ game, fresh, speed, settings, setSettings, touches, answers, onHome, onEnd, pass, told: saidBefore, onMoved }: PartieProps) {
  const t = TEXTS[settings.lang];
  const { help } = settings;
  const me = game.saved.seat;
  const seats = useMemo(() => tableOf(game.saved), [game]);
  const { players, guests, partner } = seats;
  const { levels } = game.saved;
  const round = players > 2;
  const place = (seat: number) => placeOf(seat, me, players);
  /** Whoever plays after the person. */
  const next = (me + 1) % players;
  const pace = speed * PACES[settings.pace];
  const namesIn = useCallback((lang: Settings['lang']): Names => ({ me, of: (seat) => guests[seat]?.name[lang] ?? '' }), [me, guests]);
  const names = useMemo(() => namesIn(settings.lang), [namesIn, settings.lang]);

  const truth = useRef(game);
  /** One phone for two: the screen opens before what the other has just played, and tells it again. */
  const [opening] = useState(() => (pass && sinceMine(game, me) ? rewind(game, sinceMine(game, me)) : game));
  const [screen, setScreen] = useState<Screen>({ g: opening, x: opening.shown });
  const [phase, setPhase] = useState<'mine' | 'moving'>('moving');
  const [turn, setTurn] = useState<Turn>(EMPTY);
  /** Marks of the person's own move, kept on the table while it is told. */
  const [frozen, setFrozen] = useState<View | null>(null);
  /** The answer to the last touch: a refusal, or a yes to a card that was already in the move. */
  const [reply, setReply] = useState<{ lines: string[]; no: boolean; /** The refusal leaves nothing to confirm. */ mute?: boolean } | null>(null);
  /** The sentence outside of composing: what is being told, or whose turn it is. */
  const [say, setLine] = useState<Line>(() => () => ['']);
  const setSay = useCallback((line: Line) => setLine(() => line), []);
  /** With several others: the move whose card just fell, written before the table shows it. */
  const [falling, setFalling] = useState<Entry | null>(null);
  const [says, setSays] = useState<Says>(null);
  /** Who has been thinking for a while: a strong level may still be on its way. */
  const [slow, setSlow] = useState<number | null>(null);
  /** Whose move it is, from the moment they think to the end of what is told. */
  const [acting, setActing] = useState<number | null>(null);
  /** With several others, what the voice says besides the round: a piece of advice, a level that did not load, the last cards picked up. */
  const [aside, setAside] = useState<Line | null>(null);
  const load = useLoad(slow === null ? [] : [levels[slow]], players, game.saved.preset);
  /** What the person says, next to their button. The answer comes when it goes. */
  const [words, setWords] = useState<{ quick: Quick } | { order: Order | null } | null>(null);
  /** Four players: the order that holds, as the partner understood it. */
  const [order, setOrder] = useState<Order | null>(game.saved.order ?? null);
  /** How many times each kind of words was answered: the two answers take turns. */
  const told = useRef(new Map<ReplyKind, number>());
  /** The yellow tabs were explained on this screen: a move played then settles it. */
  const tabSeen = useRef(false);
  /** Two people on one phone: said during this turn, read by the other one when the phone reaches them. */
  const saying = useRef<Quick | null>(null);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  const answering = useRef<{ timer?: ReturnType<typeof setTimeout>; until: number }>({ until: 0 });
  /** The hand as it was when the person's last move began: its hole closes during the others' turn. */
  const [row, setRow] = useState<number[]>([]);
  /** The card somebody shows before playing it, and where on the table. */
  const [shownCard, setShownCard] = useState<{ card: number; seat: number; at: Box } | null>(null);
  /** Cards already off the piles in the move being told. */
  const [peeled, setPeeled] = useState<number[]>([]);
  const [bigCry, setBigCry] = useState<'haibo' | null>(null);
  const [gain, setGain] = useState<{ seat: number; n: number; id: number } | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  useLayer(onHome, false);

  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLElement>(null);
  const hand = useRef<HTMLElement>(null);
  const spot = useRef<HTMLSpanElement>(null);
  const stage = useRef<Stage | null>(null);
  const sizes = useSizes(root, table, hand);
  useFit(root);
  const now = useRef({ t, screen, sizes, turn, phase, settings, names, speed });
  now.current = { t, screen, sizes, turn, phase, settings, names, speed };

  const { s } = screen.x;
  const mine = phase === 'mine' && screen.g.s === truth.current.s && s.toMove === me && !s.done;
  const position = useMemo(() => (mine ? prepare(s) : null), [mine, s]);
  const view = useMemo(() => (position ? read(position, turn) : null), [position, turn]);
  const tabs = useMemo(() => (position && help ? tabsOf(position) : null), [position, help]);
  const talk = useMemo<Voice[]>(() => voices(screen.g.log, me, levels), [screen.g.log, me, levels]);

  // ---------------------------------------------------------------- the story, move by move

  /** The township slap on the old table: the glass jumps and rings, if it is there to be seen. */
  const jump = () => {
    const glass = root.current!.querySelector<HTMLElement>('[data-objet="verre"]');
    if (!glass || Number(glass.style.opacity) === 0) return;
    if (!stage.current!.still) glass.animate([{ translate: '0 0' }, { translate: '0 -3px', rotate: '-2deg', offset: 0.3 }, { translate: '0 0', offset: 0.6 }, { translate: '0 -1px', offset: 0.8 }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' });
    clink();
  };

  /** Tells one move already played by the engine, then shows the table after it. */
  const tell = useCallback(async (before: Game, after: Game) => {
    const st = stage.current!;
    const entry = after.log[after.log.length - 1];
    const { move } = entry;
    const isMine = entry.seat === me;
    let fell = performance.now();
    const mid = justAfter(entry.before, move);
    const midShown = showNext(before.shown, mid);
    const voice = voices(after.log, me, levels).at(-1)!;
    // Where things will lie: the table as it stands once the move is played.
    const plan = () => tablePlan(now.current.sizes.table, midShown);
    const tableBox = () => table.current!.getBoundingClientRect();
    // A move may grow the partner's build: it lies at the partner's place.
    const build = mid.builds.find((b) => (move.type === 'build' || move.type === 'takeover' ? b.value === move.value : b.owner === entry.seat));
    await tellMove(st, {
      root: root.current!,
      move,
      seat: entry.seat,
      mine: isMine,
      rhythm: round ? ROUND : DUEL,
      reveal: (card) => {
        const { table: size, wide } = now.current.sizes;
        const p = tablePlan(size, before.shown);
        const { builds } = entry.before;
        const hit = builds.find((b) => b.value === (move.type === 'takeover' ? takeoverFrom(move) : move.type === 'discard' ? 0 : move.value));
        const buildBox = (b: Build) => p.build(place(b.owner), b.cards.length);
        const looseBox = (on: (c: number) => boolean) => before.shown.slots.flatMap((c, i) => (c !== null && on(c) ? [p.loose(i)] : []));
        const at = showAt(p, size.w, size.h, wide ? { w: 84, h: 116 } : { w: 64, h: 88 }, [...(hit ? [buildBox(hit)] : []), ...looseBox((c) => move.take.includes(c) || move.pre.includes(c))], [...builds.map(buildBox), ...looseBox(() => true)], place(entry.seat));
        flushSync(() => setShownCard({ card, seat: entry.seat, at }));
        return spot.current!;
      },
      peel: (c) => flushSync(() => setPeeled((old) => [...old, c])),
      slot: () => {
        const p = plan().loose(nextSlot(before.shown, [...move.take, ...move.pre]));
        const b = tableBox();
        return { x: b.left + p.x, y: b.top + p.y, w: p.w };
      },
      buildAt: () => {
        const p = plan().build(place(build?.owner ?? entry.seat), build?.cards.length ?? 1);
        const b = tableBox();
        return { x: b.left + p.x, y: b.top + p.y };
      },
      onStrike: () => {
        fell = performance.now();
        if (!isMine)
          flushSync(() => {
            setSay((lang) => TEXTS[lang].theirs(entry.before, move, namesIn(lang)));
            if (!round) return;
            setFalling(entry);
            // Whoever spoke before is done: an answer to the person keeps its own clock.
            setSays((x) => (x?.kind === 'reply' || x?.kind === 'understood' ? x : null));
          });
        if (voice.slap) jump();
      },
      hard: !!voice.slap,
      against: lossesOf(entry, me).length > 0,
    });
    const i = after.log.length - 1;
    const settled = !after.s.done && after.s.deal === mid.deal;
    flushSync(() => {
      setScreen({ g: after, x: settled ? after.shown : midShown });
      setFalling(null);
      setShownCard(null);
      setPeeled([]);
      setFrozen(null);
      // An answer to the person is left the time to be read: the big sentence tells the move anyway.
      if (performance.now() < answering.current.until) {
        if (voice.cry?.kind === 'ebanah') setSays({ kind: 'cry', i, seat: voice.cry.seat });
      } else if (!isMine && voice.announce) setSays({ kind: 'announce', i, seat: entry.seat });
      // With several others the moves are written one under the other: a bubble would only say them again.
      else if (!isMine && round) setSays(voice.line ? { kind: 'line', i, seat: entry.seat } : voice.cry?.kind === 'ebanah' ? { kind: 'cry', i, seat: voice.cry.seat } : null);
      else if (!isMine) setSays({ kind: 'coup', i, seat: entry.seat });
      else if (voice.cry?.kind === 'ebanah') setSays({ kind: 'cry', i, seat: voice.cry.seat });
      else if (voice.line) setSays({ kind: 'line', i, seat: voice.line.seat });
      if (move.type === 'capture') setGain({ seat: entry.seat, n: cardsOf(entry.before, move).length, id: i });
      if (voice.cry?.kind === 'haibo') setBigCry('haibo');
    });
    st.clear();
    if (voice.cry) shout(voice.cry.kind, now.current.settings.lang);
    if (voice.cry?.kind === 'haibo') void st.wait(900).then(() => setBigCry(null));
    if (!isMine && !round && voice.line) void st.wait(1600).then(() => setSays((x) => (x && x.kind === 'coup' && x.i === i ? { kind: 'line', i, seat: entry.seat } : x)));

    if (after.s.done) {
      const left = mid.loose.length;
      if (left && mid.lastCapturer >= 0) {
        const who = mid.lastCapturer;
        const sweep: Line = (lang) => TEXTS[lang].sweep(who === me ? null : namesIn(lang).of(who), left);
        setSay(sweep);
        setAside(() => sweep);
        await tellSweep(st, root.current!, who);
        flushSync(() => {
          setScreen({ g: after, x: after.shown });
          setGain({ seat: who, n: left, id: i + 1000 });
        });
        st.clear();
      }
      await st.wait(1300);
      return;
    }
    if (after.s.deal !== mid.deal) {
      const first = after.s.toMove;
      setSay((lang) => TEXTS[lang].secondDeal(first === me ? null : namesIn(lang).of(first)));
      await st.wait(500);
      flushSync(() => setScreen({ g: after, x: after.shown }));
      refocus();
      await tellDeal(st, root.current!);
      await st.wait(300);
    } else if (round && !isMine && after.s.toMove !== me) await st.wait(Math.max(voice.cry ? 500 : 0, restOf((performance.now() - fell) * st.speed)));
    else if (voice.cry) await st.wait(500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keep = (g: Game) => {
    truth.current = g;
    setOrder(g.saved.order ?? null);
    onMoved?.(g);
    if (g.test) return;
    // The last one stays until its score is seen.
    saveGame(g.saved);
    // A game that another level finished says nothing about this one.
    if (g.s.done && !g.saved.standIn && !g.saved.people) {
      const r = resultOf(g);
      addResult(recordKey(players, (p) => levels[seatAt(p, me, players)]), r.won, r.mine, g.saved.id);
    }
  };

  /** Closes the hole of the hand while the others play, never under a finger, and never once it is the person's turn. */
  const pressed = useRef(false);
  const settle = useRef(() => {});
  settle.current = () => {
    if (pressed.current) return;
    if (!hand.current!.querySelector('.trou')) return setRow(truth.current.s.hands[me]);
    const cards = [...hand.current!.querySelectorAll<HTMLElement>('[data-hand]')].map((el) => ({ el, from: el.getBoundingClientRect() }));
    flushSync(() => setRow(truth.current.s.hands[me]));
    if (stage.current!.still) return;
    for (const { el, from } of cards) {
      const to = el.getBoundingClientRect();
      const [x, y] = [from.left - to.left, from.top - to.top];
      if (el.isConnected && (x || y)) el.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 240 / now.current.speed, easing: 'ease-out' });
    }
  };
  /** The focus went with a screen, a card or a button that is no longer there: it goes to the hand. */
  const refocus = () => {
    if ((document.activeElement ?? document.body) !== document.body || navigator.userActivation?.hasBeenActive === false) return;
    const first = hand.current!.querySelector<HTMLElement>('[data-hand]');
    if (first) for (const x of hand.current!.querySelectorAll<HTMLElement>('[data-hand]')) x.tabIndex = x === first ? 0 : -1;
    first?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const down = (e: PointerEvent) => {
      pressed.current = !!hand.current?.contains(e.target as Node);
    };
    const up = () => {
      if (!pressed.current) return;
      pressed.current = false;
      // After the gesture itself has been read.
      setTimeout(() => now.current.phase === 'moving' && settle.current());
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
    // The round: what cost the most is said, else the last move. The journal and the voice tell everything.
    const others = roundOf(g.log, me, g.s.deal);
    const told = others.reduce<(typeof others)[number] | undefined>((a, e) => (a && harm(a, me) > harm(e, me) ? a : e), undefined);
    const idle = p.moves.every((m) => m.type === 'discard');
    const { settings: x } = now.current;
    const lost = !!told && harm(told, me) > 0;
    const ours = partner === null ? undefined : g.s.builds.find((b) => b.owner === partner);
    let tip: Line | undefined;
    // Under the moves of the round, a tip stands where the person's build will lie: only when that place is free.
    const free = !lost && !g.s.builds.some((b) => b.owner === me);
    if (players === 3 && !x.threeTip && !begun(g) && free) {
      tip = (lang) => [TEXTS[lang].threeTip(g.saved.preset)];
      setSettings({ ...x, threeTip: true });
    } else if (ours && !x.teamTip && free) {
      tip = (lang) => [TEXTS[lang].teamTip(ours.value, namesIn(lang).of(ours.owner))];
      setSettings({ ...x, teamTip: true });
    }
    setActing(null);
    setAside(() => note ?? tip ?? null);
    setSay(
      note ??
        ((lang) => {
          const t = TEXTS[lang];
          if (tip) return tip(lang).flatMap((a) => [`${a} ${t.yourTurn[0]}`, `${a} ${t.round([])}`]);
          return told ? t.yourTurnAfter(told.before, told.move, namesIn(lang), lossesOf(told, me), idle) : idle ? t.nothingToTake : t.yourTurn;
        }),
    );
    // A card chosen while waiting stays chosen if it can still be played.
    setTurn((old) => (old.card !== null && p.moves.some((m) => m.card === old.card) ? { ...EMPTY, card: old.card } : EMPTY));
    setPhase('mine');
    // With several others, the bubble covers a part of the top: it goes once it has been read.
    if (round) quiet.current = setTimeout(() => setSays((x) => (x?.kind === 'reply' || x?.kind === 'understood' ? x : null)), 2200 / now.current.speed);
    // The hand of a new game, or of a new deal. After a move it closed up already, during the others' turn.
    setRow((old) => (g.s.hands[me].every((c) => old.includes(c)) ? old : g.s.hands[me]));
    refocus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The next computer's move, asked for while the one before is still being told. */
  const ahead = useRef<{ s: State; answer: Promise<BotMove> } | null>(null);
  const think = (g: Game): Promise<BotMove> => {
    const level = levels[g.s.toMove];
    if (ahead.current?.s !== g.s) ahead.current = { s: g.s, answer: arrived(level, players, g.saved.preset).then(() => askBot(g.s, level as Level, botSeed(g), saidTo(g))) };
    return ahead.current.answer;
  };
  const thinkAhead = (g: Game) => {
    if (!g.s.done && levels[g.s.toMove]) void think(g);
  };

  const theirTurns = useCallback(async (script: PartieProps['answers'] = []) => {
    const st = stage.current!;
    settle.current();
    let note: Line | undefined;
    const asked = [...script];
    while (!truth.current.s.done && truth.current.s.toMove !== me) {
      let g = truth.current;
      const seat = g.s.toMove;
      // A touch on the table hurries the move it interrupts, not the ones after it.
      if (round) {
        st.calm();
        setActing(seat);
      }
      let waiting = true;
      const pause = st.wait(round ? 150 : 450);
      void st.wait(700).then(() => {
        if (!waiting) return;
        setSay((lang) => TEXTS[lang].thinking(namesIn(lang).of(seat)));
        setSlow(seat);
      });
      const fits = asked.shift();
      const set = fits && scripted(g.s, fits);
      let bot: BotMove = set ? { move: set, level: levels[seat] as Level } : await think(g);
      await pause;
      // Something was asked of the partner meanwhile: whoever is thinking heard it, and thinks again.
      while (!set && truth.current.saved.order !== g.saved.order) {
        g = truth.current;
        bot = await think(g);
      }
      waiting = false;
      setSlow(null);
      // The hardest levels need a network; when it cannot load, another level answers. Said once, and the game does not count.
      if (bot.level !== levels[seat] && !g.saved.standIn) {
        note = (lang) => TEXTS[lang].standIn(namesIn(lang).of(seat));
        g = { ...g, saved: { ...g.saved, standIn: true, absent: seat } };
      }
      const after = playOn(g, bot.move);
      keep(after);
      if (!asked.length) thinkAhead(after);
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
      if (saidBefore) {
        setSays({ kind: 'dit', q: saidBefore, seat: next });
        // What was said is read before the move, that the big sentence tells anyway.
        answering.current.until = Infinity;
      }
      if (opening !== game) {
        setSay(() => ['']);
        await st.wait(500);
        for (let g = opening; g.log.length < game.log.length; ) {
          const after = g.log.length + 1 === game.log.length ? game : playOn(g, game.log[g.log.length].move);
          await tell(g, after);
          g = after;
        }
      } else if (fresh && !game.log.length) {
        if (!pass) setSays({ kind: 'start', seat: next });
        const first = game.s.toMove;
        setSay((lang) => [TEXTS[lang].starts(first === me ? null : namesIn(lang).of(first))]);
        // The hand is drawn once its zone is measured, at the end of this same task.
        await null;
        refocus();
        await tellDeal(st, root.current!);
      } else if (game.log.length) {
        const i = game.log.map((e) => e.seat !== me).lastIndexOf(true);
        if (i >= 0 && !round && !saidBefore) setSays({ kind: 'coup', i, seat: game.log[i].seat });
      }
      // The hand must be there to receive the keyboard's focus.
      await null;
      if (!live) return;
      if (game.s.toMove === me) {
        myTurn();
        if (touches) {
          const p = prepare(game.s);
          let a: Answer = { turn: EMPTY };
          for (const k of touches) a = k[0] === 'H' ? touchHand(p, a.turn, Number(k.slice(2))) : touchItem(p, a.turn, k);
          take(a, p.s);
        }
      } else await theirTurns(answers);
    };
    void begin();
    const talk = answering.current;
    return () => {
      live = false;
      clearTimeout(talk.timer);
      clearTimeout(quiet.current);
      st.leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage.current) stage.current.speed = pace;
  }, [pace]);
  // The same game played further in another tab: this one goes home, where the game waits.
  useEffect(() => onOtherTab(modeOf(game.saved), (g) => playedElsewhere(g, truth.current) && onHome()), [game, onHome]);

  // ---------------------------------------------------------------- composing

  /** The hint's move: its button comes first when the same cards allow several. */
  const [advised, setAdvised] = useState<Move | null>(null);
  const take = (a: Answer, state: State = s) => {
    asked.current = false;
    setAdvised(null);
    const { t: x, names: who } = now.current;
    setTurn(a.turn);
    // Refused at the partner's build: laying the card instead is another move, never offered under the same finger.
    const mute = a.refusal?.why === 'partnerNeeds' || a.refusal?.why === 'partnerBuild';
    const told = a.refusal && mute && a.refusal.way?.type === 'discard' ? { ...a.refusal, way: null } : a.refusal;
    setReply(told ? { lines: x.refuse(state, told, who), no: true, mute } : a.yes ? { lines: x.yes(state, a.yes, who), no: false } : null);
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
  /** The pile just stolen from: the second half of a double tap must not take the card that comes out beneath. */
  const robbed = useRef({ seat: -1, at: 0 });
  const onItem = (key: string) => {
    if (!position) {
      stage.current?.hurry();
      return;
    }
    const pile = key[0] === 'P' ? s.piles.findIndex((x) => x.includes(Number(key.slice(2)))) : -1;
    if (pile >= 0 && pile === robbed.current.seat && performance.now() - robbed.current.at < 300 / speed) return;
    const a = touchItem(position, turn, key);
    if (pile >= 0 && !a.refusal && a.turn.touched.length > turn.touched.length) robbed.current = { seat: pile, at: performance.now() };
    take(a);
    if (a.refusal) shake(key);
    // "Locked" is a word of the game: a touch on it says what it means.
    const locked = key[0] === 'B' && a.turn.card === null && s.builds.some((b) => b.value === Number(key.slice(2)) && b.sets > 1);
    if (locked && a.refusal?.why === 'noHand' && a.refusal.count === 1) setReply({ lines: t.refuse(s, a.refusal, names).map((x) => `${t.lockedWhy} ${x}`), no: true });
    else if (locked && !a.refusal && a.turn.touched.length === 1) setReply({ lines: [`${t.lockedWhy} ${t.whichCard([])[1]}`], no: false });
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
  const faces = position && view && !reply?.mute ? buttonFaces(position, turn, view, t, refused, names) : [];
  if (advised) {
    const holds = (f: (typeof faces)[number]) => (f.button.kind === 'play' ? f.button.move === advised : f.button.moves.includes(advised));
    faces.sort((a, b) => Number(holds(b)) - Number(holds(a)));
    // One answer in yellow: the hint's.
    if (faces.some(holds)) for (const f of faces) f.strong = holds(f);
  }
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
    const building = !!newBuild && f.button.move.type === 'build';
    if (building || (tabSeen.current && !settings.tabTip)) setSettings({ ...settings, buildTip: settings.buildTip || building, tabTip: settings.tabTip || tabSeen.current });
    const after = playOn(before, f.button.move);
    // The keyboard's focus goes to the neighbour of the card that leaves.
    const cards = [...hand.current!.querySelectorAll<HTMLElement>('[data-hand]')];
    const at = cards.findIndex((c) => c.dataset.hand === String(f.button.kind === 'play' ? f.button.move.card : ''));
    (cards[at + 1] ?? cards[at - 1])?.focus({ preventScroll: true });
    keep(after);
    thinkAhead(after);
    // The sentence of the move stays while it is told.
    const said = composing(position!, turn, view!, t, names, { help: false });
    flushSync(() => {
      setSay(() => (view!.options.length === 1 ? said : t.mine(before.s, (f.button as { move: Move }).move, names)));
      setReply(null);
      setPhase('moving');
      setFrozen(view);
      setTurn(EMPTY);
      setAside(null);
      clearTimeout(quiet.current);
      if (round) setSays((x) => (x?.kind === 'reply' || x?.kind === 'understood' ? x : null));
    });
    await tell(before, after);
    if (after.s.done) onEnd(after);
    // The last card of the first deal, then the first one of the second: the turn stays here.
    else if (after.s.toMove === me) myTurn();
    else if (pass) {
      // Time to see one's own move land, then the phone changes hands.
      await stage.current!.wait(700);
      pass(after, saying.current);
    } else await theirTurns();
  };
  // Until the first build is played, a note on the table says what building is and the risk, where the build will
  // lie: once the cards are chosen, or when a card alone has nothing else to go with.
  const ready = help && !settings.buildTip && view && turn.card !== null && (turn.touched.length > 0 || !view.possible.size) && !s.builds.some((b) => b.owner === me || b.owner === partner);
  const newBuild = ready ? view.options.find((m) => m.type === 'build') : undefined;

  const hint = async () => {
    if (!mine || !position) return;
    const { move } = await askBot(s, 'regular', botSeed(truth.current));
    if (now.current.phase !== 'mine' || truth.current.s !== s) return;
    take({ turn: turnOf(position, move) });
    setAdvised(position.moves.find((m) => exactMoveKey(m) === exactMoveKey(move)) ?? null);
    // Two people on one phone: whether another 9 is out would tell what the other one holds.
    const why = whyOf(position, move);
    setReply({ lines: now.current.t.advice(s, move, now.current.names, pass ? { ...why, risk: null } : why), no: false });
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
  /** Tab leaves a group from the element that has the focus, and comes back to it. */
  const onFocus = (e: React.FocusEvent) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-rove]');
    if (!at || !['table', 'main', 'dire'].includes(at.dataset.rove!)) return;
    for (const x of root.current!.querySelectorAll<HTMLElement>(`[data-rove="${at.dataset.rove}"]`)) x.tabIndex = x === at ? 0 : -1;
  };
  // Shortcuts of a real keyboard, on a computer only: they are listed in the Rules.
  const shortcut = useRef<(e: KeyboardEvent) => void>(() => {});
  shortcut.current = (e) => {
    if (!wide || panel || e.ctrlKey || e.metaKey || e.altKey || root.current!.querySelector('.phrases')) return;
    const rank = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
    if (rank !== undefined) {
      // The key's place, not its letter: 1 to 9 work without Shift on a French keyboard.
      const same = s.hands[me].filter((c) => RANK[c] === (Number(rank) || 10)).sort((a, b) => a - b);
      if (!same.length) return;
      const card = same[(same.indexOf(turn.card ?? -1) + 1) % same.length];
      if (card !== turn.card) onHand(card);
      root.current!.querySelector<HTMLElement>(`[data-hand="${card}"]`)?.focus({ preventScroll: true });
      return;
    }
    const key = e.key.toUpperCase();
    if (key === t.keys.confirm) {
      if (faces.length === 1) void confirm(faces[0]);
      // Several moves: the choice stays the person's.
      else root.current!.querySelector<HTMLElement>('.actions .btn')?.focus({ preventScroll: true });
    } else if (key === t.keys.hint && help) void hint();
    else if (key === t.keys.rules) setPanel('rules');
    else if (key === t.keys.menu) setPanel('menu');
  };
  useEffect(() => {
    const press = (e: KeyboardEvent) => !e.repeat && shortcut.current(e);
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  // One Tab stop for the table, one for the hand; the piles and the buttons have their own.
  useLayoutEffect(() => {
    for (const group of ['table', 'main', 'dire']) {
      const all = [...root.current!.querySelectorAll<HTMLElement>(`[data-rove="${group}"]`)];
      const on = all.find((x) => x === document.activeElement) ??
        // The table opens on the first card that can be added. The piles are apart: each has its own Tab stop.
        (group === 'table' ? all.find((x) => x.classList.contains('cible')) : all.find((x) => x.tabIndex === 0)) ??
        all[0];
      for (const x of all) x.tabIndex = x === on ? 0 : -1;
    }
  });

  // ---------------------------------------------------------------- drawing

  const drawn = view ?? frozen;
  const stateOf = (k: string): ItemState => (drawn?.done.has(k) ? 'done' : help && view?.possible.has(k) ? 'possible' : '');
  const composed = !!position && (turn.card !== null || turn.touched.length > 0);
  const coming = slow !== null && load?.state === 'loading';
  const lines = coming ? [t.arriving(names.of(slow), load.pct)] : reply && mine ? reply.lines : composed ? composing(position!, turn, view!, t, names, { help }) : say(settings.lang);
  const last = screen.g.log[screen.g.log.length - 1];
  // Everything taken from the person's side since their last turn, one mark for each.
  const since = mine ? roundOf(screen.g.log, me, s.deal) : [];
  const losses: Loss[] = since.flatMap((e) => (round ? [...lossesOf(e, me), ...givenOf(e, me)] : lossesOf(e, me)));
  // Every loss is written with whoever took it: on the table where the build of that side would
  // lie, or next to the pile when another build already stands there.
  const lossesSaid = (l: Loss): string[] => t.lost(l, names.of(l.by), l.from !== me);
  const marksOf = (seat: number): ReactNode[] => {
    if (!s.builds.some((b) => b.owner === seat)) return [];
    const all = losses.filter((l) => l.from === seat).flatMap(lossesSaid);
    const { builds, cards } = lostBy(losses, seat);
    const said = all.length > 1 || players === 2 ? all.length && t.lostShort(builds.map((l) => l.build!), cards) : all[0];
    return said ? [<Rich key="pertes" text={said} t={t} />] : [];
  };
  // Read aloud: with one opponent, the sentence. With several, nothing while they play, then the whole round at once.
  const resting = mine && !reply && !composed;
  /** With several others, the moves of the round, one line each: written as they come, and there until the first touch. */
  const recap: Told[] =
    !round || frozen || screen.g.s.done || !(phase === 'moving' || resting) || coming ? []
      : [...roundOf(screen.g.log, me, s.deal), ...(falling ? [falling] : [])].map((e) => ({ key: String(screen.g.log.indexOf(e)), guest: guests[e.seat]!, name: names.of(e.seat), lines: [...(begun(screen.g) ? [] : [`${names.of(e.seat)} ${t.did(e.before, e.move, names)[0]}`]), ...t.did(e.before, e.move, names)], bad: harm(e, me) > 0 }));
  if (recap.length && slow !== null) recap.push({ key: 'pense', guest: guests[slow]!, name: '', lines: t.thinking(names.of(slow)), bad: false });
  // What there is to say besides stands on the table, at the place of the person's next build; else over the moves.
  const tip = resting && recap.length && aside ? aside(settings.lang) : null;
  const tipOnTable = !!tip && !s.builds.some((b) => b.owner === me) && !losses.some((l) => l.from === me);
  const listed = recap.length > 0 && (!tip || tipOnTable);
  // What the yellow tabs mean, once: over the first cards of the first game, until the person plays.
  const tabNote = resting && help && !settings.tabTip && !tip && !losses.length && !s.builds.some((b) => b.owner === me || b.owner === partner) && [...(tabs?.values() ?? [])].some((x) => x.take) ? t.tabTip : null;
  if (tabNote) tabSeen.current = true;
  const note = newBuild && !losses.some((l) => l.from === me) ? t.buildNote(s, newBuild, !pass && whyOf(position!, newBuild).risk?.kind !== 'card') : tipOnTable ? tip!.at(-1)! : tabNote;
  const roundSaid = () => t.round([...(aside ? [aside(settings.lang)[0]] : []), ...since.map((e) => `${names.of(e.seat)} ${t.did(e.before, e.move, names)[0]}`)]);
  const heard = coming ? t.arriving(names.of(slow), null) : !round || (mine && !resting) || frozen ? [lines[0], ...(newBuild && note ? [note] : [])].join(' ') : resting ? roundSaid() : phase === 'moving' && aside ? aside(settings.lang)[0] : '';

  /** A pile on screen: without the cards the move being told already took, nor those of the turn being composed. */
  const pileOf = (seat: number): PileView => {
    const pile = s.piles[seat].filter((c) => !peeled.includes(c));
    const stolen: number[] = [];
    if (drawn && seat !== me) for (let i = pile.length - 1; i >= 0 && drawn.done.has(`P:${pile[i]}`); i--) stolen.push(pile[i]);
    return { top: pile[pile.length - 1 - stolen.length], stolen };
  };
  const myTop = pileOf(me).top;

  const lay = view && turn.card !== null && !view.done.size && view.options.length ? turn.card : null;
  const moodOf = (seat: number): Mood => {
    if (says?.kind === 'reply' && says.seat === seat) return MOODS[says.q];
    if (!last) return '';
    if (last.seat === seat) return harm(last, me) > 0 || cardsOf(last.before, last.move).length >= 4 ? 'content' : '';
    const cry = talk[talk.length - 1]?.cry;
    if (cry?.kind === 'haibo' && cry.seat === seat) return 'oh';
    return lossesOf(last, seat).some((l) => l.from === seat) ? 'aie' : '';
  };

  let bubble = '';
  const speaker = says ? levels[says.seat] : '';
  if (says?.kind === 'dit') bubble = t.quick[says.q];
  // Two people: each move is announced by whoever played it, with their own face. The rest they say themselves.
  else if (!speaker && !(pass && says?.kind === 'coup')) bubble = '';
  else if (says?.kind === 'start') bubble = linesOf(speaker, settings.lang, 'start')[game.saved.seed % 3];
  else if (says?.kind === 'understood') bubble = t.understood;
  else if (says?.kind === 'reply') bubble = repliesOf(speaker, settings.lang, says.q, says.seat === partner)[says.pick];
  else if (says) {
    const e = screen.g.log[says.i];
    const v = talk[says.i];
    if (e) bubble = says.kind === 'line' && v?.line ? linesOf(speaker, settings.lang, v.line.kind)[v.line.pick] : says.kind === 'cry' ? t.cries.ebanah : says.kind === 'announce' && v?.announce ? t.announce(v.announce) : t.bubble(e.before, e.move, names);
  }
  const ours = sideOf(s, me);
  const wide = sizes.wide;

  const talkNow = (q: Quick) => {
    const a = answering.current;
    clearTimeout(a.timer);
    if (settings.sound && (q === 'haibo' || q === 'ebanah')) shout(q, settings.lang);
    setWords({ quick: q });
    if (pass) {
      saying.current = q;
      a.timer = setTimeout(() => setWords(null), 1400 / speed);
      return;
    }
    // One answer: whoever played last, else the player on the right.
    const lastSeat = truth.current.log.at(-1)?.seat;
    const seat = lastSeat === undefined || lastSeat === me ? next : lastSeat;
    const kind: ReplyKind = q === 'hurry' && now.current.phase === 'mine' ? 'hurryYou' : q;
    const pick = (told.current.get(kind) ?? 0) % 2;
    told.current.set(kind, pick + 1);
    // On its own clock: neither speeding the table up nor the opponent's move cuts a sentence short.
    a.timer = setTimeout(() => {
      setWords(null);
      setSays({ kind: 'reply', q: kind, pick, seat });
      a.until = performance.now() + 1500 / speed;
      if (round) quiet.current = setTimeout(() => setSays((x) => (x?.kind === 'reply' ? null : x)), 3500 / speed);
    }, 1400 / speed);
  };

  /** Four players: said aloud to the partner, who follows it; the opponents hear it too. Said again, it is taken back. */
  const tellPartner = (o: Order) => {
    if (partner === null || truth.current.s.done) return;
    const a = answering.current;
    clearTimeout(a.timer);
    clearTimeout(quiet.current);
    const next = truth.current.saved.order === o ? null : o;
    truth.current = { ...truth.current, saved: { ...truth.current.saved, order: next } };
    // Whoever is thinking starts again with what was just said.
    ahead.current = null;
    if (!truth.current.test) saveGame(truth.current.saved);
    setWords({ order: next });
    a.timer = setTimeout(() => {
      setWords(null);
      setOrder(truth.current.saved.order ?? null);
      setSays({ kind: 'understood', seat: partner });
      a.until = performance.now() + 1500 / speed;
      quiet.current = setTimeout(() => setSays((x) => (x?.kind === 'understood' ? null : x)), 2600 / speed);
    }, 1400 / speed);
  };

  // Three players: neither cards nor spades score, only the points are counted. Four: the whole side's.
  const counts: ReactNode[] = players === 2 ? [t.cards(ours.cards), t.spades(ours.spades)]
    : players === 3 ? [t.points(ours.points), game.saved.preset === 'pagat' ? t.spades(ours.spades) : t.ofSeven]
    : [<b key="nous">{t.us}</b>, <Tally key="cartes" n={ours.cards} of="cards" t={t} />, <Tally key="piques" n={ours.spades} of="spades" t={t} />];
  const stolenMarks = marksOf(me);
  /** Somebody just played: the big sentence is about their move, the button says what to do. */
  const inviting = resting && (listed || (!!last && last.seat !== me));

  let sheet: ReactNode = null;
  if (panel === 'menu')
    sheet = (
      <Menu t={t} settings={settings} setSettings={setSettings} onOpen={setPanel} onQuit={onHome} counter={!pass} preset={game.saved.preset} kept={!game.test} />
    );
  else if (panel === 'journal') sheet = <Journal g={screen.g} me={me} t={t} names={names} />;
  else if (panel === 'rules') sheet = <Rules t={t} help={help} preset={game.saved.preset} players={players} />;
  else if (panel === 'counter') sheet = <Counter s={s} me={me} t={t} names={names} />;
  const titles = { menu: t.menu, journal: t.journal, rules: t.rules, counter: t.counter };

  return (
    <div className={`partie${wide ? ' large' : ''}`} ref={root} onKeyDown={onKey} onFocus={onFocus}>
      <main className="jeu" inert={!!panel}>
        <Haut
          s={s} table={seats} t={t} wide={wide} help={help} mine={mine}
          bubble={bubble && says ? { seat: says.seat, text: bubble } : null} acting={acting} order={order}
          mood={moodOf} pile={pileOf} stateOf={stateOf} gain={gain} showing={shownCard?.seat ?? null}
          marks={partner === null ? [] : marksOf(partner)}
          onItem={onItem} onHome={onHome} onJournal={() => setPanel('journal')} onMenu={() => setPanel('menu')} onHint={hint}
        />

        {/* Before the table in the document: what just happened is read before the cards. */}
        {listed ? <Recit told={recap} places={players - 1} t={t} width={sizes.w} /> : <Phrase lines={tip ?? lines} t={t} refused={refused} width={sizes.w} />}

        <section className="table" ref={table} aria-label={round ? t.tableRound : t.table} onClick={() => phase === 'moving' && stage.current?.hurry()}>
          {sizes.table.w > 0 && (
            <Table x={screen.x} look={settings.table} seats={seats} size={sizes.table} t={t} stateOf={stateOf} onItem={onItem} onOpen={(build) => setPanel({ build })} ghost={lay !== null ? { card: lay, slot: nextSlot(screen.x) } : null} note={note} losses={losses} saidLoss={lossesSaid} />
          )}
          {shownCard !== null && (
            <span className="montre" style={{ left: shownCard.at.x, top: shownCard.at.y, '--cw': `${shownCard.at.w}px`, '--ch': `${shownCard.at.h}px` } as React.CSSProperties}>
              <Card c={shownCard.card} t={t} ref={spot} />
            </span>
          )}
          {bigCry && <strong className="cri" aria-hidden="true">{t.cries.haibo}</strong>}
        </section>

        {sizes.table.w > 0 && <Dire corner={tablePlan(sizes.table, screen.x).corner} onSay={talkNow} t={t} order={partner === null || s.done ? null : { now: order, fits: (o) => orderFits(o, truth.current.s, me), say: tellPartner }} />}

        <section className="main" ref={hand} aria-label={t.yourHand(s.hands[me].length)}>
          {sizes.hand.w > 0 && (
            <Hand places={places(screen.g, s, row)} size={sizes.hand} wide={wide} t={t} chosen={turn.card} possible={help && turn.card === null && turn.touched.length && view ? view.hand : null} tabs={turn.card === null && !turn.touched.length ? tabs : null} onCard={onHand} />
          )}
        </section>

        <section className={`moi${round ? ` a${players}` : ''}`}>
          {words && <p className="bulle mienne">{'quick' in words ? t.quick[words.quick] : words.order ? t.order[words.order] : t.orderOff}</p>}
          <div className="tas" data-tas={me}>
            {myTop !== undefined ? (
              <span className={cardClasses(myTop, 'dessus')} data-pris={`P:${myTop}`} role="img" aria-label={t.says(t.yourPile, cardLabel(myTop, t, s.lastCapturer === me ? t.lastTaker : undefined))}>
                <CardFace c={myTop} body={false} />
                {s.lastCapturer === me && <span className="derniere" data-ajuste>{t.lastTakerShort}</span>}
              </span>
            ) : (
              <span className="vide" role="img" aria-label={t.says(t.yourPile, t.emptyPile)} />
            )}
            {gain?.seat === me && <Gain key={gain.id} n={gain.n} t={t} />}
          </div>
          <ul className="comptes">
            {round && stolenMarks.length ? (
              <li className="perte plein" data-ajuste>{stolenMarks[0]}</li>
            ) : (
              counts.map((x, i) => {
                // With one opponent, what was stolen stands in for the count of cards, never of spades, until the person plays.
                const mark = i === 0 && stolenMarks[0];
                return <li className={mark ? 'perte' : undefined} data-ajuste key={i}>{mark || x}</li>;
              })
            )}
          </ul>
          <Points cards={ours.scoring} t={t} />
          <div className={`actions n${Math.max(1, faces.length)}`}>
            {faces.length ? (
              faces.map((f) => (
                <button type="button" key={f.button.key} className={`btn${f.strong ? '' : ' second'}`} data-rove="valider" data-ajuste onClick={() => void confirm(f)}>
                  <span><Rich text={f.label} t={t} /></span>
                </button>
              ))
            ) : (
              <button type="button" className={`btn repos${inviting ? ' toi' : ''}`} data-rove="valider" data-ajuste aria-disabled="true">
                {inviting ? (position!.moves.every((m) => m.type === 'discard') ? t.yourLay : t.yourMove) : t.confirm}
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
            <BuildSheet b={panel.build} name={panel.build.owner === me ? null : names.of(panel.build.owner)} t={t} onClose={() => setPanel(null)} />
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
        {aloud(heard, t)}
      </div>
      {/* Answers to what the person says, apart: the round is not read again when they go. */}
      <div className="hors" role="status">
        {says && (says.kind === 'reply' || says.kind === 'understood') && bubble && t.says(names.of(says.seat), bubble)}
      </div>
    </div>
  );
}

/** The opponent's face while it answers. */
const MOODS: Record<ReplyKind, Mood> = { hello: 'content', wellPlayed: 'content', haibo: 'oh', eish: 'aie', ebanah: 'aie', hurry: '', hurryYou: '' };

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
