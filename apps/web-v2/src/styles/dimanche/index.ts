// "Dimanche midi": PROVISIONAL, the drawings of Sous la lampe until its own come (see STYLES.md).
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
  polices: ["600 16px 'Baloo 2'"],
  recto, verso, enseigne, etoiles,
  perso, poing, buste, visages,
  construction, medaille, mini, PAQUET,
  etuiDos, etuiDevant, jeton,
  icone, COCHE, BULLE, bulleAvec,
  decor, plateau, motif, LAMPE, vignetteTable,
};
export default dimanche;
