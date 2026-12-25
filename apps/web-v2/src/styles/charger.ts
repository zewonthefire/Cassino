// Which look is on screen. Each one is a folder of its own, downloaded only when it is chosen, typeface included
// (test/styles.test.ts checks that nothing else imports them). The page is given its colours by `data-style`.
import { useSyncExternalStore } from 'react';
import { styleConnu, type Style, type StyleNom } from './contrat.ts';

const DOSSIERS: Record<StyleNom, () => Promise<{ default: Style }>> = {
  lampe: () => import('./lampe/index.ts'),
  dimanche: () => import('./dimanche/index.ts'),
  papier: () => import('./papier/index.ts'),
};

let courant: Style | null = null;
/** The last one asked for: an older answer that comes late is ignored. */
let demande: StyleNom | null = null;
const abonnes = new Set<() => void>();

const nue = (famille: string) => famille.replace(/["']/g, '');
/** The declarations of a typeface that can still serve: not those whose file did not come. */
const faces = (famille: string) => [...document.fonts].filter((f) => nue(f.family) === famille && f.status !== 'error');

/** A sheet that did not come has no rules to read: the browser throws. */
const regles = (feuille: CSSStyleSheet): CSSRule[] => {
  try {
    return [...feuille.cssRules];
  } catch {
    return [];
  }
};

let essais = 0;
/** A browser never asks again for a typeface that did not come, nor for the same address: it is declared anew, numbered, for the next try. */
function redeclarer(): void {
  const neuves = new Set<string>();
  essais++;
  for (const feuille of document.styleSheets)
    for (const r of regles(feuille)) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const famille = nue(r.style.getPropertyValue('font-family'));
      if (!faces(famille).length) neuves.add(r.cssText.replace(/url\("([^"]+)"\)/g, (_, u: string) => `url("${new URL(`?${essais}`, new URL(u, feuille.href ?? document.baseURI))}")`));
    }
  if (neuves.size) document.head.append(Object.assign(document.createElement('style'), { textContent: [...neuves].join('\n') }));
}

/** The pictures written in the sheets of a look, kept so that the browser keeps them too. */
const images = new Map<StyleNom, HTMLImageElement[]>();
/**
 * Each of them is opened when it is first drawn: a slow phone would stop for all of them at once, in the middle of the
 * deal or of a change of look. They are opened before, one at a time.
 */
async function ouvrirImages(nom: StyleNom): Promise<void> {
  if (images.has(nom)) return;
  const all: HTMLImageElement[] = [];
  images.set(nom, all);
  const adresses = new Set<string>();
  for (const feuille of document.styleSheets) for (const r of regles(feuille)) if (r.cssText.includes(`[data-style="${nom}"]`)) for (const [, u] of r.cssText.matchAll(/url\("(data:image\/svg[^"]*)"\)/g)) adresses.add(u.replace(/\\(.)/g, '$1'));
  for (const src of adresses) {
    all.push(Object.assign(new Image(), { src }));
    await new Promise((suite) => setTimeout(suite));
  }
}

/**
 * Puts a look on. Everything it needs is there before anything changes, so that the game never shows half dressed;
 * when something is missing, the look in use stays and the answer is false.
 */
export async function chargerStyle(nom: StyleNom): Promise<boolean> {
  demande = nom;
  if (courant?.nom === nom) return true;
  try {
    const { default: style } = await DOSSIERS[nom]();
    const polices = await Promise.allSettled(style.polices.map((p) => faces(nue(p.replace(/^.*?px /, ''))).at(-1)!.load()));
    if (polices.some((x) => x.status === 'rejected')) throw new Error(`no typeface for ${nom}`);
    if (courant) await ouvrirImages(nom);
    if (demande !== nom) return true;
    courant = style;
    document.documentElement.dataset.style = nom;
    for (const f of abonnes) f();
    // At the start, once the first screen is there.
    setTimeout(() => void ouvrirImages(nom), 300);
    return true;
  } catch {
    redeclarer();
    if (demande === nom) demande = courant?.nom ?? null;
    return false;
  }
}

/** At the start: the look kept on this device, else the first one. False when neither could be loaded. */
export async function premierStyle(nom: unknown): Promise<boolean> {
  const voulu = styleConnu(nom);
  return (await chargerStyle(voulu)) || (voulu !== 'lampe' && (await chargerStyle('lampe')));
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};
/** The look in use; the component is drawn again when it changes. Never called before premierStyle() is done. */
export const useStyle = (): Style => useSyncExternalStore(abonner, () => courant!);
export const styleCourant = (): Style => courant!;
