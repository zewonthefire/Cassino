// Two people, one phone. Between two turns nothing of either hand is on the page: a screen asks to pass the
// phone, and the next hand is only drawn once its owner has said "It's me". Then the last move is told again.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { personAt } from '../jeu/convives.ts';
import { modeOf, onOtherTab, type Settings } from '../jeu/memoire.ts';
import { playedElsewhere, sinceMine, type Game } from '../jeu/partie.ts';
import { useLayer } from '../jeu/retour.ts';
import type { TableLook } from '../jeu/tables.ts';
import { TEXTS, type Quick, type Texts } from '../textes.ts';
import { Icon } from './dessins.tsx';
import { MainButton, Scene, pageIn, useRoom } from './Page.tsx';
import { Partie } from './Partie.tsx';

interface Props {
  game: Game;
  fresh: boolean;
  speed: number;
  settings: Settings;
  setSettings: (s: Settings) => void;
  onHome: () => void;
  onEnd: (g: Game) => void;
}

/** A second touch meant for Confirm must not open the other hand: "It's me" waits this long. */
const GUARD = 600;

export function Duo({ game, fresh, speed, settings, setSettings, onHome, onEnd }: Props) {
  /** `open`: the hand of the player whose turn it is may be drawn. */
  const [at, setAt] = useState<{ g: Game; open: boolean; turn: number; said: Quick | null }>({ g: game, open: false, turn: 0, said: null });
  const truth = useRef(game);
  const pass = useCallback((g: Game, said: Quick | null) => setAt((x) => ({ g, open: false, turn: x.turn + 1, said })), []);
  // The page left the screen, for a call or another app: whoever holds the phone next has to say who they are.
  useEffect(() => {
    const away = () => {
      if (document.visibilityState !== 'hidden') return;
      if (truth.current.s.done) onEnd(truth.current);
      else setAt((x) => (x.open ? { ...x, g: truth.current, open: false, turn: x.turn + 1 } : x));
    };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, [onEnd]);
  // Played further in another tab, even while this one waits between two turns: it goes home, where the game is.
  useEffect(() => onOtherTab(modeOf(truth.current.saved), (g) => playedElsewhere(g, truth.current) && onHome()), [onHome]);
  const seat = at.g.s.toMove;
  if (!at.open) return <Pass key={at.turn} g={at.g} seat={seat} t={TEXTS[settings.lang]} table={settings.table} speed={speed} onHome={onHome} onMe={() => setAt({ ...at, open: true })} />;
  return (
    <Partie
      key={at.turn} game={{ ...at.g, saved: { ...at.g.saved, seat } }} fresh={fresh} speed={speed} settings={settings} setSettings={setSettings} onHome={onHome} onEnd={onEnd}
      pass={pass} told={at.said} onMoved={(g) => (truth.current = g)}
    />
  );
}

function Pass({ g, seat, t, table, speed, onHome, onMe }: { g: Game; seat: number; t: Texts; table: TableLook; speed: number; onHome: () => void; onMe: () => void }) {
  useLayer(onHome, false);
  const room = useRoom();
  const root = useRef<HTMLElement>(null);
  useFit(root);
  const title = useRef<HTMLHeadingElement>(null);
  // Closed until its clock starts: the page can be touched a moment before.
  const since = useRef(Infinity);
  useEffect(() => {
    since.current = performance.now();
    title.current?.focus({ preventScroll: true });
  }, []);
  const person = personAt(g.saved, seat);
  const other = personAt(g.saved, 1 - seat);
  const moves = sinceMine(g, seat);
  return (
    <main ref={root} {...pageIn(room, 'passage')}>
      <header className="haut-page">
        <button type="button" className="rond" onClick={onHome} aria-label={t.back}>
          <Icon name="retour" />
        </button>
      </header>
      <div className="milieu">
        {/* Whoever is called, without a card, not even a back. */}
        <Scene w={room.grand ? 760 : room.W - 24} h={room.grand ? 330 : Math.min(330, Math.max(150, room.H * 0.34))} text={room.text} around={{ face: { cle: person.cle, initiale: person.initiale, name: person.name[t.lang], cards: false } }} table={table} />
        <h1 tabIndex={-1} ref={title}>{t.passTo(person.name[t.lang])}</h1>
        <p>{!g.log.length ? t.passFirst : moves ? t.passAfter(other.name[t.lang], moves) : t.passAgain}</p>
        {/* In the middle, never at the bottom: whoever hands the phone over holds it there. */}
        <MainButton onClick={() => performance.now() - since.current > GUARD / speed && onMe()}>{t.itsMe}</MainButton>
      </div>
    </main>
  );
}
