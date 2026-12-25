// The game on screen. Two states live here: the engine's (`truth`, always ahead) and the one shown (`shown`),
// which catches up one move at a time through jeu/scene.ts.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Level, Order } from '@kassino/bots';
import { RANK, exactMoveKey, takeoverFrom, type Build, type Move, type State } from '@kassino/engine';
import { askBot, type BotMove } from '../../../web/src/game/ai.ts';
import { orderFits } from '../../../web/src/game/useGame.ts';
import { agrandi, useFit } from '../jeu/ajuster.ts';
import { placeOf, seatAt, tableOf, type Place, type Table as Seats } from '../jeu/convives.ts';
import { attachDrag } from '../jeu/glisser.ts';
import { PACES, addResult, loadRecord, modeOf, onOtherTab, recordKey, saveGame, type Settings } from '../jeu/memoire.ts';
import { begun, botSeed, givenOf, harm, justAfter, lossesOf, nextSlot, places, playOn, playedElsewhere, resultOf, rewind, roundOf, saidTo, showNext, sideOf, sinceMine, type Entry, type Game, type Loss, type Shown } from '../jeu/partie.ts';
import { linesOf, repliesOf, type Mood, type ReplyKind } from '../jeu/personnages.ts';
import { buttonFaces, composing, inPlaces, inShort } from '../jeu/phrase.ts';
import { cadre, forme, geometrie, placesPour, type Cadre, type Geometrie } from '../jeu/plan.ts';
import { scripted } from '../jeu/positions.ts';
import { arrived, useLoad } from '../jeu/reseau.ts';
import { useLayer } from '../jeu/retour.ts';
import { READ, SLIDE, Stage, pauseOf, restOf, tellAfter, tellDeal, tellMove, tellSweep, type Etat } from '../jeu/scene.ts';
import { clink, cry as shout } from '../jeu/son.ts';
import { EMPTY, cardsOf, pointsIn, prepare, read, tabsOf, takeableOf, turnOf, touchHand, touchItem, whyOf, type Answer, type Turn, type View } from '../jeu/tour.ts';
import { useStyle } from '../styles/charger.ts';
import type { Cle, Style } from '../styles/contrat.ts';
import { voices, type Voice } from '../jeu/voix.ts';
import { TEXTS, aloud, type Names, type Quick } from '../textes.ts';
import { Rich, nomDe } from './dessins.tsx';
import { Dire } from './Dire.tsx';
import { Fond } from './Fond.tsx';
import { Haut, scoresOf, type Points } from './Haut.tsx';
import { Hand } from './Main.tsx';
import { BuildSheet, Counter, Journal, Menu, PlayerSheet, Rules, Sheet } from './Panneaux.tsx';
import { Phrase } from './Phrase.tsx';
import { Bulle, Pieces, Sieges, campDe, cleDe, type Ecart, type PileView, type Trace } from './Sieges.tsx';
import { Table, cardsIn, rangees, type ItemState } from './Table.tsx';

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
type Panel = 'menu' | 'journal' | 'rules' | 'counter' | { build: Build } | { seat: number } | null;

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
  const pace = PACES[settings.pace];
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
  /** The person touched something this turn: the tabs answer at once from then on. */
  const [touchedYet, setTouchedYet] = useState(false);
  /** The answer to the last touch: a refusal, or a yes to a card that was already in the move. */
  const [reply, setReply] = useState<{ lines: string[]; no: boolean; /** The refusal leaves nothing to confirm. */ mute?: boolean } | null>(null);
  /** The sentence outside of composing: what is being told, or whose turn it is. */
  const [say, setLine] = useState<Line>(() => () => ['']);
  const setSay = useCallback((line: Line) => setLine(() => line), []);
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
  /** What a character says goes on its own clock: long enough to be read, whoever plays meanwhile. */
  const speak = (x: Says, ms: number) => {
    clearTimeout(quiet.current);
    setSays(x);
    quiet.current = setTimeout(() => setSays((now) => (now === x ? null : now)), ms / speed);
  };
  /** The very first game of this device: the sentence says what to do at every turn. */
  const novice = useRef(!pass && !game.test && !Object.keys(loadRecord()).length);
  const answering = useRef<{ timer?: ReturnType<typeof setTimeout>; until: number }>({ until: 0 });
  /** The hand as it was when the person's last move began: its hole closes during the others' turn. */
  const [row, setRow] = useState<number[]>([]);
  /** Cards already off the piles in the move being told. */
  const [peeled, setPeeled] = useState<number[]>([]);
  const [bigCry, setBigCry] = useState<'haibo' | null>(null);
  /** What the last move changed: on the cases, and on the tokens of the scores. */
  const [gains, setGains] = useState<{ ecarts: Ecart[]; points: Points[]; own?: boolean }>({ ecarts: [], points: [] });
  const [panel, setPanel] = useState<Panel>(null);
  const openBuild = useCallback((build: Build) => setPanel({ build }), []);
  const openSeat = useCallback((seat: number) => setPanel({ seat }), []);
  useLayer(onHome, false);

  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const style = useStyle();
  const frame = useCadre(root);
  const wide = frame.grand;
  const g = useMemo(() => geometrie(frame.W, frame.H, players, frame.grand, frame.z), [frame, players]);
  const now = useRef({ t, screen, g, style, turn, phase, settings, names, speed });
  now.current = { t, screen, g, style, turn, phase, settings, names, speed };

  const { s } = screen.x;
  const mine = phase === 'mine' && screen.g.s === truth.current.s && s.toMove === me && !s.done;
  const position = useMemo(() => (mine ? prepare(s) : null), [mine, s]);
  const view = useMemo(() => (position ? read(position, turn) : null), [position, turn]);
  const tabs = useMemo(() => (position && help ? tabsOf(position) : null), [position, help]);
  const talk = useMemo<Voice[]>(() => voices(screen.g.log, me, levels), [screen.g.log, me, levels]);

  // ---------------------------------------------------------------- the story, move by move

  /** The township slap on the old table: the glass jumps and rings. */
  const jump = () => {
    const glass = root.current!.querySelector<SVGGElement>('[data-objet="verre"]');
    if (!glass) return;
    if (!stage.current!.still) glass.animate([{ translate: '0 0' }, { translate: '0 -3px', rotate: '-2deg', offset: 0.3 }, { translate: '0 0', offset: 0.6 }, { translate: '0 -1px', offset: 0.8 }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' });
    clink();
  };

  /** Tells one move already played by the engine, then shows the table after it. */
  const tell = useCallback(async (before: Game, after: Game) => {
    const st = stage.current!;
    const entry = after.log[after.log.length - 1];
    const { move } = entry;
    const isMine = entry.seat === me;
    let told = performance.now();
    const i = after.log.length - 1;
    const changes = changesOf(entry, `${i}`, seats);
    const mid = justAfter(entry.before, move);
    const midShown = showNext(before.shown, mid);
    const voice = voices(after.log, me, levels).at(-1)!;
    // Where things lie: the table before the move, and as it stands once it is played.
    const { g: plan, style: look } = now.current;
    const mover = place(entry.seat);
    const wasAt = (card: number) => entry.before.piles.findIndex((p) => p.includes(card));
    // A move may grow the partner's build: it lies at the partner's place.
    const build = mid.builds.find((b) => (move.type === 'build' || move.type === 'takeover' ? b.value === move.value : b.owner === entry.seat));
    const settling = build && cardsIn(plan, midShown, build, look, place(build.owner));
    const rows = rangees(plan, midShown);
    const slot = rows.loose(Math.min(nextSlot(before.shown, [...move.take, ...move.pre]), rows.n - 1))!;
    await tellMove(st, {
      root: root.current!,
      g: plan,
      move,
      place: mover,
      top: mid.piles[entry.seat].at(-1),
      mine: isMine,
      round,
      fist: fistOf(plan, mover, look, cleDe(seats, entry.seat)),
      name: nomDe,
      from: (card) => ({ place: place(wasAt(card)), cle: cleDe(seats, wasAt(card)) }),
      peel: (c) => flushSync(() => setPeeled((old) => [...old, c])),
      onTheft: () => setGains({ ecarts: changes.ecarts.filter((x) => x.text[0] === '−'), points: changes.points.filter((x) => x.n < 0) }),
      room: () => {
        if (rows.n !== rangees(plan, before.shown).n) st.glide(root.current!, '.libre, .bloc.mienne', () => flushSync(() => setScreen({ g: before, x: { ...before.shown, most: midShown.most } })), SLIDE);
      },
      slot: () => slot,
      inBuild: (card) => settling?.(card) ?? slot,
      open: (value) => {
        const b = entry.before.builds.find((x) => x.value === value);
        const at = b && cardsIn(plan, before.shown, b, look, place(b.owner), isMine ? move.preSteals.length + move.steals.length : 0);
        return b ? b.cards.map((card) => ({ card, at: at!(card) })) : [];
      },
      onPlay: () => {
        told = performance.now();
        if (!isMine) setSay((lang) => TEXTS[lang].theirs(entry.before, move, namesIn(lang)));
      },
      onStrike: () => {
        if (voice.slap) jump();
      },
      hard: !!voice.slap,
    });
    const settled = !after.s.done && after.s.deal === mid.deal;
    // Loose cards that change place slide there, now that the move is told.
    st.glide(root.current!, '.libre', () => flushSync(() => {
      setScreen({ g: after, x: settled ? after.shown : midShown });
      setPeeled([]);
      setFrozen(null);
      // A cry or a name of a build; else a word on the move, unless it took something from the person: what it took stays written beside whoever took it.
      const cry: Says = voice.cry?.kind === 'ebanah' ? { kind: 'cry', i, seat: voice.cry.seat } : null;
      const word: Says = cry ?? (!isMine && voice.announce ? { kind: 'announce', i, seat: entry.seat } : voice.line && !(round && harm(entry, me) > 0) ? { kind: 'line', i, seat: voice.line.seat } : null);
      // An answer to the person is left the time to be read: the big sentence tells the move anyway.
      if (word && (cry || isMine || performance.now() >= answering.current.until)) speak(word, round ? 1200 : 2000);
      setGains({ ...changes, own: isMine });
      if (voice.cry?.kind === 'haibo') setBigCry('haibo');
    }), SLIDE);
    tellAfter(st, root.current!, move, entry.seat, build?.owner);
    st.clear();
    if (voice.cry) shout(voice.cry.kind, now.current.settings.lang);
    if (voice.cry?.kind === 'haibo') void st.wait(900).then(() => setBigCry(null));

    if (after.s.done) {
      const left = mid.loose.length;
      if (left && mid.lastCapturer >= 0) {
        const who = mid.lastCapturer;
        const sweep: Line = (lang) => TEXTS[lang].sweep(who === me ? null : namesIn(lang).of(who), left);
        setSay(sweep);
        setAside(() => sweep);
        await tellSweep(st, root.current!, plan, place(who), mid.loose, nomDe);
        flushSync(() => {
          setScreen({ g: after, x: after.shown });
          setGains({ ecarts: [{ seat: who, text: `+${left}`, of: who, id: 'reste' }], points: pointsOf([{ seat: who, n: pointsIn(mid.loose) }], seats, 'reste'), own: true });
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
      await tellDeal(st, dealOf(true));
      await st.wait(200);
    } else if (round && after.s.toMove !== me) await st.wait(Math.max(voice.cry ? 900 : 0, restOf(isMine ? READ : (performance.now() - told) * st.rate())));
    else if (voice.cry) await st.wait(500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The others are served in the order of play. */
  const dealOf = (again: boolean) => {
    const { g: plan, style: look } = now.current;
    const others = Array.from({ length: players - 1 }, (_, k) => (me + 1 + k) % players);
    const lean: Record<Place, number> = { moi: 0, droite: 40, face: 8, gauche: -40 };
    return { root: root.current!, g: plan, again, fists: others.map((seat) => ({ at: fistOf(plan, place(seat), look, cleDe(seats, seat)), lean: lean[place(seat)] })) };
  };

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
    // At two on one phone, the hand is gone with the turn.
    if (pressed.current || !hand.current) return;
    stage.current!.glide(hand.current, '[data-hand]', () => flushSync(() => setRow(truth.current.s.hands[me])), SLIDE);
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
    const others = roundOf(g.log, me);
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
    setActing(me);
    setTouchedYet(false);
    setAside(() => note ?? tip ?? null);
    // With several others the note has its place on the board, or takes the sentence's when there is none.
    setSay(
      (!round && note) ||
        ((lang) => {
          const t = TEXTS[lang];
          return told ? t.yourTurnAfter(told.before, told.move, namesIn(lang), lossesOf(told, me), idle ? 'idle' : novice.current ? 'first' : undefined) : idle ? t.nothingToTake : t.yourTurn;
        }),
    );
    // A card chosen while waiting stays chosen if it can still be played.
    setTurn((old) => (old.card !== null && p.moves.some((m) => m.card === old.card) ? { ...EMPTY, card: old.card } : EMPTY));
    setPhase('mine');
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
      if (round) st.calm();
      setActing(seat);
      let waiting = true;
      const pause = st.wait(pauseOf(round));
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

  // Until the deal begins, just after the first picture, the hand would show its faces for an instant.
  useLayoutEffect(() => {
    if (fresh && !game.log.length) root.current!.setAttribute('data-avant-donne', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const st = new Stage(layer.current!, inside.current!, speed, pace);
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
        if (!pass) speak({ kind: 'start', seat: next }, 3500);
        const first = game.s.toMove;
        setSay((lang) => [TEXTS[lang].starts(first === me ? null : namesIn(lang).of(first))]);
        // The hand is drawn once its zone is measured, at the end of this same task.
        await null;
        refocus();
        const dealt = tellDeal(st, dealOf(false));
        // The deal hides the cards itself from here on.
        root.current!.removeAttribute('data-avant-donne');
        await dealt;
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
    if (stage.current) stage.current.pace = pace;
  }, [pace]);
  // The same game played further in another tab: this one goes home, where the game waits.
  useEffect(() => onOtherTab(modeOf(game.saved), (g) => playedElsewhere(g, truth.current) && onHome()), [game, onHome]);

  // ---------------------------------------------------------------- composing

  /** The hint's move: its button comes first when the same cards allow several. */
  const [advised, setAdvised] = useState<Move | null>(null);
  const take = (a: Answer, state: State = s) => {
    asked.current = false;
    setAdvised(null);
    setTouchedYet(true);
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
  const touch = useRef<(key: string) => void>(() => {});
  /** The same function all game long: what is drawn on the table is not drawn again for it. */
  const onItem = useCallback((key: string) => touch.current(key), []);
  touch.current = (key) => {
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
    if (faces.some(holds)) for (const f of faces) f.strong = f.ready = holds(f);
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

  // Pressed too early, a button whose words are still the same at the end of the 300 ms counts all the same. Not among
  // several answers: the finger was on its way to Confirm, and each of them plays.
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
    const several = faces.length > 1;
    // Among three, two share the place of Confirm: more time to see which is which.
    const left = (faces.length > 2 ? 500 : 300) / speed - (performance.now() - changedAt.current);
    if (left > 0) {
      clearTimeout(early.current);
      if (!asked.current && !several) early.current = setTimeout(() => latest.current(f.button.key, f.label), left + 1);
      return;
    }
    if (f.button.kind === 'ask') {
      asked.current = true;
      setTurn({ ...turn, path: [...turn.path, f.button.key] });
      return;
    }
    const pressed = root.current!.querySelector<HTMLElement>('.valider');
    if (pressed && !stage.current!.still) void stage.current!.run(pressed, [{ translate: '0 0' }, { translate: '0 3px', offset: 0.42 }, { translate: '0 0' }], 215, 'ease-out', 0, 'none', true);
    const before = truth.current;
    const building = !!newBuild && free && f.button.move.type === 'build';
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
    });
    // The button answers in this frame; the cards leave in the next one.
    await stage.current!.wait(1);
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
      if (mine && !panel && !document.querySelector('.feuille')) cancel();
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
    if (!at || !['table', 'main'].includes(at.dataset.rove!)) return;
    for (const x of root.current!.querySelectorAll<HTMLElement>(`[data-rove="${at.dataset.rove}"]`)) x.tabIndex = x === at ? 0 : -1;
  };
  // Shortcuts of a real keyboard, on a computer only: they are listed in the Rules.
  const shortcut = useRef<(e: KeyboardEvent) => void>(() => {});
  shortcut.current = (e) => {
    if (!wide || panel || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.feuille')) return;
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
    for (const group of ['table', 'main']) {
      const all = [...root.current!.querySelectorAll<HTMLElement>(`[data-rove="${group}"]`)];
      const on = all.find((x) => x === document.activeElement) ??
        // The table opens on the first card that can be added. The piles are apart: each has its own Tab stop.
        (group === 'table' ? all.find((x) => x.closest('.possible')) : all.find((x) => x.tabIndex === 0)) ??
        all[0];
      for (const x of all) x.tabIndex = x === on ? 0 : -1;
    }
  });

  // ---------------------------------------------------------------- drawing

  const drawn = view ?? frozen;
  const stateOf = (k: string): ItemState => (drawn?.done.has(k) ? 'done' : help && view?.possible.has(k) ? 'possible' : '');
  const composed = !!position && (turn.card !== null || turn.touched.length > 0);
  /** The tabs of the hand are out, until the first touch. */
  const tabsOut = composed ? null : tabs;
  const coming = slow !== null && load?.state === 'loading';
  // Before the first touch everything that can be taken has its tab; after it, what goes with the cards chosen lights up.
  const takeables = useMemo(() => (position && help ? takeableOf(position) : null), [position, help]);
  const takeable = (k: string) => !composed && !!takeables?.has(k);
  const waiting = phase === 'moving' && !frozen;
  const dimmed = (k: string) => help && turn.card !== null && !!view && !view.done.has(k) && !view.possible.has(k);
  const last = screen.g.log[screen.g.log.length - 1];
  const resting = mine && !reply && !composed;
  /** The moves of the others since the person's last one: written as they come, and there until the first touch. */
  const since = roundOf(screen.g.log, me);
  // Everything taken from the person's side since their last turn: marked in its place from the first touch until they confirm.
  const losses: Loss[] = mine ? since.flatMap((e) => [...lossesOf(e, me), ...givenOf(e, me)]) : [];
  const marked = resting ? [] : losses;
  // On the person's row: the print of their build, and the cards that one player stole from them. With a full board, two
  // thieves or not enough room, that move stays written beside whoever played it instead.
  const thefts = marked.filter((l) => l.from === me && l.cards.length);
  const crowded = g.pleine(placesPour(screen.x.most));
  const theft = thefts.length && !crowded && thefts.every((l) => l.by === thefts[0].by) ? { by: thefts[0].by, cards: thefts.flatMap((l) => l.cards) } : null;
  const [theftEnd, setTheftEnd] = useState<number | null>(null);
  // Nothing lost is ever silent: what has no mark on the board stays written beside whoever took it.
  const untold = marked.filter((l) => (l.from === me ? crowded || (l.cards.length && (!theft || theftEnd === null)) : l.cards.length || s.builds.some((b) => b.owner === l.from) || marked.filter((x) => x.from === l.from && x.build !== undefined).length > 1)).map((l) => l.by);
  const touching = mine && !resting;
  const written: Entry[] = frozen || screen.g.s.done ? [] : touching ? since.filter((e) => untold.includes(e.seat)) : phase === 'moving' || resting ? since : [];
  const traces: Trace[] = written.map((e) => ({ seat: e.seat, pieces: t.trace(e.before, e.move, names) }));

  // What there is to say besides stands on the board, at the place of the person's next build; else in the sentence.
  const tip = resting && round && aside ? aside(settings.lang) : null;
  const free = !s.builds.some((b) => b.owner === me) && !losses.some((l) => l.from === me && l.build !== undefined) && !theft;
  // What the yellow tabs mean, once: over the first cards of the first game, until the person plays.
  const tabNote = resting && help && !settings.tabTip && !tip && !losses.length && !s.builds.some((b) => b.owner === me || b.owner === partner) && [...(tabs?.values() ?? [])].some((x) => x.take) ? t.tabTip : null;
  if (tabNote) tabSeen.current = true;
  const note = newBuild && free ? t.buildNote(s, newBuild, !pass && whyOf(position!, newBuild).risk?.kind !== 'card') : tip && free ? tip.at(-1)! : tabNote;
  const lines = coming ? [t.arriving(names.of(slow), load.pct)] : reply && mine ? reply.lines : composed ? composing(position!, turn, view!, t, names, { help }) : tip && !free ? tip : say(settings.lang);
  // The buttons, the note on the board and the names of the tables in the menu: nothing else is measured while the cards fly.
  useFit(root, [faces.map((f) => f.label + f.strong).join('|'), note, g, style, t, panel, settings.table]);
  // Read aloud: with one opponent, the sentence. With several, nothing while they play, then the whole round at once.
  const roundSaid = () => t.round([...(aside ? [aside(settings.lang)[0]] : []), ...since.map((e) => `${names.of(e.seat)} ${t.did(e.before, e.move, names)[0]}`)]);
  const heard = coming ? t.arriving(names.of(slow), null) : !round || (mine && !resting) || frozen ? [resting ? say(settings.lang)[0] : lines[0], ...(newBuild && note ? [note] : [])].join(' ') : resting ? roundSaid() : phase === 'moving' && aside ? aside(settings.lang)[0] : '';

  /** A pile on screen: without the cards the move being told already took, nor those of the turn being composed. */
  const pileOf = (seat: number): PileView => {
    const pile = s.piles[seat].filter((c) => !peeled.includes(c));
    const stolen: number[] = [];
    if (drawn && seat !== me) for (let i = pile.length - 1; i >= 0 && drawn.done.has(`P:${pile[i]}`); i--) stolen.push(pile[i]);
    return { top: pile[pile.length - 1 - stolen.length], count: pile.length - stolen.length, stolen };
  };
  /** Points already on their way to whoever is stealing them do not count any more. */
  const pointsNow = (seat: number) => sideOf(s, seat).points - pointsIn(peeled.filter((c) => sideOf(s, seat).scoring.includes(c)));
  const stolen = s.piles.flatMap((_, seat) => (seat === me ? [] : pileOf(seat).stolen.map((card) => ({ card, seat }))));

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
  // Two people: what they say, they say themselves.
  else if (!speaker) bubble = '';
  else if (says?.kind === 'start') bubble = linesOf(speaker, settings.lang, 'start')[game.saved.seed % 3];
  else if (says?.kind === 'understood') bubble = t.understood;
  else if (says?.kind === 'reply') bubble = repliesOf(speaker, settings.lang, says.q, says.seat === partner)[says.pick];
  else if (says) {
    const v = talk[says.i];
    bubble = says.kind === 'line' && v?.line ? linesOf(speaker, settings.lang, v.line.kind)[v.line.pick] : says.kind === 'cry' ? t.cries.ebanah : says.kind === 'announce' && v?.announce ? t.announce(v.announce) : '';
  }

  // On the sides, and beside whoever wrote two moves, a bubble takes the place of the words: they come back after it.
  const twice = traces.length > 1 && traces.every((x) => x.seat === traces[0].seat);
  const shownTraces = bubble && says ? traces.filter((x) => x.seat !== says.seat) : traces;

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
      speak({ kind: 'reply', q: kind, pick, seat }, 3500);
      a.until = performance.now() + 1500 / speed;
    }, 1400 / speed);
  };

  /** Four players: said aloud to the partner, who follows it; the opponents hear it too. Said again, it is taken back. */
  const tellPartner = (o: Order) => {
    if (partner === null || truth.current.s.done) return;
    const a = answering.current;
    clearTimeout(a.timer);
    const next = truth.current.saved.order === o ? null : o;
    truth.current = { ...truth.current, saved: { ...truth.current.saved, order: next } };
    // Whoever is thinking starts again with what was just said.
    ahead.current = null;
    if (!truth.current.test) saveGame(truth.current.saved);
    setWords({ order: next });
    a.timer = setTimeout(() => {
      setWords(null);
      setOrder(truth.current.saved.order ?? null);
      speak({ kind: 'understood', seat: partner }, 2600);
      a.until = performance.now() + 1500 / speed;
    }, 1400 / speed);
  };

  const spots = (wide ? faces.map((_, i) => i) : inPlaces(faces.map((f) => f.drawn))).map((i) => g.reponses(faces.length)[i]);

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
      <div className="cadre" style={{ width: frame.W * frame.z, height: frame.H * frame.z }}>
        <div className={`jeu${wide ? ' grand' : ''}${players === 2 ? ' a-deux' : ''}${acting === me ? ' a-moi' : ''}${touchedYet ? '' : ' eveil'}${tabsOut ? ' languettes' : ''}`} style={{ width: frame.W, height: frame.H, '--rythme': 1 / pace, transform: frame.z === 1 ? undefined : `scale(${frame.z})` } as CSSProperties}>
          <Fond g={g} table={settings.table} turn={acting === null || s.done ? null : place(acting)} />
          <main inert={!!panel}>
            <Haut g={g} t={t} help={help} mine={mine} hinted={!!advised} lean={g.lumieres[acting === null || s.done ? 'centre' : place(acting)].a} scores={scoresOf(seats, pointsNow, t)} points={gains.points} own={!!gains.own} onMenu={() => setPanel('menu')} onHint={hint} />

            {/* Before the table in the document: what just happened is read before the cards. */}
            <Phrase g={g} lines={lines} t={t} refused={refused} />
            <Sieges g={g} seats={seats} t={t} help={help} acting={s.done ? null : acting} mood={moodOf} pile={pileOf} inHand={(seat) => s.hands[seat].length} lastCapturer={s.lastCapturer} stateOf={stateOf} traces={shownTraces} ecarts={gains.ecarts} own={!!gains.own} stay={touching} busy={faces.length > 1} onItem={onItem} onOpen={openSeat} />

            <section className="table" style={{ left: g.zone.x, top: g.zone.y, width: g.zone.w, height: g.zone.h }} aria-label={round ? t.tableRound : t.table} onClick={() => phase === 'moving' && stage.current?.hurry()}>
              <div className="repere" style={{ left: -g.zone.x, top: -g.zone.y }}>
                <Table x={screen.x} g={g} seats={seats} t={t} stateOf={stateOf} takeable={takeable} dim={dimmed} onItem={onItem} onOpen={openBuild} ghost={lay !== null ? { card: lay, slot: nextSlot(screen.x) } : null} stolen={stolen} losses={marked.filter((l) => l.build !== undefined)} theft={theft} theftEnd={theftEnd} onTheft={setTheftEnd} note={note} />
              </div>
            </section>
            {bigCry && <strong className="cri" style={{ left: 0, width: g.W, top: g.zone.y, height: g.zone.h }} aria-hidden="true">{t.cries.haibo}</strong>}

            <Dire g={g} onSay={talkNow} t={t} order={partner === null || s.done ? null : { to: seats.guests[partner]!, now: order, fits: (o) => orderFits(o, truth.current.s, me), say: tellPartner }} />

            <section className={`main${waiting && acting !== me ? ' repos' : ''}`} ref={hand} style={{ left: 0, top: g.mainY, width: g.W, height: g.H - g.mainY }} aria-label={t.yourHand(s.hands[me].length)}>
              <div className="repere" style={{ left: 0, top: -g.mainY }}>
                <Hand g={g} places={places(screen.g, s, row)} t={t} chosen={turn.card} possible={help && turn.card === null && turn.touched.length && view ? view.hand : null} tabs={tabsOut} resting={waiting && acting !== me && turn.card === null} onCard={onHand} />
              </div>
            </section>

            <div className={`actions n${Math.max(1, faces.length)}`}>
              {faces.length > 1 ? (
                faces.map((f, i) => (
                  <button type="button" key={f.button.key} className={`btn option${i ? '' : ` premiere${f.ready ? '' : ' claire'}`}${i && inShort(f.drawn).long ? ` longue${spots[i].w < 72 ? ' mince' : ''}` : ''}`} style={{ transform: forme(spots[i]), width: spots[i].w, height: spots[i].h }} data-rove="valider" data-ajuste aria-label={f.label} onClick={() => void confirm(f)}>
                    <Pieces pieces={i ? inShort(f.drawn).pieces : f.drawn} seats={seats} t={t} />
                  </button>
                ))
              ) : (
                <button type="button" className={`btn valider${faces.length ? '' : ' repos'}`} style={{ transform: forme(g.valider), width: g.valider.w, height: g.valider.h }} data-rove="valider" aria-label={faces[0]?.label ?? t.confirm} aria-disabled={!faces.length} onClick={() => faces[0] && void confirm(faces[0])}>
                  <span className="eteint" aria-hidden={!!faces.length}>{t.confirm}</span>
                  {/* The sentence says what will be played; the button says it too when the card could do something else. */}
                  <span className={`allume${faces.length ? ' active' : ''}${faces[0] && !faces[0].strong ? ' mots' : ''}${faces[0] && !faces[0].ready ? ' claire' : ''}`} aria-hidden={!faces.length} data-ajuste>
                    {faces[0] && !faces[0].strong ? <span className="dit"><Pieces pieces={faces[0].drawn} seats={seats} t={t} /></span> : t.confirm}
                  </span>
                </button>
              )}
            </div>
            {bubble && says && <Bulle g={g} place={place(says.seat)}><Rich text={bubble} t={t} /></Bulle>}
            {words && <Bulle g={g} place="moi">{'quick' in words ? t.quick[words.quick] : words.order ? t.order[words.order] : t.orderOff}</Bulle>}
          </main>
          <div className="calque dedans-etuis" ref={inside} />
          <div className="calque" ref={layer} />
        </div>
      </div>

      {typeof panel === 'object' && panel && ('build' in panel ? <BuildSheet b={panel.build} seats={seats} t={t} low={g.feuille.y} onClose={() => setPanel(null)} /> : <PlayerSheet g={screen.g} seat={panel.seat} seats={seats} t={t} low={g.feuille.y} onClose={() => setPanel(null)} />)}
      {typeof panel === 'string' && (
        <Sheet key={panel} title={titles[panel]} kind={panel === 'rules' ? 'regles' : panel === 'counter' ? 'compteur' : panel} t={t} onClose={() => setPanel(null)}>
          {sheet}
        </Sheet>
      )}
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

/** Where the hand of somebody is, with a small card seen from behind. */
function fistOf(g: Geometrie, place: Place, style: Style, cle: Cle): Etat {
  if (place === 'moi') return { x: g.c - 9, y: g.mainY, r: 0, s: 0.22 };
  const { regard, poing } = style.buste(cle);
  const x = regard === place ? 120 - poing[0] : poing[0];
  return { x: g.bustes[place].x + (x * g.B) / 120 - 9, y: g.bustes[place].y + (poing[1] * g.Bh) / 112 - 22, r: 0, s: 0.22 };
}

/** Points won and lost, one token each: with four players, a side has one. */
function pointsOf(list: { seat: number; n: number }[], seats: Seats, id: string): Points[] {
  const key = (seat: number) => (seats.partner === null ? `${seat}` : campDe(seats, seat));
  const sum = new Map<string, number>();
  for (const { seat, n } of list) sum.set(key(seat), (sum.get(key(seat)) ?? 0) + n);
  return [...sum].filter(([, n]) => n).map(([k, n]) => ({ key: k, n, id }));
}
/** What a move changes on the cases and on the scores. */
function changesOf({ before, move, seat }: Entry, id: string, seats: Seats): { ecarts: Ecart[]; points: Points[] } {
  const stolen = [...move.preSteals, ...move.steals];
  const robbed = before.piles.map((p, from) => ({ seat: from, cards: stolen.filter((c) => p.includes(c)) })).filter((x) => x.cards.length);
  const won = move.type === 'capture' ? cardsOf(before, move) : [];
  return {
    ecarts: [...(won.length ? [{ seat, text: `+${won.length}`, of: seat, id }] : []), ...robbed.map((x) => ({ seat: x.seat, text: `−${x.cards.length}`, of: x.seat, id }))],
    points: pointsOf([{ seat, n: pointsIn(won) }, ...robbed.map((x) => ({ seat: x.seat, n: -pointsIn(x.cards) }))], seats, id),
  };
}

/** The game drawn at its own size in the room there is, then enlarged. A new text size of the phone counts as a new frame: every label is fitted again. */
function useCadre(root: React.RefObject<HTMLElement | null>): Cadre {
  const [frame, set] = useState(() => ({ ...cadre(innerWidth, innerHeight), text: agrandi() }));
  useLayoutEffect(() => {
    const measure = () => {
      const look = getComputedStyle(root.current!);
      const inset = (a: string, b: string) => parseFloat(look.getPropertyValue(a)) + parseFloat(look.getPropertyValue(b));
      const next = { ...cadre(root.current!.clientWidth - inset('padding-left', 'padding-right'), innerHeight - inset('padding-top', 'padding-bottom')), text: agrandi() };
      set((old) => (old.W === next.W && old.H === next.H && old.z === next.z && old.text === next.text ? old : next));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [root]);
  return frame;
}
