// Une recette : quantités pour la part et pour le lot, étapes, valeurs par ingrédient.

import { bouton, carte, el, presents } from '../modules/elements.js';
import { cuisinerLot, situationRepas } from '../modules/table.js';
import { NUTRIMENTS, quantites, trouver, valeursDe } from '../moteur/energie.js';
import { semaineRepas } from '../moteur/repas.js';
import { copier } from '../modules/carnet.js';
import { assiette } from '../modules/assiette.js';
import { majuscule } from './commun.js';
import { grammes, nomAliment } from './repas-commun.js';

const COLONNES = [['kcal', 'kcal'], ['proteines', 'Prot.'], ['glucides', 'Gluc.'], ['lipides', 'Lip.'], ['fibres', 'Fibres']];

export default async function recette({ racine, aller, signaler, suite: [id] }) {
  const s = await situationRepas();
  const r = s && trouver(s.contenu, id);
  if (!r) return void aller('repas');
  const c = s.contenu, mois = semaineRepas(c, s.jour).mois;
  const lignes = quantites(r, { mois }), v = valeursDe(c, lignes);
  const liste = parts => el('ul', { class: 'quantites' }, quantites(r, { mois, part: parts }).map(l => el('li', {}, el('span', {}, nomAliment(c, l.aliment)), el('strong', {}, grammes(l.g)))));
  const nombre = x => (x == null ? '?' : Math.round(x).toLocaleString('fr-FR'));

  racine.append(...presents(
    el('header', { class: 'entete' }, bouton('Retour', () => history.back(), { classe: 'lien' }), el('h1', {}, r.nom),
      el('p', { class: 'doux' }, [`${r.actif_min} min actives, ${r.total_min} min en tout`, r.froid && 'se mange froid', r.congelateur_mois > 0 && `se congèle ${r.congelateur_mois} mois`].filter(Boolean).join(' · '))),
    el('div', { class: 'grande-assiette' }, assiette(r, 200)),
    carte('Pour une part', liste(1)),
    r.parts > 1 ? carte(`Pour le lot de ${r.parts} parts`, liste(r.parts)) : null,
    carte('Étapes', el('ol', { class: 'etapes' }, r.etapes.map(e => el('li', {}, e)))),
    s.reglages.sans_chiffres ? null : carte('Valeurs d’une part',
      el('div', { class: 'defile' }, el('table', { class: 'valeurs' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Aliment'), COLONNES.map(([, t]) => el('th', {}, t)))),
        el('tbody', {}, v.ingredients.map(l => el('tr', {}, el('th', {}, nomAliment(c, l.aliment)), COLONNES.map(([n]) => el('td', {}, nombre(l[n])))))),
        el('tfoot', {}, el('tr', {}, el('th', {}, 'Total'), COLONNES.map(([n]) => el('td', {}, `${v.au_moins.includes(n) ? '≥ ' : ''}${nombre(v[n])}`)))))),
      NUTRIMENTS.some(n => v.au_moins.includes(n)) && el('p', { class: 'doux' }, 'Une valeur absente de la table n’est pas comptée.')),
    r.lot ? bouton('J’ai cuisiné ce lot', async () => {
      await cuisinerLot(r.id);
      copier(signaler);
      signaler(`${majuscule(r.nom.toLowerCase())} : ${r.parts} parts ajoutées au stock.`);
      aller('stock');
    }, { classe: 'principal large', seul: true, 'data-action': 'cuisine' }) : null));
}
