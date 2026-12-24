import { levelsFor } from '@kassino/bots';
import type { Preset } from '@kassino/engine';
import { useRef, type CSSProperties } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { canSave, recordKey, type Record2, type Settings } from '../jeu/memoire.ts';
import { rivals, type Game } from '../jeu/partie.ts';
import { linesOf, personaOf } from '../jeu/personnages.ts';
import { TEXTS, type Names, type Texts } from '../textes.ts';
import { Face, Icon, Rich } from './dessins.tsx';
import { TablePicker } from './Tapis.tsx';

/** The opponents, one per level of the bots' package. The experimental level stands apart. */
export function Picker({ preset, level, onPick, record, t }: { preset: Preset; level: string; onPick: (l: string) => void; record: Record2; t: Texts }) {
  const levels: string[] = levelsFor(2, preset);
  const any = levels.some((l) => record[recordKey(l)]);
  const move = (e: React.KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const j = (i + step + levels.length) % levels.length;
    onPick(levels[j]);
    (e.currentTarget.parentElement!.children[j] as HTMLElement).focus();
  };
  return (
    <div className="choix" role="radiogroup" aria-label={t.opponent}>
      {levels.map((l, i) => {
        const p = personaOf(l);
        const r = record[recordKey(l)];
        return (
          <button type="button" key={l} role="radio" aria-checked={l === level} tabIndex={l === level ? 0 : -1} className={`${l === level ? 'on' : ''}${l === 'deep' ? ' essaie' : ''}`} onClick={() => onPick(l)} onKeyDown={(e) => move(e, i)} aria-label={`${p.name[t.lang]}, ${p.level[t.lang]}, ${r ? t.record(r.won, r.played) : t.never}`}>
            <Face level={l} />
            <span className="n" data-ajuste="niveaux">{p.level[t.lang]}</span>
            {any && <span className="b">{r ? `${r.won}/${r.played}` : '–'}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  record: Record2;
  saved: Game | null;
  onPlay: () => void;
  onResume: () => void;
  onRules: () => void;
}

export function Accueil({ settings, setSettings, record, saved, onPlay, onResume, onRules }: Props) {
  const root = useRef<HTMLElement>(null);
  useFit(root);
  const t = TEXTS[settings.lang];
  const lang = settings.lang;
  const p = personaOf(settings.level);
  const facing = saved ? personaOf(saved.saved.level) : null;
  const theirLast = saved?.log.filter((e) => e.seat !== saved.saved.seat).at(-1);
  const face = saved ? saved.saved.level : settings.level;
  const seat = saved?.saved.seat ?? 0;
  const them = saved ? rivals(saved)[0] : 1;
  const names: Names = { me: seat, of: () => (facing ? facing.name[lang] : '') };
  return (
    <main ref={root} className={`accueil${saved ? ' reprise' : ''}`} style={{ '--coul': personaOf(face).colour } as CSSProperties}>
      <div className="barre">
        <h1>Cassino 40</h1>
        <button type="button" className="langue" onClick={() => setSettings({ ...settings, lang: lang === 'fr' ? 'en' : 'fr' })} aria-label={t.language} lang={lang === 'fr' ? 'en' : 'fr'}>
          <Icon name="language" />
          {t.otherLanguage}
        </button>
      </div>
      <p className="but">
        <b>{t.subtitle}.</b> {canSave() ? t.goal : t.notKept}
      </p>
      <div className="scene">
        <span className="bord" />
        <Face level={face} />
        {!saved && <p className="bulle"><Rich text={linesOf(settings.level, lang, 'start')[(record[recordKey(settings.level)]?.played ?? 0) % 3]} t={t} /></p>}
        {saved && theirLast && <p className="bulle"><Rich text={t.bubble(theirLast.before, theirLast.move)} t={t} /></p>}
      </div>
      {saved && facing ? (
        <div className="fiche">
          <h2>{t.facing(facing.name[lang])}</h2>
          <p>{t.resumeAt(saved.s.deal, saved.s.piles[seat].length, saved.s.piles[them].length)}</p>
          {theirLast && (
            <p>
              <Rich text={t.lastMove(t.theirs(theirLast.before, theirLast.move, names)[1])} t={t} />
            </p>
          )}
          <button type="button" className="btn grand" data-ajuste onClick={onResume}>
            {t.resume}
          </button>
        </div>
      ) : (
        <div className="fiche">
          <h2>
            {p.name[lang]}, {p.level[lang].toLowerCase()}
          </h2>
          <p>{p.about[lang]}</p>
        </div>
      )}
      <Picker preset={settings.preset} level={settings.level} onPick={(level) => setSettings({ ...settings, level })} record={record} t={t} />
      <div className="nombre" role="radiogroup" aria-label={t.players}>
        <button type="button" role="radio" aria-checked="true" className="on">
          {t.modes.two}
        </button>
        {[t.modes.three, t.modes.four, t.modes.here].map((x) => (
          <button type="button" key={x} role="radio" aria-checked="false" aria-disabled="true">
            <span data-ajuste="joueurs">{x}</span>
            <small data-ajuste>{t.soon}</small>
          </button>
        ))}
      </div>
      <TablePicker look={settings.table} onPick={(table) => setSettings({ ...settings, table })} t={t} />
      <button type="button" data-ajuste className={`btn grand${saved ? ' second' : ''}`} onClick={onPlay}>
        {saved ? t.newGameWith(p.name[lang]) : t.play}
      </button>
      <div className="duo">
        <button type="button" onClick={onRules}>
          <Icon name="rules" />
          {t.rules}
          {settings.preset === 'pagat' && ' Pagat'}
        </button>
        <button type="button" role="switch" aria-checked={settings.help} onClick={() => setSettings({ ...settings, help: !settings.help })}>
          <Icon name="help" />
          {settings.help ? t.helpOn : t.helpOff}
        </button>
      </div>
    </main>
  );
}

