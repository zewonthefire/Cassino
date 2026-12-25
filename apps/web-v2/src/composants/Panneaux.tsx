// Sheets opened on demand, over the game: menu, journal, rules, card counter, somebody at the table, a build. They never
// push anything. On a phone they rise from the bottom; on a computer they are windows.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { POINTS, RANK, SUIT, parseCards, unseenCards, type Build, type Preset, type State } from '@kassino/engine';
import { canSave, type Pace, type Settings } from '../jeu/memoire.ts';
import { personAt, tableOf, type Players, type Table } from '../jeu/convives.ts';
import { cardsOnly, type Game } from '../jeu/partie.ts';
import { personaOf } from '../jeu/personnages.ts';
import { isWide } from '../jeu/plan.ts';
import { factsFor } from '../jeu/regles.ts';
import { useLayer } from '../jeu/retour.ts';
import { cardsOf } from '../jeu/tour.ts';
import { useStyle } from '../styles/charger.ts';
import type { Camp } from '../styles/contrat.ts';
import { cardAloud, setsOf, type Names, type Texts } from '../textes.ts';
import { Dessin, Icon, Medal, Mini, Rich, Thumb, nomDe } from './dessins.tsx';
import { Segments, Switch, useRoom } from './Page.tsx';
import { campDe, cleDe } from './Sieges.tsx';
import { StylePicker, TablePicker } from './Tapis.tsx';

/** What had the focus before the first of the open sheets: it gets it back when the last one closes. */
let opener: HTMLElement | null = null;
/** Sheets on the page: one that replaces another does not dim the table a second time. */
let shown = 0;

