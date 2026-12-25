import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useTransition } from 'react';
import type { Move } from '@kassino/engine';
import { Accueil } from './composants/Accueil.tsx';
import { Dessin, Icon } from './composants/dessins.tsx';
import { MainButton } from './composants/Page.tsx';
import { Rules, Sheet } from './composants/Panneaux.tsx';
import { placeOf, placesOf, type Person, type Place, type Players } from './jeu/convives.ts';
import { levelAt as levelOf, MODES, modeOf, forgetGame, loadGame, loadOpener, loadRecord, loadSettings, loadTurn, modeChosen, onOtherTab, saveGame, saveOpener, saveSettings, saveTurn, type Mode, type Settings } from './jeu/memoire.ts';
import { newGame, nextSeat, openerOf, restore, seatAfter, seated, type Game } from './jeu/partie.ts';
import { loadPosition } from './jeu/positions.ts';
import { warmUp } from './jeu/reseau.ts';
import { setSound } from './jeu/son.ts';
import { knownTable } from './jeu/tables.ts';
import { chargerStyle, styleCourant, useStyle } from './styles/charger.ts';
import { styleConnu, type StyleNom } from './styles/contrat.ts';
import { TEXTS } from './textes.ts';

type Screen = { at: 'home'; /** From a game: the keyboard starts on the button that goes back to it. */ back?: true } | { at: 'game'; key: number; game: Game; fresh: boolean; touches?: string[]; answers?: ((m: Move) => boolean)[] } | { at: 'end'; game: Game };

type Screens = typeof import('./ecrans.ts');
const coming = import('./ecrans.ts');
// Whoever needs it waits for it in the component; a failure is shown there.
coming.catch(() => {});

/** The game screens once they are there; `failed` when the line dropped on the way. */
function useScreens(): Screens | 'failed' | null {
  const [screens, set] = useState<Screens | 'failed' | null>(null);
  useEffect(() => void coming.then(set, () => set('failed')), []);
  return screens;
}

/** Test helpers in the address (README.md): ?position=vol  ?vitesse=4  ?graine=123  ?table=vert  ?style=papier  ?joueurs=3 */
const query = new URLSearchParams(location.search);
/** The look to start with: main.tsx loads it before anything is drawn. */
export const styleVoulu = (): StyleNom => (query.has('style') ? styleConnu(query.get('style')) : loadSettings().style);
const speed = Math.min(20, Math.max(0.25, Number(query.get('vitesse')) || 1));
const seedText = query.get('graine');
const seed = seedText !== null && Number.isFinite(Number(seedText)) ? Number(seedText) >>> 0 : undefined;

const playersAsked = ([2, 3, 4] as Players[]).find((n) => String(n) === query.get('joueurs'));

function firstScreen(settings: Settings): Screen {
  const p = loadPosition(query.get('position') ?? '');
  // Closed between the last card and the score: the score comes first.
  if (!p) return home();
  const levels = p.levels ?? ['', settings.level === 'rookie' ? 'regular' : settings.level];
  const players = levels.length as Players;
  return { at: 'game', key: 0, game: restore({ v: 1, players, teams: p.s.teams ?? [0, 1], seed: seed ?? 1, seat: 0, levels, preset: p.s.rules.preset === 'pagat' ? 'pagat' : 'khasino', deck: [], moves: [], ...(p.people && { people: p.people }) }, p.s), fresh: false, touches: p.touches, answers: p.answers };
}

/** The game kept for this way of playing, if it still replays: a rule change may have made one of its moves illegal. */
function savedGame(mode: Mode): Game | null {
  const saved = loadGame(mode);
  if (!saved) return null;
  try {
    const g = restore(saved);
    return g;
  } catch {
    forgetGame(mode);
    return null;
  }
}

/** The home screen, unless a finished game still has its score to show. */
function home(): Screen {
  const g = MODES.map(savedGame).find((x) => x?.s.done);
  return g ? { at: 'end', game: g } : { at: 'home' };
}

