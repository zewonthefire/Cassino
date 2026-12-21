import { LEVELS, type Level } from '@kassino/bots';
import { useI18n, type Lang } from '../i18n.ts';
import type { GameConfig, Mode } from '../game/useGame.ts';

interface Props {
  cfg: GameConfig;
  setCfg: (c: GameConfig) => void;
  fourColours: boolean;
  setFourColours: (v: boolean) => void;
  onPlay: () => void;
  onRules: () => void;
}

export function Home({ cfg, setCfg, fourColours, setFourColours, onPlay, onRules }: Props) {
  const { lang, t, setLang } = useI18n();
  return (
    <div className="page home">
      <div className="hero">
        <h1>{t.appName}</h1>
        <p>{t.tagline}</p>
      </div>

      <fieldset>
        <legend>{t.mode}</legend>
        {(['solo', 'local'] as Mode[]).map((m) => (
          <label key={m} className="choice">
            <input type="radio" name="mode" checked={cfg.mode === m} onChange={() => setCfg({ ...cfg, mode: m })} />
            <span>{m === 'solo' ? t.modeSolo : t.modeLocal}</span>
          </label>
        ))}
      </fieldset>

      {cfg.mode === 'solo' && (
        <fieldset>
          <legend>{t.players}</legend>
          {([2, 3, 4] as const).map((n) => (
            <label key={n} className="choice">
              <input type="radio" name="players" checked={(cfg.players ?? 2) === n} onChange={() => setCfg({ ...cfg, players: n })} />
              <span>
                <b>{t.playersOpt(n)}</b>
                <small>{t.playersHint(n)}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {cfg.mode === 'solo' && (
        <fieldset>
          <legend>{t.opponent}</legend>
          {LEVELS.map((l: Level) => (
            <label key={l} className="choice">
              <input type="radio" name="level" checked={cfg.level === l} onChange={() => setCfg({ ...cfg, level: l })} />
              <span>
                <b>{t.levels[l]}</b>
                <small>{t.levelHints[l]}</small>
              </span>
            </label>
          ))}
          <p className="muted small">{t.fairPlay}</p>
        </fieldset>
      )}

      <fieldset>
        <legend>{t.preset}</legend>
        {(['khasino', 'pagat'] as const).map((p) => (
          <label key={p} className="choice">
            <input type="radio" name="preset" checked={cfg.preset === p} onChange={() => setCfg({ ...cfg, preset: p })} />
            <span>
              <b>{p === 'khasino' ? t.presetKhasino : t.presetPagat}</b>
              <small>{p === 'khasino' ? t.presetKhasinoHint : t.presetPagatHint}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="row">
        <legend>{t.settings}</legend>
        <label>
          {t.language}{' '}
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="choice">
          <input type="checkbox" checked={!!cfg.aids} onChange={(e) => setCfg({ ...cfg, aids: e.target.checked })} />
          <span>
            <b>{t.aids}</b>
            <small>{t.aidsHint}</small>
          </span>
        </label>
        <label>
          <input type="checkbox" checked={fourColours} onChange={(e) => setFourColours(e.target.checked)} /> {t.fourColours}
        </label>
      </fieldset>

      <div className="actions">
        <button type="button" className="primary big" onClick={onPlay}>
          {t.play}
        </button>
        <button type="button" className="ghost" onClick={onRules}>
          {t.rules}
        </button>
      </div>
    </div>
  );
}
