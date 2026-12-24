// Line icons, the tick and the bubble of the messages: thick lines, as with a felt pen on paper.
import type { NomIcone } from '../contrat.ts';
import { feuillet } from './feuille.ts';

const ICONES: Record<NomIcone, string> = {
  menu: 'M5 7h14M5 12h14M5 17h9', retour: 'M14 5l-7 7 7 7', croix: 'M6 6l12 12M18 6L6 18', regles: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM9 9h6M9 13h6',
  journal: 'M7 4h10a2 2 0 0 1 2 2v14l-3-2-2 2-2-2-2 2-2-2-3 2V6a2 2 0 0 1 2-2zM9 9h6M9 13h4', indice: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z',
  aide: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', langue: 'M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18zM12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', suite: 'M9 5l7 7-7 7',
  compteur: 'M4 6h7v13H4zM14 5l6 1.5-3 12.5-3-.7', son: 'M4 10v4h3l5 4V6L7 10zM16 9c1.500 1.5 1.5 4.5 0 6M18.500 6.5c3 3 3 8 0 11', quitter: 'M14 4H6v16h8M10 12h10M17 8l4 4-4 4',
  prends: 'M12 3v10M7.500 9l4.500 4.5L16.500 9M4 14v4a2.500 2.5 0 0 0 2.5 2.5h11A2.500 2.5 0 0 0 20 18v-4', laisse: 'M8 13V6.500a1.500 1.5 0 0 1 3 0V11M11 10.5V4.800a1.500 1.5 0 0 1 3 0V11M14 11V6.500a1.500 1.5 0 0 1 3 0V14c0 4-2 7-5.5 7-3.3 0-4.8-2-6.8-5.5-.9-1.5 1.2-2.9 2.3-1.5l1 1.300', protege: 'M12 3l7.500 2.7v6c0 4.5-3.2 7.5-7.5 9.3-4.3-1.8-7.5-4.8-7.5-9.3v-6zM8.500 12l2.500 2.5 4.5-5',
};
export const icone = (n: NomIcone) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONES[n]}"/></svg>`;
export const COCHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 12.8l4.200 4.2L18.500 8" fill="none" stroke="currentColor" stroke-width="3.800" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const BULLE = `<svg class="de-moi" viewBox="0 0 48 48" aria-hidden="true">${feuillet('M9 7C18 5.5 31 6 39 7Q44 8 44 13C44.500 18 44 23 43.5 27Q43 31.5 38 32C32 32.5 26 32.5 20 32L10.500 41.5Q9 42.5 9.2 40.5L10 31.8Q4.500 31.5 4 26.5C3.500 22 3.5 17 4 12.5Q4.300 7.6 9 7Z')}<g class="points-bulle"><circle cx="15" cy="19.500" r="3"/><circle cx="24" cy="19.800" r="3"/><circle cx="33" cy="19.500" r="3"/></g></svg>`;
/** The bubble shows the order given to the partner in place of its three dots. */
export const bulleAvec = (nom: NomIcone) => `${BULLE.replace(/<g class="points-bulle">.*<\/g>/, `<g class="trait-bulle" transform="translate(12.5 8.5) scale(.96)"><path d="${ICONES[nom]}"/></g>`)}`;
