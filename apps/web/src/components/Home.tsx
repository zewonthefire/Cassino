import { useState } from 'react';
import { LEVELS, levelsFor, type Level } from '@kassino/bots';
import { useI18n, type Lang } from '../i18n.ts';
import { levelOf, playersOf, type GameConfig } from '../game/useGame.ts';
import { Card } from './Card.tsx';

interface Props {
  cfg: GameConfig;
  setCfg: (c: GameConfig) => void;
  fourColours: boolean;
  setFourColours: (v: boolean) => void;
  onPlay: () => void;
  onRules: () => void;
}

/** A row of choices shown as big tappable chips, with the chosen one's explanation below. */
function Chips<T extends string | number>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: { value: T; label: React.ReactNode; hint?: string }[];
  onChange: (v: T) => void;
}) {
  const hint = options.find((o) => o.value === value)?.hint;
  return (
    <>
      <div className="picks" role="radiogroup" aria-label={name}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={`pick ${o.value === value ? 'on' : ''}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="pick-hint">{hint}</p>}
    </>
  );
}

export function Home({ cfg, setCfg, fourColours, setFourColours, onPlay, onRules }: Props) {
  const { lang, t, setLang } = useI18n();
  const [more, setMore] = useState(false);
  const help = cfg.help !== false;
  const players = cfg.mode === 'local' ? 'local' : String(cfg.players ?? 2);
  // Master is only offered where it has a network. Elsewhere Sharp stands in, and the choice comes back with the mode.
  const level = levelOf(cfg);
  const seat = (n: number) => `${n === 2 ? '👤' : n === 3 ? '👥' : '🤝'} ${n}`;
  return (
    <div className="page home">
      <div className="hero">
        <div className="hero-cards" aria-hidden="true">
          <Card id={29} still />
          <Card id={0} still />
          <Card id={1} still />
        </div>
        <h1>{t.appName}</h1>
        <p>{t.tagline}</p>
      </div>

      <section className="panel">
        <h2>{t.players}</h2>
        <Chips
          name={t.players}
          value={players}
          options={[
            { value: '2', label: seat(2), hint: `${t.playersOpt(2)}. ${t.playersHint(2)}` },
            { value: '3', label: seat(3), hint: `${t.playersOpt(3)}. ${t.playersHint(3)}` },
            { value: '4', label: seat(4), hint: `${t.playersOpt(4)}. ${t.playersHint(4)}` },
            { value: 'local', label: '📱 2', hint: t.modeLocal },
          ]}
          onChange={(v) => (v === 'local' ? setCfg({ ...cfg, mode: 'local' }) : setCfg({ ...cfg, mode: 'solo', players: Number(v) as 2 | 3 | 4 }))}
        />
      </section>

      {cfg.mode === 'solo' && (
        <section className="panel">
          <h2>{t.levelTitle}</h2>
          <Chips
            name={t.levelTitle}
            value={level}
            options={levelsFor(playersOf(cfg), cfg.preset).map((l: Level) => ({
              value: l,
              label: `${l === 'deep' ? '🧪' : '★'.repeat(LEVELS.indexOf(l) + 1)} ${t.levels[l]}`,
              hint: level === cfg.level ? t.levelHints[l] : t.masterMissing,
            }))}
            onChange={(v) => setCfg({ ...cfg, level: v })}
          />
        </section>
      )}

      <section className="panel">
        <button type="button" className={`toggle-row ${help ? 'on' : ''}`} onClick={() => setCfg({ ...cfg, help: !help, aids: undefined })} aria-pressed={help}>
          <span className="switch" aria-hidden="true" />
          <span>
            <b>💡 {help ? t.helpOn : t.helpOff}</b>
            <small>{t.helpHint}</small>
          </span>
        </button>
        <button type="button" className={`toggle-row ${cfg.sound ? 'on' : ''}`} onClick={() => setCfg({ ...cfg, sound: !cfg.sound })} aria-pressed={!!cfg.sound}>
          <span className="switch" aria-hidden="true" />
          <span>
            <b>{cfg.sound ? `🔊 ${t.soundOn}` : `🔇 ${t.soundOff}`}</b>
          </span>
        </button>
      </section>

      <button type="button" className="ghost more" onClick={() => setMore((v) => !v)} aria-expanded={more}>
        {more ? '▾' : '▸'} {t.opts}
      </button>
      {more && (
        <section className="panel">
          <h2>{t.rulesTitle}</h2>
          <Chips
            name={t.preset}
            value={cfg.preset}
            options={[
              { value: 'khasino', label: t.presetMain, hint: t.presetKhasinoHint },
              { value: 'pagat', label: 'Pagat', hint: t.presetPagatHint },
            ]}
            onChange={(v) => setCfg({ ...cfg, preset: v })}
          />
          <h2>{t.language}</h2>
          <Chips
            name={t.language}
            value={lang}
            options={[
              { value: 'fr' as Lang, label: 'Français' },
              { value: 'en' as Lang, label: 'English' },
            ]}
            onChange={(v) => setLang(v)}
          />
          <button type="button" className={`toggle-row ${fourColours ? 'on' : ''}`} onClick={() => setFourColours(!fourColours)} aria-pressed={fourColours}>
            <span className="switch" aria-hidden="true" />
            <span>
              <b>🎨 {t.fourColours}</b>
            </span>
          </button>
          <p className="muted small">{t.fairPlay}</p>
        </section>
      )}

      <div className="play-bar">
        <button type="button" className="ghost" onClick={onRules}>
          📖 {t.rules}
        </button>
        <button type="button" className="primary big" onClick={onPlay}>
          {t.play}
          <small>{cfg.mode === 'local' ? t.localShort : t.startHint(cfg.players ?? 2, t.levels[level])}</small>
        </button>
      </div>
    </div>
  );
}
