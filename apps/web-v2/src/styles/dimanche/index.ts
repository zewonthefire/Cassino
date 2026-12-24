// "Dimanche midi": a lunch in broad daylight, a grenadine cloth, a blue place mat, wooden boxes and glazed earthenware.
import type { Style } from '../contrat.ts';
import { enseigne, etoiles, recto, verso } from './carte.ts';
import { buste, perso, poing, visages } from './bustes.ts';
import { PAQUET, construction, medaille, mini } from './construction.ts';
import { etuiDevant, etuiDos, jeton } from './etuis.ts';
import { BULLE, COCHE, bulleAvec, icone } from './icones.ts';
import { LAMPE, decor, motif, plateau, vignetteTable } from './table.ts';
import './variables.css';
import './matieres.css';
import './pages.css';
import './feuilles.css';

const dimanche: Style = {
  nom: 'dimanche',
  polices: ["400 16px 'Dimanche Caprasimo'", "600 16px 'Dimanche Hanken'"],
  recto, verso, enseigne, etoiles,
  perso, poing, buste, visages,
  construction, medaille, mini, PAQUET,
  etuiDos, etuiDevant, jeton,
  icone, COCHE, BULLE, bulleAvec,
  decor, plateau, motif, LAMPE, vignetteTable,
};
export default dimanche;