export function App() {
  const [settings, setSettings] = useState(() => ({ ...loadSettings(), ...(query.has('table') && { table: knownTable(query.get('table')) }), style: styleVoulu(), ...(playersAsked && { players: playersAsked, here: false }) }));
  const [screen, setScreen] = useState<Screen>(() => firstScreen(settings));
  /** The table is drawn in several steps while the home screen still answers. A second touch meanwhile opens nothing else. */
  const [opening, openGame] = useTransition();
  const [rules, setRules] = useState(false);
  const screens = useScreens();
  const style = useStyle();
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
  }, [settings.table, style]);

  // Another look is downloaded, then everything changes at once: the game and the move being prepared stay as they are.
  // When it does not come, the look in use stays, and the page says so. At the start too: the one kept on this device
  // stays the person's choice, for next time, while another is on screen.
  const [missing, setMissing] = useState<StyleNom | null>(() => (settings.style === styleCourant().nom ? null : settings.style));
  const [asked, setAsked] = useState<StyleNom | null>(null);
  const pickStyle = (wanted: StyleNom) => {
    setAsked(wanted);
    void chargerStyle(wanted).then((there) => {
      setAsked((x) => (x === wanted ? null : x));
      if (styleCourant().nom === wanted) {
        setSettings((x) => ({ ...x, style: wanted }));
        setMissing(null);
      } else if (!there) setMissing(wanted);
    });
  };
  // What the screens show and change: the look on the page, or the one on its way, and never the kept one instead.
  const shown = useMemo(() => ({ ...settings, style: asked ?? style.nom }), [settings, asked, style]);
  const change = (next: Settings) => {
    if (next.style !== shown.style) pickStyle(next.style);
    setSettings((x) => ({ ...next, style: x.style }));
  };
  useEffect(() => {
    if (!missing) return;
    const gone = setTimeout(() => setMissing(null), 6000);
    return () => clearTimeout(gone);
  }, [missing]);

  const mode = modeChosen(settings);
  const saved = useMemo(() => (screen.at === 'home' ? savedGame(mode) : null), [screen, mode]);
  /** Who the home screen shows for the next game: the same people until another screen is there. */
  const turn = useMemo(() => loadTurn(), [screen]);
  const showEnd = useCallback((game: Game) => setScreen({ at: 'end', game }), []);
  const goHome = useCallback(() => setScreen(() => ({ ...home(), back: true }) as Screen), []);
  // Another tab played on: the home screen shows the game as it is now.
  useEffect(() => onOtherTab(null, () => setScreen((x) => (x.at === 'home' ? home() : x))), []);
  const levelAt = (p: Place) => levelOf(settings, p);
  const sit = (game: Game, fresh: boolean) => openGame(() => setScreen({ at: 'game', key: Date.now(), game, fresh }));
  // Kept from the deal: whoever closes before their first move finds the same hand again.
  const deal = (game: Game) => {
    if (opening) return;
    saveGame(game.saved);
    if (game.saved.players === 2) saveOpener(modeOf(game.saved), openerOf(game.saved));
    sit(game, true);
  };
  const play = (level: string | ((p: Place) => string), players: Players, who: number, seat?: number) => deal(newGame({ level, players, turn: who, preset: settings.preset, seed, seat: players === 2 ? seatAfter(loadOpener('2')) : seat }));
  // Others of the same levels come next time.
  const playNew = () => {
    if (opening) return;
    saveTurn(turn + 1);
    play(levelAt, settings.players, turn);
  };
  // A network takes seconds to load on a slow line: it starts as soon as the character sits down.
  const playHere = (people: Person[]) => deal(newGame({ level: '', preset: settings.preset, seed, seat: 0, people: seated(people, loadOpener('ici')) }));
  const waiting = saved ? [...new Set(saved.saved.levels)].join() : '';
  const chosen = [...new Set(placesOf(settings.players).slice(1).map(levelAt))].join();
  useEffect(() => {
    if (screen.at !== 'home') return;
    if (saved) for (const l of waiting.split(',').filter(Boolean)) warmUp(l, saved.saved.players, saved.saved.preset);
    if (!settings.here) for (const l of chosen.split(',')) warmUp(l, settings.players, settings.preset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen.at, waiting, chosen, settings.players, settings.here, settings.preset]);

  const ready = screens === 'failed' ? null : screens;
  return (
    <>
      <Dessin html={style.visages()} />
      {screen.at === 'home' && (
        <div inert={rules}>
          <Accueil back={screen.back} settings={shown} setSettings={change} record={loadRecord()} turn={turn} saved={saved} speed={speed} onPlay={() => (settings.here ? playHere(settings.people.map((name, i) => ({ n: (i + 1) as 1 | 2, name: name.trim(), ...(settings.heads[i] && { head: settings.heads[i] }) }))) : playNew())} onResume={() => saved && !opening && sit(saved, false)} onRules={() => setRules(true)} />
        </div>
      )}
      {screen.at !== 'home' && (!screens || screens === 'failed') && (
        <div className="attente">
          <p role="status">{screens ? t.screensFailed : t.screensComing}</p>
          {screens && (
            <MainButton onClick={() => location.reload()}>{t.tryAgain}</MainButton>
          )}
        </div>
      )}
      {ready && screen.at === 'game' && screen.game.saved.people && (
        <ready.Duo key={screen.key} game={screen.game} fresh={screen.fresh} speed={speed} settings={shown} setSettings={change} onHome={goHome} onEnd={showEnd} />
      )}
      {ready && screen.at === 'game' && !screen.game.saved.people && (
        <ready.Partie key={screen.key} game={screen.game} fresh={screen.fresh} touches={screen.touches} answers={screen.answers} speed={speed} settings={shown} setSettings={change} onHome={goHome} onEnd={showEnd} />
      )}
      {ready && screen.at === 'end' && (
        <ready.Fin
          g={screen.game}
          t={t}
          table={settings.table}
          speed={speed}
          record={loadRecord()}
          onHome={() => setScreen({ at: 'home' })}
          onAgain={(level) => {
            if (screen.game.saved.people) return playHere(screen.game.saved.people);
            const { players, seat, levels, turn: who = 0 } = screen.game.saved;
            if (level) setSettings({ ...settings, level });
            // The same people keep their places around the person, whoever leads.
            play(level ?? ((p) => levels.find((_, x) => x !== seat && placeOf(x, seat, players) === p) ?? ''), players, who, nextSeat(screen.game));
          }}
        />
      )}
      {rules && (
        <Sheet title={t.rules} kind="regles" t={t} onClose={() => setRules(false)}>
          <Rules t={t} help={settings.help} preset={settings.preset} players={settings.here ? 2 : settings.players} choose={(preset) => setSettings({ ...settings, preset })} />
        </Sheet>
      )}
      <p className="avis" role="alert">{missing && t.styleFailed(t.styles[missing])}</p>
      <div className="tourne">
        <Icon name="phone" />
        <p>{t.turnPhone}</p>
      </div>
    </>
  );
}
