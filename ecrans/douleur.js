// « Douleur vive » : les signes, la conduite à tenir, l'appel direct.

import { bouton, el, feuille } from '../modules/elements.js';
import { nomExercice } from './commun.js';

const appels = () => el('div', { class: 'rangee' },
  el('a', { class: 'bouton urgence', href: 'tel:15' }, 'Appeler le 15'), el('a', { class: 'bouton urgence', href: 'tel:112' }, 'Appeler le 112'));

/** exercices : ceux que l'on peut arrêter ; arreterExercice(ex) ; terminer() ; fermee() au retour dans la séance. */
export function ouvrirDouleur(contenu, { exercices = [], arreterExercice, terminer, fermee }) {
  return feuille('Douleur vive', fermer => [
    el('p', {}, 'Arrête le mouvement. Que se passe-t-il ?'),
    contenu.securite.signes.map(s => el('details', { name: 'signe', class: 'signe', 'data-signe': s.id },
      el('summary', {}, s.titre),
      el('p', { class: 'doux' }, s.signe),
      el('p', {}, el('strong', {}, s.consigne)),
      s.urgence && appels(),
      s.arrete_exercice && exercices.map(ex => bouton(`Arrêter : ${nomExercice(contenu, ex)}`, () => { fermer(); arreterExercice(ex); }, { classe: 'principal', 'data-ex': ex })),
    )),
    el('div', { class: 'rangee' },
      bouton('Terminer la séance', () => { fermer(); terminer(); }, { 'data-action': 'terminer' }),
      bouton('Reprendre', fermer)),
  ], { fermee });
}

export const boutonDouleur = ouvrir => bouton('Douleur vive', ouvrir, { classe: 'douleur', 'data-action': 'douleur' });
