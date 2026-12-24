// Sheets opened on demand, over the game: menu, journal, rules, card counter. They never push anything.
import { useEffect, useRef, type ReactNode } from 'react';
import { POINTS, RANK, parseCards, unseenCards, type Preset, type State } from '@kassino/engine';
import { canSave, type Settings } from '../jeu/memoire.ts';
import type { Players } from '../jeu/convives.ts';
import type { Game } from '../jeu/partie.ts';
import { isWide } from '../jeu/plan.ts';
import { factsFor } from '../jeu/regles.ts';
import { useLayer } from '../jeu/retour.ts';
import type { Names, Texts } from '../textes.ts';
import { Card, Chip, Icon, Rich } from './dessins.tsx';
import { StylePicker, TablePicker } from './Tapis.tsx';

/** What had the focus before the first of the open sheets: it gets it back when the last one closes. */
let opener: HTMLElement | null = null;

export function Sheet({ title, t, onClose, children }: { title: string; t: Texts; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayer(onClose, true);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    if (from && from !== document.body) opener = from;
    box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    return () => opener?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="voile" onClick={onClose}>
      <div className="feuille" role="dialog" aria-modal="true" aria-label={title} ref={box} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="ico" onClick={onClose} aria-label={t.close}>
            <Icon name="croix" />
          </button>
        </header>
        <div className="contenu">{children}</div>
      </div>
    </div>
  );
}

type Open = 'journal' | 'rules' | 'counter';

export function Menu({ t, settings, setSettings, onOpen, onQuit, kept, preset, counter }: { t: Texts; preset: Preset; /** Not with two people on one phone: in the second deal, what one has not seen is the other's hand. */ counter: boolean; settings: Settings; setSettings: (s: Settings) => void; onOpen: (p: Open) => void; onQuit: () => void; kept: boolean }) {
  const toggle = (label: string, on: boolean, set: () => void) => (
    <button type="button" className="ligne" role="switch" aria-checked={on} onClick={set}>
      <span>{label}</span>
      <b>{on ? t.on : t.off}</b>
    </button>
  );
  return (
    <>
      <StylePicker now={settings.style} onPick={(style) => setSettings({ ...settings, style })} t={t} />
      <TablePicker look={settings.table} onPick={(table) => setSettings({ ...settings, table })} t={t} />
      {toggle(t.help, settings.help, () => setSettings({ ...settings, help: !settings.help }))}
      {toggle(t.sound, settings.sound, () => setSettings({ ...settings, sound: !settings.sound }))}
      <div className="ligne rythme" role="radiogroup" aria-label={t.pace.title}>
        <span>{t.pace.title}</span>
        {(['slow', 'normal', 'fast'] as const).map((x) => (
          <button type="button" key={x} role="radio" aria-checked={settings.pace === x} onClick={() => setSettings({ ...settings, pace: x })}>
            {t.pace[x]}
          </button>
        ))}
      </div>
      <button type="button" className="ligne" onClick={() => setSettings({ ...settings, lang: settings.lang === 'fr' ? 'en' : 'fr' })}>
        <span>{t.language}</span>
        <b>{t.otherLanguage}</b>
      </button>
      <button type="button" className="ligne cahier" onClick={() => onOpen('journal')}>
        <span>{t.journal}</span>
      </button>
      <button type="button" className="ligne" onClick={() => onOpen('rules')}>
        <span>{t.rules}</span>
        {preset === 'pagat' && <b>Pagat</b>}
      </button>
      {settings.help && counter && (
        <button type="button" className="ligne" onClick={() => onOpen('counter')}>
          <span>{t.counter}</span>
        </button>
      )}
      <button type="button" className="ligne quitter" onClick={onQuit}>
        <span>{t.quit}</span>
        <small>{!canSave() ? t.notKept : kept ? t.quitNote : t.quitNothing}</small>
      </button>
    </>
  );
}

