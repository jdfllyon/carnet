// Un geste expliqué, ouvert depuis la galerie.

import { bouton, el } from '../modules/elements.js';
import { EXPLICATIONS } from '../modules/gestes.js';
import { ficheGeste } from './expliquer.js';

export default async function explication({ racine, aller, suite: [geste] }) {
  if (!EXPLICATIONS[geste]) return aller('exercices');
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('exercices'), { classe: 'lien' }), el('h1', {}, geste === 'rameur' ? 'Bien ramer' : EXPLICATIONS[geste].cle)), ...ficheGeste(geste).flat().filter(Boolean));
}
