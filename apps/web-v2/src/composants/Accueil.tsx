import { LEVELS, levelsFor, needsNet, type Level } from '@kassino/bots';
import type { Preset } from '@kassino/engine';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { guestsAt, personAt, personGuest, sameNames, seatAt, tableOf, type Guest, type Place, type Players } from '../jeu/convives.ts';
import { canSave, cleanName, levelAt as levelOf, recordKey, type Record2, type Settings } from '../jeu/memoire.ts';
import { rivals, sideOf, type Game } from '../jeu/partie.ts';
import { linesOf, personaOf } from '../jeu/personnages.ts';
import { useLoad } from '../jeu/reseau.ts';
import { TEXTS, type Names, type Texts } from '../textes.ts';
import { Face, Icon, Rich, cleOf } from './dessins.tsx';
import { TablePicker } from './Tapis.tsx';

/** The characters, one per level of the bots' package. The experimental level stands apart. The record is shown with one opponent only. */
export function Picker({ preset, players, level, onPick, record, t }: { preset: Preset; players: Players; level: string; onPick: (l: string) => void; record: Record2; t: Texts }) {
  const levels: string[] = levelsFor(players, preset);
  const scoreOf = (l: string) => (players === 2 ? record[recordKey(2, () => l)] : undefined);
  const any = levels.some((l) => scoreOf(l));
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
        const r = scoreOf(l);
        return (
          <button type="button" key={l} role="radio" aria-checked={l === level} tabIndex={l === level ? 0 : -1} className={`${l === level ? 'on' : ''}${l === 'deep' ? ' essaie' : ''}`} onClick={() => onPick(l)} onKeyDown={(e) => move(e, i)} aria-label={`${p.name[t.lang]}, ${p.level[t.lang]}${players > 2 ? '' : `, ${r ? t.record(r.won, r.played) : t.never}`}`}>
            <Face cle={cleOf(l)} />
            <span className="n" data-ajuste="niveaux">{(p.short ?? p.level)[t.lang]}</span>
            {any && <span className="b">{r ? `${r.won}/${r.played}` : '–'}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The arrows go around a group of choices, and choose. */
const arrows = (e: React.KeyboardEvent<HTMLElement>) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const to = all[(all.indexOf(e.target as HTMLElement) + step + all.length) % all.length];
  to.click();
  to.focus();
};

/** The table seen from above: touch a place, then choose who sits there. */
function Around({ players, guests, at, onPick, t }: { players: Players; guests: Guest[]; at: Place; onPick: (p: Place) => void; t: Texts }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const j = (i + step + guests.length) % guests.length;
    onPick(guests[j].place);
    (e.currentTarget.parentElement!.querySelectorAll('button')[j] as HTMLElement).focus();
  };
  return (
    <div className={`tablee a${players}`} role="radiogroup" aria-label={t.players}>
      <span className="plateau" />
      {guests.map((g, i) => {
        const where = g.place === 'face' ? t.partner : t.seats[g.place];
        return (
          <button type="button" key={g.place} role="radio" aria-checked={g.place === at} tabIndex={g.place === at ? 0 : -1} className={`siege ${g.place}`} onClick={() => onPick(g.place)} onKeyDown={(e) => move(e, i)} aria-label={`${where} : ${g.name[t.lang]}, ${personaOf(g.level).level[t.lang]}`}>
            <Face cle={g.cle} initiale={g.initiale} />
            <span data-ajuste>{g.name[t.lang]}</span>
            {g.place === 'face' && <span className="avec" data-ajuste>{t.together}</span>}
          </button>
        );
      })}
      <span className="siege moi">{t.seats.moi}</span>
    </div>
  );
}

/** Two people on one phone: a token each, and a name if they like. */
function People({ settings, setSettings, t }: { settings: Settings; setSettings: (s: Settings) => void; t: Texts }) {
  return (
    <div className="prenoms" role="group" aria-labelledby="prenoms">
      <p className="titre" id="prenoms">{t.pair.title}</p>
      {([1, 2] as const).map((n) => {
        const g = personGuest({ n, name: settings.people[n - 1], head: settings.heads[n - 1] });
        // One face after the other, back to the plain token; never the one the other person has.
        const heads = ['', ...LEVELS].filter((x) => !x || x !== settings.heads[2 - n]);
        const next = heads[(heads.indexOf(settings.heads[n - 1]) + 1) % heads.length];
        const set = (name: string) => setSettings({ ...settings, people: settings.people.map((x, i) => (i === n - 1 ? name : x)) as [string, string] });
        return (
          <div className="personne" key={n}>
            <button type="button" onClick={() => setSettings({ ...settings, heads: settings.heads.map((x, i) => (i === n - 1 ? next : x)) as [string, string] })} aria-label={t.pair.head(g.name[t.lang], settings.heads[n - 1] ? personaOf(settings.heads[n - 1]).name[t.lang] : null)}>
              <Face cle={g.cle} initiale={g.initiale} />
            </button>
            <input type="text" value={settings.people[n - 1]} placeholder={t.pair.name(n)} aria-label={t.pair.name(n)} maxLength={12} autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" onChange={(e) => set(cleanName(e.target.value))} onBlur={(e) => set(cleanName(e.target.value).trim())} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          </div>
        );
      })}
      {twins(settings) && <p className="memes" role="alert">{t.sameNames}</p>}
    </div>
  );
}

/** « Passe le téléphone à Ana »: to which of the two? */
const twins = (x: Settings) => x.here && sameNames({ n: 1, name: x.people[0].trim() }, { n: 2, name: x.people[1].trim() });

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  record: Record2;
  saved: Game | null;
  onPlay: () => void;
  onResume: () => void;
  onRules: () => void;
  /** Just left a game: the keyboard's focus goes to « Reprendre ». */
  back?: boolean;
}

