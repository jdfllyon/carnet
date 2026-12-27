// Changer le temps disponible ou la séance, pour un jour donné.

import { choix, el, feuille } from '../modules/elements.js';
import { proposition } from '../modules/carnet.js';
import { nomChoix } from './commun.js';

/** null : pas de limite. */
export const TEMPS = [[0, '0'], [20, '20'], [30, '30'], [null, '45 et +']];

export function listeAutres(p, choisir) {
  return el('ul', { class: 'autres' }, p.autres.map(c => el('li', {},
    el('button', { type: 'button', class: 'autre', disabled: !c.permise, 'data-place': c.place, onclick: () => choisir(c.place) },
      el('span', {}, nomChoix(c)), el('small', {}, c.permise ? `${Math.round(c.duree_min)} min` : c.raison)))));
}

export function choisirAutre(s, { minutes, choisir }) {
  const p = proposition(s, minutes);
  feuille('Changer', fermer => [
    el('h3', {}, 'Temps pour bouger, en minutes'),
    choix('Temps pour bouger', TEMPS, minutes, m => { fermer(); choisir({ minutes: m, place: null }); }),
    p.autres.length > 0 && [el('h3', {}, 'Autres séances de la semaine'), listeAutres(p, place => { fermer(); choisir({ minutes, place }); })],
  ]);
}