interface SheetProps {
  /** What the window is called, read aloud. */
  title: string;
  /** The same, drawn: a face, a build. */
  head?: ReactNode;
  /** Class of what is inside. */
  kind?: 'menu' | 'journal' | 'compteur' | 'regles' | 'messages' | '';
  t: Texts;
  onClose: () => void;
  /** It only covers your place, from there down (Geometrie.feuille.y): the play area stays in sight. */
  low?: number;
  /** Where the focus goes: its first button that can be used, else the one that closes. */
  focus?: string;
  children: ReactNode;
}
export function Sheet({ title, head, kind = '', t, onClose, low, focus = 'button', children }: SheetProps) {
  const box = useRef<HTMLDivElement>(null);
  const { W, H, z, grand } = useRoom();
  const [after] = useState(() => shown > 0);
  // Read while drawing: once the page behind is `inert`, what opened the sheet has lost the focus already.
  const [from] = useState(() => document.activeElement as HTMLElement | null);
  useLayer(onClose, true);
  useEffect(() => {
    if (from && from !== document.body && !from.closest('.feuille')) opener = from;
    shown++;
    box.current?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    return () => {
      shown--;
      opener?.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const size: CSSProperties = low === undefined ? (grand ? {} : { width: W }) : grand ? { alignSelf: 'start', marginTop: low, maxHeight: H - low - 16 } : { width: W, minHeight: Math.min(H - low, H - 12) };
  return (
    <div className={`voile${after ? ' suite' : ''}`} style={{ zoom: z === 1 ? undefined : z }} onClick={onClose}>
      <div className={`feuille ${kind}${grand ? ' large' : ''}`} style={size} role="dialog" aria-modal="true" aria-label={title} ref={box} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{head ?? title}</h2>
          <button type="button" className="rond fermer" onClick={onClose} aria-label={t.close}>
            <Icon name="croix" />
          </button>
        </header>
        <div className="corps-feuille">{children}</div>
      </div>
    </div>
  );
}

type Open = 'journal' | 'rules' | 'counter';

export function Menu({ t, settings, setSettings, onOpen, onQuit, kept, preset, counter }: { t: Texts; preset: Preset; /** Not with two people on one phone: in the second deal, what one has not seen is the other's hand. */ counter: boolean; settings: Settings; setSettings: (s: Settings) => void; onOpen: (p: Open) => void; onQuit: () => void; kept: boolean }) {
  return (
    <>
      <h3>{t.styles.title}</h3>
      <StylePicker now={settings.style} onPick={(style) => setSettings({ ...settings, style })} t={t} />
      <h3>{t.tables.title}</h3>
      <TablePicker look={settings.table} onPick={(table) => setSettings({ ...settings, table })} t={t} />
      <div className="paire">
        <Switch name={t.help} on={settings.help} onChange={() => setSettings({ ...settings, help: !settings.help })} />
        <Switch name={t.sound} on={settings.sound} onChange={() => setSettings({ ...settings, sound: !settings.sound })} />
      </div>
      <div className="ligne-choix">
        <span>{t.pace.title}</span>
        <Segments name={t.pace.title} all={(['slow', 'normal', 'fast'] as const).map((x) => [x, t.pace[x]] as const)} now={settings.pace} onPick={(pace: Pace) => setSettings({ ...settings, pace })} />
      </div>
      <div className="liens">
        <button type="button" onClick={() => onOpen('journal')}>
          <Icon name="journal" />
          <span>{t.journal}</span>
        </button>
        <button type="button" onClick={() => onOpen('rules')}>
          <Icon name="regles" />
          <span>
            {t.rules}
            {preset === 'pagat' && ' Pagat'}
          </span>
        </button>
        {settings.help && counter && (
          <button type="button" onClick={() => onOpen('counter')}>
            <Icon name="compteur" />
            <span>{t.counterShort}</span>
          </button>
        )}
        <button type="button" className="langue" lang={settings.lang === 'fr' ? 'en' : 'fr'} onClick={() => setSettings({ ...settings, lang: settings.lang === 'fr' ? 'en' : 'fr' })}>
          <Icon name="langue" />
          <span>{t.otherLanguage}</span>
        </button>
      </div>
      <button type="button" className="quitter" onClick={onQuit}>
        <Icon name="quitter" />
        <span>
          {t.quit}
          <small>{!canSave() ? t.notKept : kept ? t.quitNote : t.quitNothing}</small>
        </span>
      </button>
    </>
  );
}

/** Every move in one plain sentence, the latest first. `me` -1: two people read it together, both are named. */
export function Journal({ g, me, t, names }: { g: Game; me: number; t: Texts; names: Names }) {
  if (!g.log.length) return <p className="mention">{t.emptyJournal}</p>;
  const { guests } = tableOf(g.saved);
  const rows: ReactNode[] = [];
  let deal = 0;
  g.log.forEach((e, i) => {
    if (e.before.deal !== deal && g.saved.players === 2) {
      deal = e.before.deal;
      rows.push(
        <li key={`d${deal}`} className="donne">
          {t.deal(deal)}
        </li>,
      );
    }
    const latest = i === g.log.length - 1;
    const guest = e.seat === me ? null : g.saved.people ? personAt(g.saved, e.seat) : guests[e.seat];
    rows.push(
      <li key={i} className={`de-${guest?.cle ?? 'moi'}${latest ? ' dernier' : ''}`} data-dit={latest ? t.lastOne : undefined}>
        <Medal cle={guest?.cle ?? 'moi'} initiale={guest?.initiale} t={t} />
        <span>
          <Rich text={(e.seat === me ? t.mine : t.theirs)(e.before, e.move, names)[0]} t={t} />
        </span>
      </li>,
    );
  });
  return <ol>{rows.reverse()}</ol>;
}

/** Small cards side by side, or the word that says there is none. `played`: the one that took the others. */
const Row = ({ cards, none, played, t }: { cards: number[]; none: string; played?: number; t: Texts }) => (
  <span className="rangee">{cards.length ? cards.map((c) => <Thumb key={c} c={c} t={t} played={c === played} />) : none}</span>
);

/** Cards not seen yet, by value; and who already holds the cards that score. */
export function Counter({ s, me, t, names }: { s: State; me: number; t: Texts; names: Names }) {
  const { enseigne } = useStyle();
  const unseen = new Set(unseenCards(s, me));
  // Black, red, black, red, as in the hand.
  const suits = [0, 1, 3, 2];
  return (
    <>
      <p className="mention">{t.counterNote}</p>
      <ul className="restantes">
        {Array.from({ length: 10 }, (_, r) => {
          const four = suits.map((x) => x * 10 + r);
          const left = four.filter((c) => unseen.has(c));
          return (
            <li key={r}>
              <span className="lu">{`${r ? r + 1 : t.ace} : ${left.length ? left.map((c) => cardAloud(c, t)).join(', ') : t.allSeen}`}</span>
              <b aria-hidden="true">{r ? r + 1 : 'A'}</b>
              <span aria-hidden="true">
                {four.map((c) => (
                  <i key={c} className={`${SUIT[c] === 1 || SUIT[c] === 2 ? 'rouge' : ''}${unseen.has(c) ? '' : ' vue-deja'}`}>
                    <Dessin html={enseigne((['♠', '♥', '♦', '♣'] as const)[SUIT[c]])} />
                  </i>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <h3>{t.won}</h3>
      {s.piles.map((_, i) => (me + i) % s.piles.length).map((seat) => (
        <p className="ligne" key={seat}>
          <span>{seat === me ? t.seats.moi : names.of(seat)}</span>
          <Row cards={s.piles[seat].filter((c) => POINTS[c] > 0)} none={t.card.none} t={t} />
        </p>
      ))}
    </>
  );
}

/** Somebody at the table: how many cards in hand, what they won, their last capture, and whether it is the latest one: what is left on the table at the end would go to them. */
export function PlayerSheet({ g, seat, seats, t, low, onClose }: { g: Game; seat: number; seats: Table; t: Texts; low: number; onClose: () => void }) {
  const { PAQUET, enseigne, etoiles } = useStyle();
  const { s } = g;
  const guest = seats.guests[seat];
  const name = guest?.name[t.lang] ?? t.seats.moi;
  const pile = s.piles[seat];
  const scoring = pile.filter((c) => POINTS[c] > 0);
  const points = scoring.reduce((n, c) => n + POINTS[c], 0);
  const spades = pile.filter((c) => SUIT[c] === 0).length;
  const last = g.log.filter((e) => e.seat === seat && e.move.type === 'capture' && e.before.deal === s.deal).at(-1);
  // What was stolen since is not theirs any more; the card that took the others lies on top of them.
  const taken = last ? cardsOf(last.before, last.move).filter((c) => pile.includes(c)).sort((a, b) => pile.indexOf(a) - pile.indexOf(b)) : [];
  const level = guest && guest.level[0] !== '@' ? personaOf(guest.level).level[t.lang] : '';
  const side = !guest || seats.partner === null ? '' : seat === seats.partner ? t.card.partner : t.card.opponent;
  const figure = (n: number, words: string, drawing: string) => (
    <li>
      <b>{n}</b>
      <Dessin html={drawing} />
      <span>{words}</span>
    </li>
  );
  return (
    <Sheet
      title={name} t={t} low={low} onClose={onClose}
      head={
        <span className={`titre-joueur de-${cleDe(seats, seat)}`}>
          {guest && <Medal cle={guest.cle} initiale={guest.initiale} t={t} />}
          <span>
            {name}
            <small>{[level, side, t.inHand(s.hands[seat].length)].filter(Boolean).join(', ')}</small>
          </span>
        </span>
      }
    >
      <ul className="nombres">
        {figure(pile.length, t.card.cards(pile.length), PAQUET)}
        {figure(spades, t.card.spades(spades), enseigne('♠'))}
        {figure(points, `${t.card.points(points)}${cardsOnly(s) ? ` ${t.ofSeven}` : ''}`, etoiles(1, 'etoile'))}
      </ul>
      <p className="ligne">
        <span>{t.card.scoring}</span>
        <Row cards={scoring} none={t.card.none} t={t} />
      </p>
      <p className="ligne">
        <span>
          {t.card.last}
          {s.lastCapturer === seat && <small>{t.card.latest}</small>}
        </span>
        <Row cards={taken} none={last ? t.card.stolenSince : t.card.none} played={last?.move.card} t={t} />
      </p>
    </Sheet>
  );
}

/** A build: whose it is, what takes it, and its groups one by one. */
export function BuildSheet({ b, seats, t, low, onClose }: { b: Build; seats: Table; t: Texts; low: number; onClose: () => void }) {
  const cle = cleDe(seats, b.owner);
  const camp: Camp = campDe(seats, b.owner);
  const whose = t.card.build(b.value, seats.guests[b.owner]?.name[t.lang] ?? null, b.owner === seats.partner);
  return (
    <Sheet
      title={whose} t={t} low={low} onClose={onClose}
      head={
        <span className={`titre-joueur de-${cle}`}>
          <Mini cle={cle} camp={camp} value={b.value} />
          <span>
            {whose}
            <small>{t.card.takes(b.value, b.sets > 1)}</small>
          </span>
        </span>
      }
    >
      <ul className="groupes">
        {setsOf(b.cards, b.value, [], []).map((set) => (
          <li key={set[0]}>
            {set.map((c) => (
              <Thumb key={c} c={c} t={t} />
            ))}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** One picture for each rule, made of the pieces of the game. "9D!" is the card played, "[N 7: 4H 3C]" a build of ours, "[E …]" of theirs, "[N# …]" locked, "9C*" stolen from a case, "_" an empty place. */
const PICTURES = ['10D 2S AH AS', '9D! → 9S 5C + 4H', '3C! → _', '3C! + 4H → [N7:4H,3C]', '[N#7:4H,3C,7S]', '[E7:5D,2H] + 3C! → [N10:5D,2H,3C]', '9D! → 9S + 9C*', 'AH =1 2S =1 10D =2'];

function Picture({ of, t }: { of: string; t: Texts }) {
  const { construction, etuiDos, etuiDevant, recto } = useStyle();
  const card = (x: string) => parseCards(x)[0];
  return (
    <div className="image-regle" aria-hidden="true">
      {of.split(' ').map((x, i) => {
        if (x === '→') return <em key={i} className="fleche-image" />;
        if (x === '_') return <span key={i} className="place-vide" />;
        if (x === '+' || x[0] === '=') return <em key={i}>{x.replace('=', '= ')}</em>;
        const b = /^\[([NE])(#?)(\d+):(.+)\]$/.exec(x);
        if (b) {
          const [ours, cards] = [b[1] === 'N', b[4].split(',').map(card)];
          const [cle, camp] = ours ? (['moi', 'nous'] as const) : (['virgule', 'eux'] as const);
          return (
            <span key={i} className={`bloc de-${cle}`} style={{ width: 118, height: 58 }}>
              <Dessin html={construction({ perso: cle, camp, valeur: Number(b[3]), cartes: cards.map(nomDe), bloquee: !!b[2] }, { w: 118, h: 58 }, false, t.seats.moi).html} />
            </span>
          );
        }
        if (x.endsWith('*')) {
          const box = { w: 55, h: 61, devant: 34 }; // as on the lowest phone (jeu/plan.ts)
          return (
            <span key={i} className="etui-image de-virgule" style={{ width: box.w, height: box.h }}>
              <Dessin html={etuiDos(box, 'eux')} />
              <Dessin className="carte menue tas" style={{ transform: 'translate(4px, 3px) scale(.56)', clipPath: 'inset(-22px -22px 22px)', '--rang': '47px' } as CSSProperties} html={recto(nomDe(card(x.slice(0, -1))), undefined, undefined, 'menue tas')} />
              <Dessin html={etuiDevant(box, 'eux')} />
            </span>
          );
        }
        return <Thumb key={i} c={card(x.replace('!', ''))} t={t} played={x.endsWith('!')} />;
      })}
    </div>
  );
}

/** The rules drawn: one small picture and a few sentences for each thing a turn can do. How the other set of rules differs comes last; on the home screen, `choose` picks between them there. */
export function Rules({ t, help, preset, players, choose }: { t: Texts; help: boolean; preset: Preset; /** The game in progress, or chosen: its rules come first. */ players: Players; choose?: (p: Preset) => void }) {
  const names: Preset[] = ['khasino', 'pagat'];
  return (
    <div className="liste-regles">
      {t.rulesList(factsFor(preset), players).map((r, i) => (
        <section key={r.title}>
          <h3>{r.title}</h3>
          {PICTURES[i] && <Picture of={PICTURES[i]} t={t} />}
          {r.lines && (
            <ul>
              {r.lines.map((x) => (
                <li key={x}>
                  <Rich text={x} t={t} />
                </li>
              ))}
            </ul>
          )}
          <p>
            <Rich text={r.text} t={t} />
          </p>
        </section>
      ))}
      {help && (
        <section className="signes">
          <h3>{t.tabs.title}</h3>
          <p>
            <Sign mark="languette" />
            {t.tabs.take}
          </p>
          <p>
            <Sign />
            {t.tabs.none}
          </p>
          <p>
            <Sign mark="cible" />
            {t.tabs.dotted}
          </p>
          <p>
            <Sign mark="choix" />
            {t.tabs.inTurn}
          </p>
        </section>
      )}
      {isWide() && (
        <section>
          <h3>{t.keyboard.title}</h3>
          <table className="touches">
            <tbody>
              {t.keyboard.list.map(([keys, what]) => (
                <tr key={what}>
                  <th scope="row">{keys.map((k, i) => <span key={k}>{i > 0 && k === '9' && '– '}<kbd>{k}</kbd></span>)}</th>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="reglage">
        <h3>{t.presets.title}</h3>
        {choose ? (
          <Segments name={t.presets.title} all={names.map((x) => [x, t.presets.name[x]] as const)} now={preset} onPick={choose} />
        ) : (
          <p>
            <b>{t.presets.name[preset]}</b>
          </p>
        )}
        {(choose || preset === 'pagat') && (
          <>
            <p>{t.presets.intro}</p>
            <ul>
              {t.presets.changes(factsFor('pagat')).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

/** What a card says of itself on the table, on a small seven of clubs. */
function Sign({ mark }: { mark?: 'languette' | 'cible' | 'choix' }) {
  const { recto, COCHE } = useStyle();
  return (
    <span className="signe" aria-hidden="true">
      <span className="pose">
        <span className={`languette${mark === 'languette' ? ' active' : ''}`} />
        <Dessin className="flip" html={recto('7♣')} />
        <span className={`cible${mark === 'cible' ? ' active' : ''}`} />
        <span className={`choix${mark === 'choix' ? ' active' : ''}`}>
          <i>
            <Dessin html={COCHE} />
          </i>
        </span>
      </span>
    </span>
  );
}
