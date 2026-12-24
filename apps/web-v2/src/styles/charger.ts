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

/**
 * Puts a look on. Everything it needs is there before anything changes, so that the game never shows half dressed;
 * when something is missing, the look in use stays and the answer is false.
 */
export async function chargerStyle(nom: StyleNom): Promise<boolean> {
  demande = nom;
  if (courant?.nom === nom) return true;
  try {
    const { default: style } = await DOSSIERS[nom]();
    const polices = await Promise.all(style.polices.map((p) => document.fonts.load(p, 'Aé5')));
    if (polices.some((x) => !x.length)) throw new Error(`no typeface for ${nom}`);
    if (demande !== nom) return true;
    courant = style;
    document.documentElement.dataset.style = nom;
    for (const f of abonnes) f();
    return true;
  } catch {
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