export function Accueil({ back, settings, setSettings, record, saved, onPlay, onResume, onRules }: Props) {
  const root = useRef<HTMLElement>(null);
  useFit(root);
  useEffect(() => {
    if (back) root.current!.querySelector<HTMLElement>('.btn.grand')?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const t = TEXTS[settings.lang];
  const lang = settings.lang;
  const { players, here } = settings;
  const round = players > 2;
  // The place whose character is being chosen, with three or four players.
  const [spot, setSpot] = useState<Place>('droite');
  const at: Place = round ? (players === 3 && spot === 'face' ? 'droite' : spot) : 'face';
  const levelAt = (p: Place) => levelOf(settings, p);
  const guests = guestsAt(players, levelAt);
  const chosen = guests.find((g) => g.place === at)!;
  const p = personaOf(chosen.level);
  const kept = saved ? tableOf(saved.saved) : null;
  const seat = saved?.saved.seat ?? 0;
  const names: Names = { me: seat, of: (x) => kept?.guests[x]?.name[lang] ?? '' };
  const two = saved?.saved.people;
  // Two people: whose move it was says nothing to whoever picks the phone up.
  const theirLast = two ? undefined : saved?.log.filter((e) => e.seat !== seat).at(-1);
  const them = saved ? rivals(saved) : [];
  const speaker = theirLast ? kept!.guests[theirLast.seat]! : saved ? kept!.guests[them[0]]! : chosen;
  const score = record[recordKey(players, levelAt)];
  // The strongest levels are downloaded: how far, on the button that starts the game with them.
  const load = useLoad(here ? [] : guests.map((g) => g.level), players, settings.preset);
  const waited = load && load.state !== 'ready' ? guests.find((g) => needsNet(g.level as Level))! : null;
  const pick = (level: string) => setSettings(round ? { ...settings, others: { ...settings.others, [at]: level } } : { ...settings, level });
  const about = () => {
    if (!saved) return '';
    const { s } = saved;
    if (!saved.log.length) return t.justDealt;
    if (two) return t.resumePair(s.deal, personAt(saved.saved, 0).name[lang], s.piles[0].length, personAt(saved.saved, 1).name[lang], s.piles[1].length);
    if (kept!.players === 2) return t.resumeAt(s.deal, s.piles[seat].length, s.piles[them[0]].length);
    if (kept!.players === 4) return t.resumeFour(sideOf(s, seat).cards, sideOf(s, them[0]).cards);
    return t.resumeThree([seat, seatAt('gauche', seat, 3), seatAt('droite', seat, 3)].map((x) => [x === seat ? null : names.of(x), sideOf(s, x).points]));
  };
  return (
    <main ref={root} className={`accueil${saved ? ' reprise' : ''}`} style={{ '--coul': `var(--${speaker.cle.split('-')[0]})` } as CSSProperties}>
      <div className="barre">
        <h1>Cassino 40</h1>
        <button type="button" className="langue" onClick={() => setSettings({ ...settings, lang: lang === 'fr' ? 'en' : 'fr' })} aria-label={t.language} lang={lang === 'fr' ? 'en' : 'fr'}>
          <Icon name="langue" />
          {t.otherLanguage}
        </button>
      </div>
      {/* Whoever comes back to a game knows what this is: the room goes to that game. */}
      {(!saved || !canSave()) && (
        <p className="but">
          <b>{t.subtitle}.</b> {canSave() ? t.goal : t.notKept}
        </p>
      )}
      {here ? (
        <People settings={settings} setSettings={setSettings} t={t} />
      ) : round ? (
        <Around players={players} guests={guests} at={at} onPick={setSpot} t={t} />
      ) : (
        <div className="scene">
          <span className="bord" />
          <Face cle={speaker.cle} initiale={speaker.initiale} />
          {!saved && <p className="bulle"><Rich text={linesOf(settings.level, lang, 'start')[(record[recordKey(2, () => settings.level)]?.played ?? 0) % 3]} t={t} /></p>}
          {saved && theirLast && <p className="bulle"><Rich text={t.bubble(theirLast.before, theirLast.move, names)} t={t} /></p>}
        </div>
      )}
      {saved && kept ? (
        <div className="fiche">
          <h2 data-ajuste>{two ? t.facingPair(personAt(saved.saved, 0).name[lang], personAt(saved.saved, 1).name[lang]) : t.facing(kept.players, them.map(names.of), kept.partner === null ? null : names.of(kept.partner))}</h2>
          <p>{about()}</p>
          {theirLast && !round && !here && (
            <p>
              <Rich text={t.lastMove(t.theirs(theirLast.before, theirLast.move, names)[1])} t={t} />
            </p>
          )}
          <button type="button" className="btn grand" data-ajuste onClick={onResume}>
            {canSave() ? t.resume : t.resumeOld}
          </button>
        </div>
      ) : here ? (
        <div className="fiche">
          <h2>{t.modes.here}</h2>
          <p>{t.pair.about}</p>
        </div>
      ) : (
        <div className="fiche">
          <h2>
            {chosen.name[lang]}, {p.level[lang].toLowerCase()}
          </h2>
          <p>
            {round && <b>{at === 'face' ? t.partner : t.seats[at]}. </b>}
            {p.about[lang]}
          </p>
          {round && score && <p className="bilan">{t.recordAgainst(guests.filter((g) => g.place !== 'face').map((g) => g.name[lang]), players === 4 ? guests.find((g) => g.place === 'face')!.name[lang] : null, score.won, score.played)}</p>}
        </div>
      )}
      {!here && <Picker preset={settings.preset} players={players} level={chosen.level} onPick={pick} record={record} t={t} />}
      <div className="nombre" role="radiogroup" aria-label={t.players} onKeyDown={arrows}>
        {([2, 3, 4] as const).map((n) => (
          <button type="button" key={n} role="radio" aria-checked={!here && n === players} tabIndex={!here && n === players ? 0 : -1} className={!here && n === players ? 'on' : ''} onClick={() => setSettings({ ...settings, players: n, here: false })}>
            <span data-ajuste="joueurs">{n === 2 ? t.modes.two : n === 3 ? t.modes.three : t.modes.four}</span>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={here} tabIndex={here ? 0 : -1} className={here ? 'on' : ''} onClick={() => setSettings({ ...settings, players: 2, here: true })}>
          <span data-ajuste="joueurs">{t.modes.here}</span>
        </button>
      </div>
      <TablePicker look={settings.table} onPick={(table) => setSettings({ ...settings, table })} t={t} />
      <button type="button" data-ajuste className={`btn grand${saved ? ' second' : ''}${waited || saved ? ' charge' : ''}`} onClick={() => (twins(settings) ? root.current!.querySelectorAll<HTMLInputElement>('.prenoms input')[1].focus() : onPlay())}>
        <span>{saved && here ? t.pair.newGame : saved ? t.newGameWith(players, [chosen.name[lang]]) : t.play}</span>
        {(saved || waited) && <small aria-live="off" data-ajuste>{[saved && t.replaces, waited && (load!.state === 'failed' ? t.notArrived(waited.name[lang]) : t.arriving(waited.name[lang], load!.pct))].filter(Boolean).join(' · ')}</small>}
        {waited && load!.state === 'loading' && <i className={load!.pct === null ? 'sans' : ''} style={{ '--part': `${load!.pct ?? 30}%` } as CSSProperties} />}
      </button>
      <div className="duo">
        <button type="button" onClick={onRules}>
          <Icon name="regles" />
          {t.rules}
          {settings.preset === 'pagat' && ' Pagat'}
        </button>
        <button type="button" role="switch" aria-checked={settings.help} onClick={() => setSettings({ ...settings, help: !settings.help })}>
          <Icon name="aide" />
          {settings.help ? t.helpOn : t.helpOff}
        </button>
        {/* The next pace at each press: slow comes first. */}
        <button type="button" onClick={() => setSettings({ ...settings, pace: ({ normal: 'slow', slow: 'fast', fast: 'normal' } as const)[settings.pace] })}>
          <span>{t.pace.title} {t.pace[settings.pace]}</span>
        </button>
      </div>
    </main>
  );
}

