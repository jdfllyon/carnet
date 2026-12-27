// Réglages des repas : ce que le moteur a le droit de proposer.

import { carte, choix, compteur, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { aujourdhui } from '../modules/carnet.js';
import { objectifDe } from '../moteur/objectif.js';
import { aDesRepas, garderReglages, reglagesDe } from '../modules/table.js';
import { reglagesRepas } from '../moteur/repas.js';

const CUISINE = [['congelateur', 'Congélateur'], ['four', 'Four'], ['mixeur', 'Mixeur'], ['micro_ondes_au_travail', 'Micro-ondes au travail'], ['froid_au_travail', 'Froid au travail']];
const OUI_NON = [[true, 'Oui'], [false, 'Non']];

export async function formulaireRepas(contenu, rafraichir) {
  if (!aDesRepas(contenu)) return null;
  const r = await reglagesDe();
  const lus = reglagesRepas(contenu, r);
  const { ecart } = objectifDe(await base.tout('mesures'), aujourdhui());
  const garder = async champs => { await garderReglages(champs); await rafraichir(); };
  const ligne = (titre, ...enfants) => el('div', { class: 'pile' }, el('h3', {}, titre), ...enfants);

  return carte('Repas',
    ligne('Objectif', el('p', {}, ecart < 0 ? `${Math.round(-ecart * 100)} % de moins` : 'Maintien'),
      el('p', { class: 'doux' }, 'Il se propose dans le Suivi, à partir du tour de taille et du poids, et attend ton accord.')),
    ligne('Œufs par semaine, au plus', compteur('Œufs', lus.oeufs_max, v => garder({ oeufs_max: v }), { max: 7 })),
    ligne('Portions de soja par semaine, au plus', compteur('Soja', lus.soja_max, v => garder({ soja_max: v }), { max: 7 })),
    ligne('Fromages', choix('Fromages', [[false, 'Présure à vérifier'], [true, 'Aucun']], r.sans_fromage, v => garder({ sans_fromage: v }))),
    ligne('Légumes doux (carotte, courge, betterave)', choix('Légumes doux', OUI_NON, r.legumes_doux, v => garder({ legumes_doux: v }))),
    ligne('Cuisine', el('div', { class: 'pile' }, CUISINE.map(([cle, nom]) => el('div', { class: 'tete-carte' }, el('span', {}, nom),
      choix(nom, OUI_NON, lus.cuisine[cle], v => garder({ cuisine: { ...r.cuisine, [cle]: v } }), cle))))),
    ligne('Sans chiffres (portions au lieu des calories)', choix('Sans chiffres', OUI_NON, r.sans_chiffres, v => garder({ sans_chiffres: v }))));
}