/** Every move in one plain sentence, the latest first. `me` -1: two people read it together, both are named. */
export function Journal({ g, me, t, names }: { g: Game; me: number; t: Texts; names: Names }) {
  if (!g.log.length) return <p className="rien">{t.emptyJournal}</p>;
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
    rows.push(
      <li key={i} className={`${e.seat === me ? 'a-moi' : ''}${i === g.log.length - 1 ? ' dernier' : ''}`}>
        {i === g.log.length - 1 && <small>{t.lastOne}</small>}
        <Rich text={(e.seat === me ? t.mine : t.theirs)(e.before, e.move, names)[0]} t={t} />
      </li>,
    );
  });
  return <ol className="journal">{rows.reverse()}</ol>;
}

/** Cards not seen yet, by value; and who already holds the cards that score. */
export function Counter({ s, me, t, names }: { s: State; me: number; t: Texts; names: Names }) {
  const unseen = unseenCards(s, me);
  const won = (seat: number) => s.piles[seat].filter((c) => POINTS[c] > 0);
  return (
    <>
      <p className="note">{t.counterNote}</p>
      <div className="compteur">
        {Array.from({ length: 10 }, (_, r) => (
          <div key={r}>
            <b>{r ? r + 1 : 'A'}</b>
            {unseen
              .filter((c) => RANK[c] === r + 1)
              .map((c) => (
                <Chip key={c} c={c} t={t} />
              ))}
          </div>
        ))}
      </div>
      <h3>{t.won}</h3>
      {s.piles.map((_, i) => (me + i) % s.piles.length).map((seat) => (
        <p className="gagnees" key={seat}>
          <b>{seat === me ? t.yourPile : names.of(seat)}</b>
          {won(seat).map((c) => (
            <Chip key={c} c={c} t={t} />
          ))}
          {!won(seat).length && <span>{t.points(0)}</span>}
        </p>
      ))}
    </>
  );
}

/** The rules drawn: one small picture and a few sentences for each thing a turn can do. How the other set of rules differs comes last; on the home screen, `choose` picks between them there. */
export function Rules({ t, help, preset, players, choose }: { t: Texts; help: boolean; preset: Preset; /** The game in progress, or chosen: its rules come first. */ players: Players; choose?: (p: Preset) => void }) {
  const pic = (text: string) =>
    text.split(' ').map((x, i) => {
      if (/^[A\d]+[SHDC]$/.test(x)) return <Card key={i} c={parseCards(x)[0]} t={t} />;
      // A stolen card says so.
      if (/^[A\d]+[SHDC]\*$/.test(x))
        return (
          <span className="volee" key={i}>
            <Card c={parseCards(x.slice(0, -1))[0]} t={t} />
            <b>{t.stolenTag('').trim()}</b>
          </span>
        );
      if (x[0] === '[') return <span key={i} className={`bloc${x.includes('!') ? ' pris' : ''}`}>{x.replace(/[[\]!]/g, '')}</span>;
      return <i key={i}>{x}</i>;
    });
  const pictures = ['', '9D → 9S , 5H + 4C', '', '3S + 5D → [8]', '[8] + 8H → [8!]', '[7] + 2D → [9]', '9C → 9H , 3H + 6S*', '10D 2S AS'];
  const names: Preset[] = ['khasino', 'pagat'];
  return (
    <div className="regles">
      {t.rulesList(factsFor(preset), players).map((r, i) => (
        <section key={r.title}>
          <h3>{r.title}</h3>
          {pictures[i] && (
            <div className="exemple" aria-hidden="true">
              {pic(pictures[i])}
            </div>
          )}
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
          <p><span className="signe"><span className="langu" /></span>{t.tabs.take}</p>
          <p><span className="signe" />{t.tabs.none}</p>
          <p><span className="signe cible" />{t.tabs.dotted}</p>
          <p><span className="signe dedans" />{t.tabs.inTurn}</p>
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
          <div className="nombre deux" role="radiogroup" aria-label={t.presets.title}>
            {names.map((x) => (
              <button type="button" key={x} role="radio" aria-checked={x === preset} className={x === preset ? 'on' : ''} onClick={() => choose(x)}>
                {t.presets.name[x]}
              </button>
            ))}
          </div>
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
