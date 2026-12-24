// Line icons, the tick and the bubble of the messages.
import type { NomIcone } from '../contrat.ts';

const ICONES: Record<NomIcone, string> = {
  menu: 'M5 7h14M5 12h14M5 17h9', retour: 'M14 5l-7 7 7 7', croix: 'M6 6l12 12M18 6L6 18', regles: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM9 9h6M9 13h6',
  journal: 'M7 4h10a2 2 0 0 1 2 2v14l-3-2-2 2-2-2-2 2-2-2-3 2V6a2 2 0 0 1 2-2zM9 9h6M9 13h4', indice: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z',
  prends: 'M12 3v10M7.500 9l4.500 4.500L16.500 9M4 14v4a2.500 2.500 0 0 0 2.500 2.500h11A2.500 2.500 0 0 0 20 18v-4', laisse: 'M8 13V6.500a1.500 1.500 0 0 1 3 0V11M11 10.500V4.800a1.500 1.500 0 0 1 3 0V11M14 11V6.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7-5.500 7-3.300 0-4.800-2-6.800-5.500-.9-1.500 1.200-2.900 2.300-1.500l1 1.300', protege: 'M12 3l7.500 2.700v6c0 4.500-3.200 7.500-7.500 9.300-4.300-1.800-7.500-4.800-7.500-9.300v-6zM8.500 12l2.500 2.500 4.500-5',
  aide: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', langue: 'M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18zM12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', suite: 'M9 5l7 7-7 7',
  compteur: 'M4 6h7v13H4zM14 5l6 1.500-3 12.500-3-.7', son: 'M4 10v4h3l5 4V6L7 10zM16 9c1.500 1.500 1.500 4.500 0 6M18.500 6.500c3 3 3 8 0 11', quitter: 'M14 4H6v16h8M10 12h10M17 8l4 4-4 4',
};
export const icone = (n: NomIcone) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONES[n]}"/></svg>`;
export const COCHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 12.800l4.200 4.200L18.500 8" fill="none" stroke="currentColor" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const BULLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="fond-bulle" d="M14 6h20a10 10 0 0 1 10 10v8a10 10 0 0 1-10 10H22l-8 8v-8.300A10 10 0 0 1 4 24v-8A10 10 0 0 1 14 6z"/><g class="points-bulle"><circle cx="15.500" cy="20" r="2.800"/><circle cx="24" cy="20" r="2.800"/><circle cx="32.500" cy="20" r="2.800"/></g></svg>';
/** The bubble shows the order given to the partner in place of its three dots. */
export const bulleAvec = (nom: NomIcone) => `${BULLE.replace(/<g class="points-bulle">.*<\/g>/, `<g class="trait-bulle" transform="translate(12.500 8.500) scale(.96)"><path d="${ICONES[nom]}"/></g>`)}`;
