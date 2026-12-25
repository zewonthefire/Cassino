import { LEVELS, levelsFor, needsNet, type Level } from '@kassino/bots';
import type { Preset } from '@kassino/engine';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFit } from '../jeu/ajuster.ts';
import { guestsAt, personAt, personGuest, sameNames, seatAt, tableOf, type Guest, type Place, type Players } from '../jeu/convives.ts';
import { canSave, cleanName, levelAt as levelOf, recordKey, type Record2, type Settings } from '../jeu/memoire.ts';
import { rivals, sideOf, type Game } from '../jeu/partie.ts';
import { linesOf, peopleOf, personaOf } from '../jeu/personnages.ts';
import { useLoad } from '../jeu/reseau.ts';
import { TEXTS, type Names, type Texts } from '../textes.ts';
import { Icon, Medal, Rich, cleOf } from './dessins.tsx';
import { MainButton, Scene, Segments, SureButton, Switch, arrows, pageIn, useRoom, type Around } from './Page.tsx';
import { StylePicker, TablePicker } from './Tapis.tsx';

/** The characters, one per level of the bots' package, three on a row; two, once a name does not hold any more. */
function Picker({ preset, players, level, onPick, record, t }: { preset: Preset; players: Players; level: string; onPick: (l: string) => void; record: Record2; t: Texts }) {
  const levels: string[] = levelsFor(players, preset);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const again = () => {
      const all = box.current!;
      all.classList.remove('par-deux');
      all.classList.toggle('par-deux', [...all.children].some((b) => b.querySelector<HTMLElement>('.medaille')!.offsetWidth + b.querySelector<HTMLElement>(':scope > span:last-child')!.scrollWidth + 12 > b.clientWidth));
    };
    again();
    document.fonts.addEventListener('loadingdone', again);
    window.addEventListener('resize', again);
    return () => {
      document.fonts.removeEventListener('loadingdone', again);
      window.removeEventListener('resize', again);
    };
  });
  return (
    <div className="niveaux" role="radiogroup" aria-label={t.opponent} ref={box} onKeyDown={arrows}>
      {levels.map((l) => {
        const p = personaOf(l);
        const r = record[recordKey(2, () => l)];
        return (
          <button type="button" key={l} role="radio" aria-checked={l === level} tabIndex={l === level ? 0 : -1} className={`de-${cleOf(l)}`} data-niveau={l} onClick={() => onPick(l)} aria-label={`${p.level[t.lang]} : ${peopleOf(l).map((x) => x[t.lang]).join(', ')}${players > 2 ? '' : `, ${r ? t.record(r.won, r.played) : t.never}`}`}>
            <Medal cle={cleOf(l)} t={t} />
            <span>{(p.short ?? p.level)[t.lang]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Two people on one phone: a face each, and a name if they like. */
function People({ settings, setSettings, t }: { settings: Settings; setSettings: (s: Settings) => void; t: Texts }) {
  return (
    <section className="fiche prenoms">
      <h2>{t.pair.title}</h2>
      <p>{t.pair.about}</p>
      {([1, 2] as const).map((n) => {
        const g = personGuest({ n, name: settings.people[n - 1], head: settings.heads[n - 1] });
        // One face after the other, back to the plain token; never the one the other person has.
        const heads = ['', ...LEVELS].filter((x) => !x || x !== settings.heads[2 - n]);
        const next = heads[(heads.indexOf(settings.heads[n - 1]) + 1) % heads.length];
        const set = (name: string) => setSettings({ ...settings, people: settings.people.map((x, i) => (i === n - 1 ? name : x)) as [string, string] });
        return (
          <div className={`personne de-${g.cle}`} key={n}>
            <button type="button" className="tete" onClick={() => setSettings({ ...settings, heads: settings.heads.map((x, i) => (i === n - 1 ? next : x)) as [string, string] })} aria-label={t.pair.head(g.name[t.lang], settings.heads[n - 1] ? personaOf(settings.heads[n - 1]).name[t.lang] : null)}>
              <Medal cle={g.cle} initiale={g.initiale} t={t} />
            </button>
            <input type="text" value={settings.people[n - 1]} placeholder={t.pair.name(n)} aria-label={t.pair.name(n)} maxLength={12} autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" onChange={(e) => set(cleanName(e.target.value))} onBlur={(e) => set(cleanName(e.target.value).trim())} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          </div>
        );
      })}
      {twins(settings) && <p className="memes" role="alert">{t.sameNames}</p>}
    </section>
  );
}

/** « Passe le téléphone à Ana »: to which of the two? */
const twins = (x: Settings) => x.here && sameNames({ n: 1, name: x.people[0].trim() }, { n: 2, name: x.people[1].trim() });

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  record: Record2;
  /** Which of the three people of each level come to the next game: see guestsAt. */
  turn: number;
  saved: Game | null;
  speed: number;
  onPlay: () => void;
  onResume: () => void;
  onRules: () => void;
  /** Just left a game: the keyboard's focus goes to « Reprendre ». */
  back?: boolean;
}

export function Accueil({ back, settings, setSettings, record, turn, saved, speed, onPlay, onResume, onRules }: Props) {
  const root = useRef<HTMLElement>(null);
  const room = useRoom();
  useFit(root);
  useEffect(() => {
    if (back) root.current!.querySelector<HTMLElement>('.principal')?.focus({ preventScroll: true });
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
  const guests = guestsAt(players, levelAt, turn);
  const chosen = guests.find((g) => g.place === at)!;
  const p = personaOf(chosen.level);
  const kept = saved ? tableOf(saved.saved) : null;
  const seat = saved?.saved.seat ?? 0;
  const names: Names = { me: seat, of: (x) => kept?.guests[x]?.name[lang] ?? '' };
  const two = saved?.saved.people;
  // Two people: whose move it was says nothing to whoever picks the phone up.
  const theirLast = two ? undefined : saved?.log.filter((e) => e.seat !== seat).at(-1);
  const them = saved ? rivals(saved) : [];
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
  const placeName = (g: Guest) => (g.place === 'face' ? t.partner : t.seats[g.place]);
  // Around the small table: the game to resume with one opponent, else who sits down for the next one.
  const around: Around = {};
  if (!round && saved && kept) {
    const g = kept.guests[them[0]]!;
    around.face = { cle: g.cle, initiale: g.initiale, name: g.name[lang], says: theirLast && <Rich text={t.bubble(theirLast.before, theirLast.move, names)} t={t} /> };
  } else
    for (const g of guests)
      around[g.place as 'face'] = {
        cle: g.cle,
        name: g.name[lang],
        under: round && g.place === 'face' ? t.together : undefined,
        away: waited?.place === g.place && load!.state === 'loading',
        ...(round
          ? { pick: { label: `${placeName(g)} : ${g.name[lang]}, ${personaOf(g.level).level[lang]}`, on: g.place === at, choose: () => setSpot(g.place) } }
          : { says: !waited && <Rich text={linesOf(settings.level, lang, 'start')[(score?.played ?? 0) % 3]} t={t} /> }),
      };
  const w = room.grand ? 540 : room.W - 24;
  const h = room.grand ? 360 : Math.min(320, Math.max(150, room.H * (players === 2 ? 0.235 : players === 3 ? 0.26 : 0.28)));
  const never = !Object.keys(record).length && !saved;
  const rename = () => root.current!.querySelectorAll<HTMLInputElement>('.prenoms input')[1].focus();
  const start = () => (twins(settings) ? rename() : onPlay());
  const wait = waited && (load!.state === 'failed' ? t.notArrived(waited.name[lang]) : t.arriving(waited.name[lang], load!.pct));
  return (
    <main ref={root} {...pageIn(room, 'accueil')}>
      <header className="haut-page">
        <h1>Cassino 40</h1>
        <div className="outils">
          <button type="button" className="contour" onClick={onRules}>
            <span>
              {t.rules}
              {settings.preset === 'pagat' && <small>Pagat</small>}
            </span>
          </button>
          <button type="button" className="contour langue" onClick={() => setSettings({ ...settings, lang: lang === 'fr' ? 'en' : 'fr' })} aria-label={t.language} lang={lang === 'fr' ? 'en' : 'fr'}>
            <Icon name="langue" />
            {t.otherLanguageShort}
          </button>
        </div>
      </header>
      <div className="cote-scene">
        {/* Whoever has played once knows what this is. */}
        {(never || !canSave()) && (
          <p className="but">
            {never && <b>{t.subtitle}. </b>}
            {canSave() ? t.goal : t.notKept}
          </p>
        )}
        {!here && <Scene w={w} h={h} text={room.text} around={around} table={settings.table} you={t.seats.moi} label={t.players} />}
        {saved && kept && (
          <section className="fiche reprise">
            <h2>{two ? t.facingPair(personAt(saved.saved, 0).name[lang], personAt(saved.saved, 1).name[lang]) : t.facing(kept.players, them.map(names.of), kept.partner === null ? null : names.of(kept.partner))}</h2>
            <p>{about()}</p>
            {theirLast && !round && (
              <p>
                <Rich text={t.lastMove(t.theirs(theirLast.before, theirLast.move, names)[1])} t={t} />
              </p>
            )}
            <MainButton onClick={onResume}>{canSave() ? t.resume : t.resumeOld}</MainButton>
          </section>
        )}
        {here ? (
          <People settings={settings} setSettings={setSettings} t={t} />
        ) : (
          (!saved || round) && (
            <section className="fiche">
              <h2>
                {chosen.name[lang]}, {p.level[lang].toLowerCase()}
                {round && <small> {placeName(chosen)}</small>}
              </h2>
              <p>{p.about[lang]}</p>
              {score && <p className="bilan">{t.recordAgainst(guests.filter((g) => !round || g.place !== 'face').map((g) => personaOf(g.level).level[lang]), players === 4 ? personaOf(levelAt('face')).level[lang] : null, score.won, score.played)}</p>}
            </section>
          )
        )}
      </div>
      <div className="cote-choix">
        <Segments
          name={t.players}
          className="joueurs"
          all={[[2, t.modes.two], [3, t.modes.three], [4, t.modes.four], ['here', t.modes.here]] as const}
          now={here ? 'here' : players}
          onPick={(x) => setSettings(x === 'here' ? { ...settings, players: 2, here: true } : { ...settings, players: x, here: false })}
        />
        {!here && <Picker preset={settings.preset} players={players} level={chosen.level} onPick={pick} record={record} t={t} />}
        <div className="deux-choix">
          <section>
            <h2>{t.styles.title}</h2>
            <StylePicker now={settings.style} onPick={(style) => setSettings({ ...settings, style })} t={t} />
          </section>
          <section>
            <h2>{t.tables.title}</h2>
            <TablePicker look={settings.table} onPick={(table) => setSettings({ ...settings, table })} t={t} />
          </section>
        </div>
        <Switch name={t.helpDuring} on={settings.help} onChange={() => setSettings({ ...settings, help: !settings.help })} />
      </div>
      <footer>
        {saved ? (
          <SureButton onSure={onPlay} hold={() => twins(settings) && (rename(), true)} small={[t.replaces, wait].filter(Boolean).join(' · ')} ask={t.eraseIt} again={t.eraseAgain} speed={speed}>{here ? t.pair.newGame : t.newGameWith(players, [chosen.name[lang]])}</SureButton>
        ) : (
          <MainButton onClick={start} small={wait} part={waited && load!.state === 'loading' ? load!.pct : undefined}>{t.play}</MainButton>
        )}
      </footer>
    </main>
  );
}
