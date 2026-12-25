// The top of the game: the menu, the scores, the lamp that gives the hint.
import { useLayoutEffect, useRef } from 'react';
import type { Table } from '../jeu/convives.ts';
import { agrandi, mesurer, tenir } from '../jeu/ajuster.ts';
import { besideCase, forme, type Geometrie } from '../jeu/plan.ts';
import { useStyle } from '../styles/charger.ts';
import type { Camp, Cle } from '../styles/contrat.ts';
import type { Texts } from '../textes.ts';
import { Dessin, Icon } from './dessins.tsx';

/** One token: a side with four players, a person with two or three. */
export interface Score {
  key: string;
  cle: Cle;
  camp: Camp;
  name: string;
  points: number;
  /** The seats it counts for. */
  seats: number[];
}
/** Points that just changed side: "★ +2" on one token, "★ −1" on another. */
export interface Points {
  key: string;
  n: number;
  id: string;
}

export function scoresOf(seats: Table, points: (seat: number) => number, t: Texts): Score[] {
  const { me, players, partner, guests } = seats;
  if (partner !== null) {
    const them = guests.flatMap((g, seat) => (g && seat !== partner ? [seat] : []));
    return [
      { key: 'nous', cle: 'moi', camp: 'nous', name: t.us, points: points(me), seats: [me, partner] },
      { key: 'eux', cle: 'malice', camp: 'eux', name: t.them, points: points(them[0]), seats: them },
    ];
  }
  // You, then the others in the order of play.
  return Array.from({ length: players }, (_, i) => (me + i) % players).map((seat) => ({ key: `${seat}`, cle: guests[seat]?.cle ?? 'moi', camp: seat === me ? 'nous' : 'eux', name: guests[seat]?.name[t.lang] ?? t.seats.moi, points: points(seat), seats: [seat] }));
}

export interface HautProps {
  g: Geometrie;
  t: Texts;
  help: boolean;
  /** The hint can be asked. */
  mine: boolean;
  /** The hint was just given: the lamp shines. */
  hinted: boolean;
  /** Where the lamp leans, in degrees: to whoever plays. */
  lean: number;
  scores: Score[];
  points: Points[];
  /** The person's own move: it stays longer. */
  own: boolean;
  onMenu: () => void;
  onHint: () => void;
}

export function Haut({ g, t, help, mine, hinted, lean, scores, points, own, onMenu, onHint }: HautProps) {
  const style = useStyle();
  const { LAMPE, jeton, etoiles } = style;
  const names = scores.map((x) => x.name).join('/');
  const row = useRef<HTMLDivElement>(null);
  const at = useRef<number[]>([]);
  const label = useRef<HTMLSpanElement>(null);
  const put = () =>
    row.current!.querySelectorAll<HTMLElement>('.jeton').forEach((el, i) => {
      const x = at.current[i];
      el.style.transform = forme({ x, y: g.scores.y });
      const gain = row.current!.querySelector<HTMLElement>(`[data-gain="${el.dataset.jeton}"]`);
      if (gain) Object.assign(gain.style, g.scores.court ? { left: `${x + 32}px`, top: `${g.scores.y - 1}px` } : { left: `${x - 2}px`, top: `${g.scores.y + g.scores.gain + 24 * (agrandi() - 1)}px` });
    });
  useLayoutEffect(() => {
    const el = label.current;
    if (!el) return;
    mesurer(0, el, function* () {
      // Beside the case across, the word keeps to its room; enlarged by the phone, it grows upwards.
      const y = g.indice.y + g.indice.h;
      const room = besideCase(g, y - 10, y + 20) ? g.W - g.etuis.face.x - g.etui.w - 6 : Infinity;
      el.classList.remove('serre');
      yield* tenir(el, g.petit, g.petit, () => el.offsetWidth <= room);
      yield;
      if (el.offsetWidth > room) {
        yield;
        el.classList.add('serre');
        yield;
      }
      const x = Math.max(0, Math.min(g.indice.x + g.indice.w / 2 - el.offsetWidth / 2, g.W - el.offsetWidth - (el.offsetWidth > room ? 1 : 4)));
      yield;
      const top = y - g.L(4, 2) - 32 * (agrandi() - 1);
      Object.assign(el.dataset, { bord: `${x}`, haut: `${top}` });
      el.style.transform = forme({ x, y: top });
    });
  }, [g, t, help, style]);
  // A long name moves the next token away: two names never cover each other. They share a size: the one that lets the last
  // of them stop before the head across, or before the word under the lamp.
  useLayoutEffect(() => mesurer(1, row.current!, function* () {
    const all = [...row.current!.querySelectorAll<HTMLElement>('.jeton')];
    const words = all.map((el) => el.querySelector<HTMLElement>('.qui')!);
    const end = Math.min(g.scores.max, g.grand || !label.current ? g.W : Number(label.current.dataset.bord) - 2);
    const x: number[] = (at.current = []);
    const spread = () => {
      words.forEach((name, i) => (x[i] = i ? x[i - 1] + Math.max(g.scores.pas, (words[i - 1].offsetWidth + name.offsetWidth) / 2 + 3) : g.scores.x));
      return x[x.length - 1] + 24 + words[words.length - 1].offsetWidth / 2 <= end;
    };
    yield* tenir(row.current!, g.n === 2 ? g.L(14, 14, 18) : g.L(15, 15, 18), g.petit, spread);
    yield;
    spread();
    yield;
    put();
  }), [g, t, help, style, names]);
  // Points gained replace a token by a new one, that beats: same place.
  useLayoutEffect(() => void (at.current.length && put()), [g, t, help, style, names, points]);
  return (
    <header>
      <button type="button" className="rond menu" style={{ transform: forme(g.menu) }} onClick={onMenu} aria-label={t.menu}>
        <Icon name="menu" />
      </button>
      <div className="scores" ref={row} role="group" aria-label={t.scores}>
        {scores.map((x) => (
          <div key={x.key + (points.find((p) => p.key === x.key)?.id ?? '')} data-jeton={x.key} className={`jeton de-${x.cle}${points.some((p) => p.key === x.key) ? ' bat' : ''}`} role="img" aria-label={t.says(x.name, t.points(x.points))}>
            <Dessin html={jeton(x.camp)} />
            <b className="chiffre">{x.points}</b>
            <Dessin html={etoiles(1)} />
            <span className="qui">{x.name}</span>
          </div>
        ))}
        {points.map((x) => (
          <span key={x.id + x.key} className={`gain de-${scores.find((s) => s.key === x.key)?.cle}${own ? '' : ' sien'}${g.scores.court ? ' court' : ''}`} data-gain={x.key} aria-hidden="true">
            <Dessin html={etoiles(1)} />
            {x.n > 0 ? '+' : '−'}
            {Math.abs(x.n)}
          </span>
        ))}
      </div>
      {help && (
        <button type="button" className={`lampe${hinted ? ' vive' : ''}`} style={{ width: g.indice.w, height: g.indice.h, transform: `${forme(g.indice)} rotate(${lean}deg)` }} onClick={onHint} aria-label={t.hint} aria-disabled={!mine}>
          <Dessin html={LAMPE} />
        </button>
      )}
      {help ? <span className="nom-lampe" ref={label} aria-hidden="true">{t.hint}</span> : <span className="lampe coupee" style={{ width: g.indice.w, height: g.indice.h, transform: `${forme(g.indice)} rotate(${lean}deg)` }} aria-hidden="true"><Dessin html={LAMPE} /></span>}
    </header>
  );
}
