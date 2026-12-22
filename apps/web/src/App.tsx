import { useEffect, useMemo, useState } from 'react';
import { I18n, defaultLang, dictionaries, type Lang } from './i18n.ts';
import { Home } from './components/Home.tsx';
import { Game } from './components/Game.tsx';
import { Rules } from './components/Rules.tsx';
import type { GameConfig } from './game/useGame.ts';

type Screen = 'home' | 'game' | 'rules';

function loadCfg(): GameConfig {
  try {
    const c = JSON.parse(localStorage.getItem('kassino.cfg') ?? '');
    // v2 (2026-12-22): sound is on by default, with the township slap and the cries; earlier saves had it off.
    if (c && c.mode && c.level && c.preset) return { ...c, help: c.help ?? true, sound: c.v === 2 ? !!c.sound : true, v: 2 };
  } catch {
    /* first visit */
  }
  return { mode: 'solo', level: 'casual', preset: 'khasino', help: true, sound: true, v: 2 };
}

export function App() {
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [screen, setScreen] = useState<Screen>('home');
  const [cfg, setCfg] = useState<GameConfig>(loadCfg);
  const [fourColours, setFourColours] = useState(() => localStorage.getItem('kassino.four') === '1');
  const [gameId, setGameId] = useState(0);

  useEffect(() => {
    localStorage.setItem('kassino.lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => localStorage.setItem('kassino.cfg', JSON.stringify(cfg)), [cfg]);
  useEffect(() => localStorage.setItem('kassino.four', fourColours ? '1' : '0'), [fourColours]);

  const i18n = useMemo(() => ({ lang, t: dictionaries[lang], setLang }), [lang]);

  return (
    <I18n.Provider value={i18n}>
      {screen === 'home' && (
        <Home
          cfg={cfg}
          setCfg={setCfg}
          fourColours={fourColours}
          setFourColours={setFourColours}
          onPlay={() => {
            setGameId((n) => n + 1);
            setScreen('game');
          }}
          onRules={() => setScreen('rules')}
        />
      )}
      {screen === 'game' && <Game key={gameId} cfg={cfg} setCfg={setCfg} fourColours={fourColours} setFourColours={setFourColours} onExit={() => setScreen('home')} />}
      {screen === 'rules' && <Rules onBack={() => setScreen('home')} />}
    </I18n.Provider>
  );
}
