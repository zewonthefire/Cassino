// Two people, one phone. Between two turns nothing of either hand is on the page: a screen asks to pass the
// phone, and the next hand is only drawn once its owner has said "It's me". Then the last move is told again.
import { useCallback, useEffect, useRef, useState } from 'react';
import { personAt } from '../jeu/convives.ts';
import { modeOf, onOtherTab, type Settings } from '../jeu/memoire.ts';
import { playedElsewhere, sinceMine, type Game } from '../jeu/partie.ts';
import { useLayer } from '../jeu/retour.ts';
import { TEXTS, type Quick, type Texts } from '../textes.ts';
import { Face, Icon } from './dessins.tsx';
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
  if (!at.open) return <Pass key={at.turn} g={at.g} seat={seat} t={TEXTS[settings.lang]} speed={speed} onHome={onHome} onMe={() => setAt({ ...at, open: true })} />;
  return (
    <Partie
      key={at.turn} game={{ ...at.g, saved: { ...at.g.saved, seat } }} fresh={fresh} speed={speed} settings={settings} setSettings={setSettings} onHome={onHome} onEnd={onEnd}
      pass={pass} told={at.said} onMoved={(g) => (truth.current = g)}
    />
  );
}

function Pass({ g, seat, t, speed, onHome, onMe }: { g: Game; seat: number; t: Texts; speed: number; onHome: () => void; onMe: () => void }) {
  useLayer(onHome, false);
  const title = useRef<HTMLHeadingElement>(null);
  const since = useRef(0);
  useEffect(() => {
    since.current = performance.now();
    title.current?.focus({ preventScroll: true });
  }, []);
  const person = personAt(g.saved, seat);
  const other = personAt(g.saved, 1 - seat);
  const moves = sinceMine(g, seat);
  return (
 <div className="page">
    <main className="passage" style={{ '--coul': `var(--${person.cle.split('-')[0]})` } as React.CSSProperties}>
      <button type="button" className="ico" onClick={onHome} aria-label={t.back}>
        <Icon name="retour" />
      </button>
      <div className="milieu">
        <Face cle={person.cle} initiale={person.initiale} />
        <h1 tabIndex={-1} ref={title}>{t.passTo(person.name[t.lang])}</h1>
        <p>{!g.log.length ? t.passFirst : moves ? t.passAfter(other.name[t.lang], moves) : t.passAgain}</p>
        {/* In the middle, never at the bottom: whoever hands the phone over holds it there. */}
        <button type="button" className="btn grand" onClick={() => performance.now() - since.current > GUARD / speed && onMe()}>
          {t.itsMe}
        </button>
      </div>
    </main>
  </div>
  );
}
