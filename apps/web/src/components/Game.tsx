import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { RANK, SPADE, cardName, exactMoveKey, scoreDetail, teamOf, unseenCards, type Build, type Move, type State } from '@kassino/engine';
import { ORDERS, type Order } from '@kassino/bots';
import { useI18n } from '../i18n.ts';
import { describeMove, explainMove, explainSelection, implicitItems, moveItems } from '../game/describe.ts';
import { cry, play as sound } from '../game/sound.ts';
import { QUICK, talkFor, talkText, type Quick } from '../game/talk.ts';
import { askBot } from '../game/ai.ts';
import { levelOf, orderFits, useGame, type GameConfig } from '../game/useGame.ts';
import { useCardMotion } from '../game/motion.ts';
import { narrate, sweptCount, type Who } from '../game/narrate.ts';
import { Card } from './Card.tsx';
import { Summary } from './Summary.tsx';

interface Props {
  cfg: GameConfig;
  setCfg: (c: GameConfig) => void;
  onExit: () => void;
  fourColours: boolean;
  setFourColours: (v: boolean) => void;
}

export function Game({ cfg, setCfg, onExit, fourColours, setFourColours }: Props) {
  const { t, lang } = useI18n();
  const g = useGame(cfg);
  const { s } = g;
  const [selCard, setSelCard] = useState<number | null>(null);
  const [selItems, setSelItems] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<Move | null>(null);
  const [showDebug, setShowDebug] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showTalk, setShowTalk] = useState(false);
  // What someone just said at the table (a bubble on their seat), and what the person said (for the journal).
  const [bubble, setBubble] = useState<{ seat: number; text: string; id: number } | null>(null);
  const [chats, setChats] = useState<{ at: number; seat: number; text: string }[]>([]);
  // The score sheet waits for the last cards to land on the piles.
  const [summaryReady, setSummaryReady] = useState(false);
  useEffect(() => {
    if (!g.s.done) {
      setSummaryReady(false);
      return;
    }
    const id = setTimeout(() => setSummaryReady(true), 1300);
    return () => clearTimeout(id);
  }, [g.s.done]);
  // Help mode (Alex, 17:41Z): lit playable cards, explained moves, hint and card counter.
  const help = cfg.help !== false;
  const toggleHelp = () => setCfg({ ...cfg, help: !help, aids: undefined });
  const toggleSound = () => {
    if (!cfg.sound) sound('capture'); // a sound right away, inside the tap, so the person hears it works
    setCfg({ ...cfg, sound: !cfg.sound });
  };
  const [hint, setHint] = useState<Move | null>(null);
  const [readySeat, setReadySeat] = useState<number | null>(cfg.mode === 'local' ? null : -1);

  const side0 = g.side0Seat;
  const n = s.hands.length;
  const nameOf = (seat: number) => {
    if (cfg.mode === 'local') return t.player(seat === side0 ? 1 : 2);
    if (g.humans.includes(seat)) return t.you;
    if (n === 2) return t.computer;
    // Computers are numbered in turn order from the person; the one opposite in a four is the partner.
    const k = (seat - side0 + n) % n;
    if (n === 4 && k === 2) return t.partner;
    return t.computerN(k === 3 ? 2 : k);
  };
  // The seat shown at the bottom: the human in solo play, the player to move in local play.
  const me = cfg.mode === 'local' ? s.toMove : g.humans[0];
  // The other seats across the top, left to right. Play goes anticlockwise: the next player sits on the right.
  const others = Array.from({ length: n - 1 }, (_, i) => (me + n - 1 - i) % n);
  const myTurn = !s.done && s.toMove === me && g.humans.includes(me) && !g.thinking;
  const hidden = cfg.mode === 'local' && !s.done && readySeat !== s.toMove;

  // Reset the selection whenever the position changes.
  useEffect(() => {
    setSelCard(null);
    setSelItems(new Set());
    setHover(null);
    setHint(null);
  }, [s]);


  const moves = myTurn ? g.legal : [];
  const itemsOf = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const m of moves) map.set(exactMoveKey(m), moveItems(s, m));
    return map;
  }, [moves, s]);

  // The turn is built step by step: a hand card and table items (loose cards, builds, pile cards), in any order,
  // by tapping or dragging. Nothing is played until the player presses Confirm.
  const fitsItems = (m: Move, items: Set<string>) => {
    const mi = itemsOf.get(exactMoveKey(m))!;
    for (const it of items) if (!mi.has(it)) return false;
    return true;
  };
  const poolFor = (card: number | null, items: Set<string>) =>
    moves.filter((m) => (card === null || m.card === card) && fitsItems(m, items));
  const candidates = poolFor(selCard, selItems);
  // A move matches the selection exactly when every item the player must point at is selected;
  // implicit items (a build a capture must take, your own build) may be selected or not.
  // A card laid alone is a plain discard first; announcing it as a build is the second choice.
  const announced = (m: Move) => m.type === 'build' && m.take.length + m.steals.length + m.pre.length === 0 && !s.builds.some((b) => b.value === m.value);
  const strict =
    selCard === null
      ? []
      : candidates
          .filter((m) => {
            const imp = implicitItems(s, m);
            for (const it of itemsOf.get(exactMoveKey(m))!) if (!imp.has(it) && !selItems.has(it)) return false;
            return true;
          })
          .sort((a, b) => Number(announced(a)) - Number(announced(b)));
  // When only one move is left for the chosen card, it is ready to confirm even if some of its cards
  // (a capture takes everything it can) were not pointed at.
  const exactMoves = strict.length === 0 && selCard !== null && selItems.size > 0 && candidates.length === 1 ? candidates : strict;
  const [choice, setChoice] = useState(0);
  const chosen = exactMoves[Math.min(choice, exactMoves.length - 1)] ?? null;
  const tappable = new Set<string>();
  for (const m of candidates) for (const it of itemsOf.get(exactMoveKey(m))!) tappable.add(it);
  for (const it of selItems) tappable.add(it);
  // What is lit on the table: with help on, everything the turn can still use; with help off, nothing.
  const lit = help ? tappable : new Set<string>();
  const glowItems = g.pending ? moveItems(s, g.pending) : hover ? moveItems(s, hover) : hint ? moveItems(s, hint) : new Set<string>();
  const playableCards = new Set((selItems.size ? poolFor(null, selItems) : moves).map((m) => m.card));
  useEffect(() => setChoice(0), [selCard, selItems]);

  // Steps are made by dragging or clicking, in any order. A step after which no legal move fits is refused
  // with a short message and the turn goes back to where it was. Lit cards are hints. Confirm plays the move.
  const [history, setHistory] = useState<{ card: number | null; items: Set<string> }[]>([]);
  useEffect(() => setHistory([]), [s]);
  const setTurn = (card: number | null, items: Set<string>) => {
    setHistory((h) => [...h, { card: selCard, items: selItems }]);
    setSelCard(card);
    setSelItems(items);
  };

  const [notice, setNotice] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice, shake]);

  // Master could not load its network: say who plays instead.
  const standIn = cfg.mode === 'solo' && g.level !== levelOf(cfg);
  useEffect(() => {
    if (standIn) setNotice(t.masterFailed);
  }, [standIn]);

  /** Adds a step if some legal move still fits; otherwise explains why and leaves the turn as it was. */
  const extend = (card: number | null, add: string[]) => {
    const next = new Set(selItems);
    for (const k of add) next.add(k);
    if (poolFor(card, next).length === 0) {
      setNotice(explainSelection(s, card, next, t));
      setShake((n) => n + 1);
      return false;
    }
    setNotice(null);
    setTurn(card, next);
    return true;
  };

  const toggleItem = (key: string) => {
    if (!myTurn) return;
    if (selItems.has(key)) {
      const next = new Set(selItems);
      next.delete(key);
      setTurn(selCard, next);
    } else extend(selCard, [key]);
  };

  const pickHand = (c: number) => {
    if (!myTurn) return;
    if (selCard === c) setTurn(null, selItems);
    else extend(c, []);
  };

  const undoStep = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setSelCard(last.card);
    setSelItems(last.items);
  };

  const cancelTurn = () => {
    setSelCard(null);
    setSelItems(new Set());
    setHistory([]);
    setHover(null);
  };

  const play = (m: Move) => {
    g.play(m);
  };

  // Drag and drop: drag a hand card, a table card or a pile card onto a table card, a build, a pile card or the table.
  // Each drop adds a step to the turn in progress; Confirm plays it.
  const [drag, setDrag] = useState<{ card: number; x: number; y: number; over: string | null } | null>(null);
  const dragRef = useRef<{ card: number; source: string; x0: number; y0: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const dropTargetAt = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null;
    return el?.dataset.drop ?? null;
  };

  const resolveDrop = (source: string, card: number, target: string) => {
    const add = target === 'table' || target === source ? [] : [target];
    if (source === 'hand') extend(card, add);
    else extend(selCard, [source, ...add]);
  };

  /** source: 'hand' for a hand card, or the item key (L:<card>, P:<card>) of a table or pile card. */
  const startDrag = (e: React.PointerEvent, card: number, source: string) => {
    if (!myTurn || e.button > 0) return;
    dragRef.current = { card, source, x0: e.clientX, y0: e.clientY, moved: false };
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 8) return;
      d.moved = true;
      ev.preventDefault();
      setDrag({ card: d.card, x: ev.clientX, y: ev.clientY, over: dropTargetAt(ev.clientX, ev.clientY) });
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d || !d.moved) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      const target = dropTargetAt(ev.clientX, ev.clientY);
      if (target) resolveDrop(d.source, d.card, target);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const click = (fn: () => void) => () => {
    if (!suppressClick.current) fn();
  };

  // Enter confirms, Escape cancels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!myTurn) return;
      if (e.key === 'Enter' && chosen && !(e.target instanceof HTMLButtonElement)) play(chosen);
      if (e.key === 'Escape') cancelTurn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const askHint = async () => {
    if (!myTurn) return;
    const { move: m } = await askBot(s, 'regular', (Math.random() * 2 ** 32) >>> 0);
    setHint(m);
    setSelCard(m.card);
    setSelItems(new Set());
  };

  const last = g.log[g.log.length - 1];
  const debugText = () => {
    const start = g.log.length ? g.log[0].before : s;
    const lines = g.log.map((e, i) => `${i + 1}. ${nameOf(e.seat)}: ${describeMove(e.before, e.move, t)}`);
    const data = {
      build: __BUILD__,
      at: new Date().toISOString(),
      cfg,
      level: g.level,
      me,
      side0Seat: g.side0Seat,
      moves: g.log.map((e) => e.move),
      start,
      now: s,
    };
    return `KASSINO DEBUG ${__BUILD__}\n${lines.join('\n')}\n---\n${JSON.stringify(data)}`;
  };

  // After each move: what a computer says (a bubble, always shown), and the table sounds when turned on.
  useEffect(() => {
    if (!last) return;
    const m = last.move;
    const ev = cfg.mode === 'solo' ? talkFor(last.before, last.seat, m, g.humans) : null;
    if (ev) setBubble({ seat: ev.speaker, text: talkText(ev, t), id: g.log.length });
    if (!cfg.sound) return;
    if (s.done) {
      const mine = g.humans.length === 1 ? g.humans[0] : -1;
      if (mine >= 0) {
        const pts = scoreDetail(s).points;
        const best = Math.max(...pts.filter((_, i) => i !== teamOf(s, mine)));
        sound(pts[teamOf(s, mine)] > best ? 'win' : pts[teamOf(s, mine)] < best ? 'lose' : 'lay');
        if (ev?.kind === 'burned') cry('ebanah', lang);
        return;
      }
    }
    if (ev?.kind === 'slap') sound('bigslap');
    else sound(m.steals.length || m.preSteals.length ? 'steal' : m.type === 'capture' ? 'capture' : m.type === 'discard' ? 'lay' : 'build');
    if (ev?.kind === 'burned') cry('ebanah', lang);
    if (ev?.kind === 'haibo') cry('haibo', lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.log.length]);

  useEffect(() => {
    if (!bubble) return;
    const id = setTimeout(() => setBubble((b) => (b && b.id === bubble.id ? null : b)), 2800);
    return () => clearTimeout(id);
  }, [bubble]);

  // Four players: an order to the computer partner. It always gives the same answer, so its hand stays secret.
  const mateSeat = n === 4 && cfg.mode === 'solo' ? others.find((x) => teamOf(s, x) === teamOf(s, me)) : undefined;
  const command = (o: Order | null) => {
    setShowTalk(false);
    g.setOrder(o);
    if (mateSeat === undefined) return;
    const at = g.log.length;
    const id = Date.now();
    const text = o ? t.talk.order[o] : t.talk.orderOff;
    setBubble({ seat: me, text, id });
    setChats((c) => [...c, { at, seat: me, text }]);
    setTimeout(() => {
      setBubble({ seat: mateSeat, text: t.talk.understood, id: id + 1 });
      setChats((c) => [...c, { at, seat: mateSeat, text: t.talk.understood }]);
    }, 1100);
  };

  // The person says a quick phrase; a computer answers a moment later. Bots never read it to choose a move.
  const say = (q: Quick) => {
    setShowTalk(false);
    const text = t.talk.quick[q];
    const id = Date.now();
    setBubble({ seat: me, text, id });
    setChats((c) => [...c, { at: g.log.length, seat: me, text }]);
    if (cfg.sound && (q === 'haibo' || q === 'ebanah')) cry(q, lang);
    const bots = others.filter((x) => !g.humans.includes(x));
    const mate = bots.find((x) => teamOf(s, x) === teamOf(s, me));
    const replier = q === 'partner' && mate !== undefined ? mate : bots.includes(s.toMove) ? s.toMove : bots.find((x) => x !== mate) ?? bots[0];
    if (replier === undefined) return;
    const at = g.log.length;
    setTimeout(() => {
      setBubble({ seat: replier, text: t.talk.reply[q], id: id + 1 });
      setChats((c) => [...c, { at, seat: replier, text: t.talk.reply[q] }]);
    }, 1100);
  };

  const rootRef = useRef<HTMLDivElement>(null);
  useCardMotion(rootRef, s, {
    mover: last ? last.seat : null,
    played: last ? last.move.card : null,
    kind: last ? last.move.type : null,
    bottom: me,
    dealt: !last || !!last.secondDeal,
    moves: cfg.mode === 'solo',
  });

  // The hand fans out to fit the screen width: cards overlap only as much as needed.
  const handRef = useRef<HTMLElement>(null);
  const [handW, setHandW] = useState(0);
  const [cardW, setCardW] = useState(64);
  useEffect(() => {
    const el = handRef.current;
    if (!el) return;
    const measure = () => {
      setHandW(el.clientWidth);
      // offsetWidth ignores transforms (the deal animation scales cards).
      const c = el.querySelector<HTMLElement>('.card');
      if (c) setCardW(c.offsetWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [me, s.hands[me].length]);
  const handCount = s.hands[me].length;
  const gap = 6;
  const step = handCount > 1 && handW ? Math.min(cardW + gap, (handW - 8 - cardW) / (handCount - 1)) : cardW + gap;
  const fan = (i: number): React.CSSProperties => (i === 0 ? {} : { marginLeft: step - cardW });

  const lastText = g.pending
    ? t.botDid(nameOf(s.toMove), describeMove(s, g.pending, t))
    : last
    ? g.humans.includes(last.seat) && cfg.mode === 'solo'
      ? t.youDid(describeMove(last.before, last.move, t))
      : t.botDid(nameOf(last.seat), describeMove(last.before, last.move, t))
    : '';
  const freshBuildValue = last && (last.move.type === 'build' || last.move.type === 'takeover') ? last.move.value : last?.move.preValue || -1;
  const freshLoose = last && last.move.type === 'discard' ? last.move.card : -1;

  const status = s.done
    ? t.gameOver
    : g.thinking
      ? t.theirTurn(nameOf(s.toMove))
      : myTurn
        ? cfg.mode === 'local'
          ? t.turnOf(nameOf(me))
          : t.yourTurn
        : t.turnOf(nameOf(s.toMove));

  return (
    <div className={`game ${fourColours ? 'four' : ''}`} ref={rootRef}>
      <header className="topbar">
        <button type="button" className="ghost" onClick={onExit} aria-label={t.back}>
          ←
        </button>
        <div className={`status ${myTurn ? 'mine' : ''}`}>
          <strong>{status}</strong>
          <span>
            <span className="preset">{s.rules.preset === 'pagat' ? 'Pagat · ' : `${t.presetMain} · `}</span>
            {n > 2 ? t.playersShort(n) : t.dealShort(s.deal)}
            {n > 2 && <span className="level"> · {t.levels[g.level]}</span>}
            {s.stock.length ? ` · ${t.stockShort(s.stock.length)}` : ''}
          </span>
        </div>
        <div className="topright">
          <button type="button" className={`chip-toggle ${help ? 'on' : ''}`} onClick={toggleHelp} aria-pressed={help} title={t.helpHint}>
            💡 <span className="label">{t.helpToggle}</span>
          </button>
          <div className="match" title={t.matchScore}>
            {g.wins[0]} – {g.wins[1]}
          </div>
          <button type="button" className="ghost icon" onClick={() => setShowMenu(true)} aria-label={t.menu} title={t.menu}>
            ⋯
          </button>
        </div>
      </header>

      {/* Players sit around the table (Alex, 2026-12-22): you at the bottom; at 2 players the opponent faces
          you; at 3 one opponent on each side; at 4 your partner faces you and the opponents sit on the sides.
          Play goes anticlockwise, so the next player sits on your right. */}
      <div className={`arena n${n}`}>
        {others.map((opp) => {
          const partner = teamOf(s, opp) === teamOf(s, me);
          const off = (opp - me + n) % n; // 1 = next player
          const pos = off === 1 && n > 2 ? 'right' : off === n - 1 && n > 2 ? 'left' : 'top';
          return (
            <section
              key={opp}
              data-seat={opp}
              className={`seat opponent pos-${pos} ${pos !== 'top' ? 'compact side' : ''} ${partner ? 'partner' : ''} ${s.toMove === opp && !s.done ? 'to-move' : ''}`}
              aria-label={nameOf(opp)}
            >
              <div className="who">
                <span className="name">{nameOf(opp)}</span>
                {cfg.mode === 'solo' && <span className="badge">{t.levels[g.level]}</span>}
              </div>
              {bubble?.seat === opp && (
                <span className="bubble" key={bubble.id} role="status">
                  {bubble.text}
                </span>
              )}
              <div className="backs" aria-label={`${s.hands[opp].length}`}>
                {/* Side seats are narrow: a short stack of backs, the count says how many. */}
                {s.hands[opp].slice(0, pos === 'top' ? undefined : 4).map((_, i) => (
                  <Card key={i} faceDown small style={{ marginLeft: i ? 'calc(var(--back-step, 16px) - var(--card-w))' : 0 }} />
                ))}
                <span className="count">{s.hands[opp].length}</span>
                {g.pending && g.pending.card !== undefined && s.toMove === opp && (
                  <span className="reveal">
                    <Card id={g.pending.card} small />
                  </span>
                )}
              </div>
              <Pile
                s={s}
                seat={opp}
                stealable={partner ? new Set() : lit}
                glow={glowItems}
                selected={selItems}
                onSteal={(k) => click(() => toggleItem(k))()}
                onDragStart={(e, c) => startDrag(e, c, `P:${c}`)}
                interactive={myTurn}
                label={t.pile}
                t={t}
                over={drag?.over ?? null}
                droppable={myTurn}
              />
            </section>
          );
        })}

      <section className={`table ${drag?.over === 'table' ? 'over' : ''}`} aria-label={t.table} data-drop={myTurn ? 'table' : undefined}>
        {s.loose.length === 0 && s.builds.length === 0 && <p className="empty">{t.emptyTable}</p>}
        {s.builds.map((b) => (
          <BuildView
            key={`${b.owner}-${b.value}`}
            b={b}
            ownerName={nameOf(b.owner)}
            mine={b.owner === me}
            partner={b.owner !== me && teamOf(s, b.owner) === teamOf(s, me)}
            active={lit.has(`B:${b.value}`)}
            selected={selItems.has(`B:${b.value}`)}
            glow={glowItems.has(`B:${b.value}`)}
            over={drag?.over === `B:${b.value}`}
            drop={myTurn ? `B:${b.value}` : undefined}
            fresh={b.value === freshBuildValue}
            onClick={myTurn ? click(() => toggleItem(`B:${b.value}`)) : undefined}
          />
        ))}
        {s.loose
          .slice()
          .sort((a, b) => RANK[a] - RANK[b] || a - b)
          .map((c) => {
            const key = `L:${c}`;
            const active = lit.has(key);
            return (
              <Card
                key={c}
                id={c}
                active={active}
                selected={selItems.has(key)}
                glow={glowItems.has(key)}
                fresh={c === freshLoose}
                drop={myTurn ? key : undefined}
                over={drag?.over === key}
                onClick={myTurn ? click(() => toggleItem(key)) : undefined}
                onPointerDown={myTurn ? (e) => startDrag(e, c, key) : undefined}
              />
            );
          })}
      </section>
      </div>

      <Journal
        s={s}
        entries={g.log}
        pending={g.pending}
        who={{ nameOf, isYou: (seat) => cfg.mode === 'solo' && g.humans.includes(seat) }}
        humans={cfg.mode === 'solo' ? g.humans : []}
        chats={chats}
      />

      <section className="seat me" data-seat={me} aria-label={nameOf(me)}>
        <div className="who">
          <span className="name">{nameOf(me)}</span>
          {cfg.mode === 'solo' && help && (
            <button type="button" className="ghost small" onClick={askHint} disabled={!myTurn}>
              💡 {t.hint}
            </button>
          )}
          {cfg.mode === 'solo' && (
            <button type="button" className="ghost small" onClick={() => setShowTalk(true)} aria-label={t.talk.title} title={t.talk.title}>
              💬 {t.talk.button}
            </button>
          )}
          {g.order && mateSeat !== undefined && (
            <button type="button" className="chip order" onClick={() => command(null)} aria-label={t.talk.orderCancel(t.talk.order[g.order])}>
              🤝 {t.talk.order[g.order]} <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>
        {bubble?.seat === me && cfg.mode === 'solo' && (
          <span className="bubble mine" key={bubble.id} role="status">
            {bubble.text}
          </span>
        )}
        <Pile s={s} seat={me} stealable={new Set()} glow={glowItems} selected={new Set()} onSteal={() => {}} label={t.pile} t={t} />
      </section>

      {help && !hidden && <Tracker s={s} seat={me} />}

      <section className="moves" aria-live="polite">
        {notice && (
          <p key={shake} className="notice shake" role="alert">
            {notice}
          </p>
        )}
        {myTurn && (
          <TurnPanel
            s={s}
            selCard={selCard}
            selItems={selItems}
            candidates={candidates}
            exactMoves={exactMoves}
            chosen={chosen}
            setChoice={setChoice}
            hint={hint}
            help={help}
            onPreview={(m) => {
              setSelCard(m.card);
              setSelItems(new Set(itemsOf.get(exactMoveKey(m))));
            }}
            onHover={setHover}
            onConfirm={() => chosen && play(chosen)}
            onCancel={cancelTurn}
            onUndo={history.length ? undoStep : undefined}
            why={candidates.length === 0 && (selCard !== null || selItems.size > 0) ? explainSelection(s, selCard, selItems, t) : null}
          />
        )}
      </section>

      <section className="hand" ref={handRef} aria-label={t.you}>
        {hidden ? (
          s.hands[me].map((_, i) => <Card key={i} faceDown />)
        ) : (
          s.hands[me]
            .slice()
            .sort((a, b) => RANK[a] - RANK[b] || a - b)
            .map((c, i) => (
              <Card
                key={c}
                id={c}
                selected={selCard === c}
                active={help && myTurn && playableCards.has(c)}
                glow={hint?.card === c}
                onPointerDown={myTurn ? (e) => startDrag(e, c, 'hand') : undefined}
                onClick={myTurn ? click(() => pickHand(c)) : undefined}
                style={{ ...fan(i), ...(drag?.card === c ? { opacity: 0.35 } : {}) }}
              />
            ))
        )}
      </section>

      {drag && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <Card id={drag.card} still />
        </div>
      )}


      {showDebug && <DebugExport text={debugText()} onClose={() => setShowDebug(false)} />}

      {showTalk && (
        <div className="overlay sheet-overlay" onClick={() => setShowTalk(false)}>
          <div className="sheet talk-sheet" role="dialog" aria-label={t.talk.title} onClick={(e) => e.stopPropagation()}>
            {mateSeat !== undefined && !s.done && (
              <>
                <h2>{t.talk.toPartner}</h2>
                <p className="pick-hint">{t.talk.allHear}</p>
                <div className="talk-picks orders">
                  {ORDERS.map((o) => (
                    <button key={o} type="button" className={`pick ${g.order === o ? 'on' : ''}`} aria-pressed={g.order === o} disabled={!orderFits(o, s, me)} onClick={() => command(g.order === o ? null : o)}>
                      {t.talk.order[o]}
                      <small>{t.talk.orderHint[o]}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
            <h2>{t.talk.title}</h2>
            <div className="talk-picks">
              {QUICK.filter((q) => q !== 'partner' || n === 4).map((q) => (
                <button key={q} type="button" className="pick" onClick={() => say(q)}>
                  {t.talk.quick[q]}
                </button>
              ))}
            </div>
            <button type="button" className="primary" onClick={() => setShowTalk(false)}>
              {t.close}
            </button>
          </div>
        </div>
      )}

      {showMenu && (
        <div className="overlay sheet-overlay" onClick={() => setShowMenu(false)}>
          <div className="sheet" role="dialog" aria-label={t.menu} onClick={(e) => e.stopPropagation()}>
            <button type="button" className={`sheet-row ${help ? 'on' : ''}`} onClick={toggleHelp} aria-pressed={help}>
              <span>💡 {help ? t.helpOn : t.helpOff}</span>
              <small>{t.helpHint}</small>
            </button>
            <button type="button" className={`sheet-row ${cfg.sound ? 'on' : ''}`} onClick={toggleSound} aria-pressed={!!cfg.sound}>
              <span>{cfg.sound ? `🔊 ${t.soundOn}` : `🔇 ${t.soundOff}`}</span>
            </button>
            <button type="button" className={`sheet-row ${fourColours ? 'on' : ''}`} onClick={() => setFourColours(!fourColours)} aria-pressed={fourColours}>
              <span>🎨 {t.fourColours}</span>
            </button>
            <button type="button" className="sheet-row" onClick={() => { setShowMenu(false); setShowDebug(true); }}>
              <span>🐞 {t.debugTitle}</span>
            </button>
            <button type="button" className="sheet-row" onClick={onExit}>
              <span>🚪 {t.quit}</span>
            </button>
            <button type="button" className="primary" onClick={() => setShowMenu(false)}>
              {t.close}
            </button>
          </div>
        </div>
      )}

      {hidden && (
        <div className="overlay">
          <div className="dialog">
            <p>{t.passDevice(nameOf(s.toMove))}</p>
            {lastText && <p className="muted">{lastText}</p>}
            <button type="button" className="primary" onClick={() => setReadySeat(s.toMove)}>
              {t.ready}
            </button>
          </div>
        </div>
      )}

      {s.done && summaryReady && <Summary s={s} nameOf={nameOf} humanSeat={cfg.mode === 'solo' ? g.humans[0] : -1} lastCapturer={s.lastCapturer} onRematch={g.restart} onExit={onExit} />}
    </div>
  );
}

function Pile({
  s,
  seat,
  stealable,
  glow,
  selected,
  onSteal,
  label,
  t,
  over = null,
  droppable = false,
  onDragStart,
  interactive = false,
}: {
  interactive?: boolean;
  onDragStart?: (e: React.PointerEvent, card: number) => void;
  over?: string | null;
  droppable?: boolean;
  s: State;
  seat: number;
  stealable: Set<string>;
  glow: Set<string>;
  selected: Set<string>;
  onSteal: (key: string) => void;
  label: string;
  t: ReturnType<typeof useI18n>['t'];
}) {
  const pile = s.piles[seat];
  // Only the top card of a pile is visible. A card beneath shows up once the card above it is stolen
  // in the turn being built (selected), which is how a chain of steals unfolds.
  let k = 0;
  while (k < pile.length && selected.has(`P:${pile[pile.length - 1 - k]}`)) k++;
  const shown = pile.slice(Math.max(0, pile.length - 1 - k));
  const spades = pile.reduce((n, c) => n + SPADE[c], 0);
  // A "+3" bubble when the pile grows (a capture), "−1" when a card is stolen from it.
  const prev = useRef(pile.length);
  const [bump, setBump] = useState<{ n: number; k: number } | null>(null);
  useEffect(() => {
    const d = pile.length - prev.current;
    prev.current = pile.length;
    // Not when a new game empties the piles.
    if (d > 0 || (d < 0 && pile.length > 0)) setBump((b) => ({ n: d, k: (b?.k ?? 0) + 1 }));
  }, [pile.length]);
  return (
    <div className="pile" aria-label={label}>
      {bump && (
        <span key={bump.k} className={`bump ${bump.n > 0 ? 'up' : 'down'}`} aria-hidden="true">
          {bump.n > 0 ? `+${bump.n}` : `−${-bump.n}`}
        </span>
      )}
      <div className="stack" style={{ '--n': shown.length } as CSSProperties}>
        {shown.length === 0 && <div className="card small placeholder" />}
        {shown.slice().reverse().map((c, i) => {
          const key = `P:${c}`;
          const active = stealable.has(key);
          return (
            <Card
              key={c}
              id={c}
              small
              active={active}
              glow={glow.has(key)}
              selected={selected.has(key)}
              onClick={interactive ? () => onSteal(key) : undefined}
              drop={droppable ? key : undefined}
              onPointerDown={interactive && onDragStart ? (e) => onDragStart(e, c) : undefined}
              over={over === key}
              style={{ zIndex: i }}
            />
          );
        })}
      </div>
      <span className="muted">{t.cardsTaken(pile.length, spades)}</span>
    </div>
  );
}

function BuildView({
  b,
  ownerName,
  mine,
  partner = false,
  active,
  selected,
  glow,
  fresh,
  onClick,
  drop,
  over,
}: {
  drop?: string;
  over?: boolean;
  partner?: boolean;
  b: Build;
  ownerName: string;
  mine: boolean;
  active: boolean;
  selected: boolean;
  glow: boolean;
  fresh: boolean;
  onClick?: () => void;
}) {
  const { t } = useI18n();
  const cls = ['build', mine ? 'mine' : partner ? 'mine partner' : 'theirs', active && 'active', selected && 'selected', glow && 'glow', fresh && 'fresh', over && 'over'].filter(Boolean).join(' ');
  const body = (
    <>
      <span className="value">{b.value}</span>
      <span className="cards">
        {b.cards.map((c, i) => (
          <Card key={c} id={c} small style={{ marginLeft: i ? -34 : 0 }} />
        ))}
      </span>
      <span className="meta">
        {t.owner(ownerName)}
        {b.sets >= 2 ? ` · 🔒 ${t.locked}` : ''}
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} data-drop={drop} aria-label={`${t.build(b.value)}, ${t.owner(ownerName)}`}>
      {body}
    </button>
  ) : (
    <div className={cls} data-drop={drop} aria-label={`${t.build(b.value)}, ${t.owner(ownerName)}`}>
      {body}
    </div>
  );
}

function Tracker({ s, seat }: { s: State; seat: number }) {
  const { t } = useI18n();
  const unseen = unseenCards(s, seat);
  const counts = Array.from({ length: 10 }, (_, r) => unseen.filter((c) => RANK[c] === r + 1).length);
  return (
    <div className="tracker" title={t.trackerHint} aria-label={t.trackerHint}>
      {counts.map((n, r) => (
        <span key={r} className={n === 0 ? 'gone' : ''}>
          <b>{r === 0 ? 'A' : r + 1}</b>
          {n}
        </span>
      ))}
    </div>
  );
}

/** A text dump of the game for bug reports: start position, every move with its description, current position. */
function DebugExport({ text, onClose }: { text: string; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    ref.current?.select();
  }, []);
  const copy = async () => {
    ref.current?.select();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard API refused (sandboxed page): fall back to the selection.
      try {
        setCopied(document.execCommand('copy'));
      } catch {
        setCopied(false);
      }
    }
  };
  return (
    <div className="overlay" role="dialog" aria-label={t.debugTitle}>
      <div className="dialog debug">
        <h2>{t.debugTitle}</h2>
        <p className="muted">{t.debugHelp}</p>
        <textarea ref={ref} readOnly value={text} rows={12} spellCheck={false} />
        <div className="actions">
          <button type="button" className="primary" onClick={copy}>
            {copied ? t.debugCopied : t.debugCopy}
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}

function TurnPanel({
  s,
  selCard,
  selItems,
  candidates,
  exactMoves,
  chosen,
  setChoice,
  hint,
  help,
  onPreview,
  onHover,
  onConfirm,
  onCancel,
  onUndo,
  why,
}: {
  onUndo?: () => void;
  why: string | null;
  s: State;
  selCard: number | null;
  selItems: Set<string>;
  candidates: Move[];
  exactMoves: Move[];
  chosen: Move | null;
  setChoice: (i: number) => void;
  hint: Move | null;
  help: boolean;
  onPreview: (m: Move) => void;
  onHover: (m: Move | null) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const steps: string[] = [];
  if (selCard !== null) steps.push(t.stepCard(cardName(selCard)));
  for (const it of selItems) {
    const [kind, v] = it.split(':');
    const n = Number(v);
    if (kind === 'L') steps.push(cardName(n));
    else if (kind === 'P') steps.push(t.stepStolen(cardName(n)));
    else steps.push(t.build(n));
  }
  const others = candidates.filter((m) => !exactMoves.includes(m)).slice(0, 8);
  const empty = selCard === null && selItems.size === 0;
  return (
    <div className="turn">
      {hint && <p className="help hint">{t.hintText(describeMove(s, hint, t))}</p>}
      {empty ? (
        <p className="help">{help ? t.pickCardHelp : t.pickCardShort}</p>
      ) : (
        <div className="steps">
          {steps.map((x, i) => (
            <span key={i} className="chip">
              {x}
            </span>
          ))}
        </div>
      )}
      {exactMoves.length === 1 && (
        <p className="preview">
          {describeMove(s, exactMoves[0], t)}
          {help && <small className="why">{explainMove(s, exactMoves[0], t)}</small>}
        </p>
      )}
      {exactMoves.length > 1 && (
        <div className="choices" role="radiogroup" aria-label={t.chooseOne}>
          <p className="help">{t.chooseOne}</p>
          {exactMoves.map((m, i) => (
            <label key={exactMoveKey(m)} className="choice" onMouseEnter={() => onHover(m)} onMouseLeave={() => onHover(null)}>
              <input type="radio" name="turn-choice" checked={chosen === m} onChange={() => setChoice(i)} />
              <span>
                {describeMove(s, m, t)}
                {help && <small className="why">{explainMove(s, m, t)}</small>}
              </span>
            </label>
          ))}
        </div>
      )}
      {!empty && exactMoves.length === 0 && (
        candidates.length ? (
          <p className="help">{selCard === null ? (help ? t.pickCardForItems : t.pickCardShort) : help ? t.keepGoing : t.pickTargetsShort}</p>
        ) : (
          <p className="notice">{why}</p>
        )
      )}
      {!empty && (
        <div className="turn-actions">
          <button type="button" className="primary" onClick={onConfirm} disabled={!chosen}>
            {t.confirm}
          </button>
          {onUndo && (
            <button type="button" className="ghost" onClick={onUndo} aria-label={t.undoStep} title={t.undoStep}>
              ↶ <span className="label">{t.undoStep}</span>
            </button>
          )}
          <button type="button" className="ghost" onClick={onCancel} aria-label={t.cancel} title={t.cancel}>
            ✕ <span className="label">{t.cancel}</span>
          </button>
        </div>
      )}
      {help && selCard !== null && others.length > 0 && (
        <details className="others" open={exactMoves.length === 0 && others.length <= 4}>
          <summary>{t.movesTitle} ({candidates.length - exactMoves.length})</summary>
          <ul>
            {others.map((m) => (
              <li key={exactMoveKey(m)}>
                <button
                  type="button"
                  className={`move ${hint && exactMoveKey(hint) === exactMoveKey(m) ? 'hinted' : ''}`}
                  onMouseEnter={() => onHover(m)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => onPreview(m)}
                >
                  {describeMove(s, m, t)}
                  <small className="why">{explainMove(s, m, t)}</small>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/**
 * The game log (Alex, 17:17Z): every move in one plain sentence, who played it, which pile a card was
 * stolen from, new deals and the last sweep. A column on wide screens, the last lines under the table otherwise.
 */
function Journal({ s, entries, pending, who, humans, chats }: { s: State; entries: ReturnType<typeof useGame>['log']; pending: Move | null; who: Who; humans: number[]; chats: { at: number; seat: number; text: string }[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const lines: { key: string; seat: number; text: string; kind?: 'note' | 'pending' | 'talk' }[] = [];
  const said = (at: number) =>
    chats.forEach((c, k) => {
      if (c.at === at) lines.push({ key: `c${k}`, seat: c.seat, text: t.talk.said(who.isYou(c.seat) ? t.you : who.nameOf(c.seat), c.text), kind: 'talk' });
    });
  const n = s.hands.length;
  const first = entries.length ? entries[0].before : s;
  lines.push({ key: 'start', seat: -1, text: t.journalStart(n, who.isYou(first.toMove) ? t.you : who.nameOf(first.toMove), who.isYou(first.toMove)), kind: 'note' });
  said(0);
  entries.forEach((e, i) => {
    lines.push({ key: `m${i}`, seat: e.seat, text: narrate(e.before, e.move, who, t) });
    const ev = humans.length === 1 ? talkFor(e.before, e.seat, e.move, humans) : null;
    if (ev) lines.push({ key: `t${i}`, seat: ev.speaker, text: t.talk.said(who.nameOf(ev.speaker), talkText(ev, t)), kind: 'talk' });
    if (e.secondDeal) lines.push({ key: `d${i}`, seat: -1, text: t.secondDeal, kind: 'note' });
    if (e.lastCapture !== undefined && e.lastCapture >= 0) {
      const k = sweptCount(e.before, e.move);
      if (k > 0) lines.push({ key: `w${i}`, seat: e.lastCapture, text: t.narr.lastSweep(who.isYou(e.lastCapture), who.nameOf(e.lastCapture), k), kind: 'note' });
    }
    said(i + 1);
  });
  if (pending) lines.push({ key: 'pending', seat: s.toMove, text: narrate(s, pending, who, t), kind: 'pending' });
  else if (!s.done && !who.isYou(s.toMove) && entries.length) lines.push({ key: 'playing', seat: s.toMove, text: `${who.nameOf(s.toMove)} ${t.journalPlaying}`, kind: 'pending' });
  if (s.done) lines.push({ key: 'end', seat: -1, text: t.journalEnd(''), kind: 'note' });

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length, open]);

  const lastMove = lines.map((l) => l.key).filter((k) => k.startsWith('m')).pop();
  return (
    <section className={`journal ${open ? 'open' : ''}`} aria-label={t.journal}>
      <div className="journal-head">
        <h2>{t.journal}</h2>
        <button type="button" className="ghost small" onClick={() => setOpen((v) => !v)}>
          {open ? t.journalLess : t.journalAll}
        </button>
      </div>
      <ol ref={listRef} aria-live="polite">
        {lines.map((l) => (
          <li key={l.key} className={[l.kind, l.key === lastMove && 'latest', l.seat >= 0 && (who.isYou(l.seat) ? 'you' : `seat${l.seat}`)].filter(Boolean).join(' ')}>
            {l.seat >= 0 && <span className="dot" aria-hidden="true" />}
            {l.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
