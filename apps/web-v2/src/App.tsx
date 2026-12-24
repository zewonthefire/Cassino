import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { Move } from '@kassino/engine';
import { Accueil } from './composants/Accueil.tsx';
import { Icon } from './composants/dessins.tsx';
import { Fin } from './composants/Fin.tsx';
import { Rules, Sheet } from './composants/Panneaux.tsx';
import { Partie } from './composants/Partie.tsx';
import { loadGame, loadRecord, loadSettings, onOtherTab, saveGame, saveSettings, type Settings } from './jeu/memoire.ts';
import { begun, newGame, nextSeat, restore, type Game } from './jeu/partie.ts';
import { loadPosition } from './jeu/positions.ts';
import { setSound } from './jeu/son.ts';
import { knownTable } from './jeu/tables.ts';
import { TEXTS } from './textes.ts';

type Screen = { at: 'home' } | { at: 'game'; key: number; game: Game; fresh: boolean; touches?: string[]; answer?: Move } | { at: 'end'; game: Game };

/** Test helpers in the address (README.md): ?position=vol  ?vitesse=4  ?graine=123  ?table=vert */
const query = new URLSearchParams(location.search);
const speed = Math.min(20, Math.max(0.25, Number(query.get('vitesse')) || 1));
const seedText = query.get('graine');
const seed = seedText !== null && Number.isFinite(Number(seedText)) ? Number(seedText) >>> 0 : undefined;

function firstScreen(settings: Settings): Screen {
  const p = loadPosition(query.get('position') ?? '');
  // Closed between the last card and the score: the score comes first.
  if (!p) return home();
  const level = settings.level === 'rookie' ? 'regular' : settings.level;
  return { at: 'game', key: 0, game: restore({ v: 1, players: 2, teams: [0, 1], seed: seed ?? 1, seat: 0, level, preset: 'khasino', deck: [], moves: [] }, p.s), fresh: false, touches: p.touches, answer: p.answer };
}

/** The saved game, if it still replays: a rule change may have made one of its moves illegal. */
function savedGame(): Game | null {
  const saved = loadGame();
  if (!saved) return null;
  try {
    const g = restore(saved);
    return begun(g) ? g : null;
  } catch {
    saveGame(null);
    return null;
  }
}

/** The home screen, unless a finished game still has its score to show. */
function home(): Screen {
  const g = savedGame();
  return g?.s.done ? { at: 'end', game: g } : { at: 'home' };
}

export function App() {
  const [settings, setSettings] = useState(() => (query.has('table') ? { ...loadSettings(), table: knownTable(query.get('table')) } : loadSettings()));
  const [screen, setScreen] = useState<Screen>(() => firstScreen(settings));
  const [rules, setRules] = useState(false);
  const t = TEXTS[settings.lang];
  useEffect(() => {
    saveSettings(settings);
    setSound(settings.sound);
    document.documentElement.lang = settings.lang;
  }, [settings]);

  // The colours of the table and of the room around it, down to the phone's own bar.
  useLayoutEffect(() => {
    document.documentElement.dataset.table = settings.table;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--piece').trim());
  }, [settings.table]);

  const saved = useMemo(() => (screen.at === 'home' ? savedGame() : null), [screen]);
  const goHome = useCallback(() => setScreen(home()), []);
  // Another tab played on: the home screen shows the game as it is now.
  useEffect(() => onOtherTab(() => setScreen((x) => (x.at === 'home' ? home() : x))), []);
  const play = (level: string, seat?: number) => setScreen({ at: 'game', key: Date.now(), game: newGame({ level, preset: settings.preset, seed, seat }), fresh: true });

  return (
    <>
      {screen.at === 'home' && (
        <div inert={rules}>
          <Accueil settings={settings} setSettings={setSettings} record={loadRecord()} saved={saved} onPlay={() => play(settings.level)} onResume={() => saved && setScreen({ at: 'game', key: Date.now(), game: saved, fresh: false })} onRules={() => setRules(true)} />
        </div>
      )}
      {screen.at === 'game' && (
        <Partie key={screen.key} game={screen.game} fresh={screen.fresh} touches={screen.touches} answer={screen.answer} speed={speed} settings={settings} setSettings={setSettings} onHome={goHome} onEnd={(game) => setScreen({ at: 'end', game })} />
      )}
      {screen.at === 'end' && (
        <Fin
          g={screen.game}
          t={t}
          record={loadRecord()}
          onHome={() => setScreen({ at: 'home' })}
          onAgain={(level) => {
            setSettings({ ...settings, level });
            play(level, nextSeat(screen.game));
          }}
        />
      )}
      {rules && (
        <Sheet title={t.rules} t={t} onClose={() => setRules(false)}>
          <Rules t={t} help={settings.help} preset={settings.preset} choose={(preset) => setSettings({ ...settings, preset })} />
        </Sheet>
      )}
      <div className="tourne">
        <Icon name="phone" />
        <p>{t.turnPhone}</p>
      </div>
      <div className="tourne basse">
        <p>{t.widen}</p>
      </div>
    </>
  );
}
