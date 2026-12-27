// L'onglet « Repas » : la semaine prévue, ce qui a été noté, et le reste.

import { bouton, carte, el, feuille } from '../modules/elements.js';
import { entreesDe, situationRepas } from '../modules/table.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { trouver } from '../moteur/energie.js';
import { semainePermise, semaineRepas } from '../moteur/repas.js';
import { totalJour } from '../moteur/saisie.js';
import { majuscule } from './commun.js';
import { enOrdre, NOMS_MOMENTS, texteValeurs } from './repas-commun.js';

const PLACES = [['Lot A', 'lot_a'], ['Lot B', 'lot_b'], ['Plat du jour libre', 'libre'], ['Dîners rapides', 'rapides'], ['Petits-déjeuners', 'petits_dejeuners'], ['Collations', 'collations']];
export const NOMS_SAISONS = { hiver: 'hiver', printemps: 'printemps', ete: 'été', automne: 'automne' };

export const lien = (contenu, id) => el('a', { href: `#/recette/${id}` }, trouver(contenu, id).nom);

export default async function repas({ racine, aller }) {
  const s = await situationRepas();
  racine.append(el('header', { class: 'entete' }, el('h1', {}, 'Repas')));
  if (!s) return void racine.append(carte(null, el('p', {}, 'Ce fichier de contenu n’a pas encore le plan des repas. Dans les Réglages, touche « Chercher une nouvelle version » ou charge le nouveau fichier.'), bouton('Ouvrir les Réglages', () => aller('reglages'), { 'data-action': 'vers-reglages' })));
  const c = s.contenu, semaine = semainePermise(c, semaineRepas(c, s.jour), s.moteur);

  racine.append(el('div', { class: 'rangee egale' }, [['Courses', 'courses'], ['Stock', 'stock'], ['Placard', 'placard']].map(([t, x]) => bouton(t, () => aller(x), { 'data-action': x }))),
    el('div', { class: 'rangee egale' }, [['Recettes', 'recettes'], ['Année', 'annee']].map(([t, x]) => bouton(t, () => aller(x), { 'data-action': x }))));

  racine.append(carte(`Cette semaine, ${NOMS_SAISONS[semaine.saison]} ${semaine.numero}`,
    PLACES.map(([titre, cle]) => {
      const ids = [semaine.paquet[cle]].flat();
      return el('div', {}, el('h3', {}, titre), el('ul', {}, ids.map(id => el('li', {}, lien(c, id)))));
    })));

  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(semaine.lundi, i)).filter(j => j <= s.jour);
  racine.append(carte('Ce qui a été noté', el('ul', { class: 'faites jours' }, jours.map(jour => {
    const entrees = enOrdre(entreesDe(s, jour)), total = totalJour(entrees);
    const texte = !total ? 'rien de noté' : [texteValeurs(total, s.reglages) || `${entrees.length} repas`, total.estimee && 'estimée', entrees.length < 4 && 'incomplète'].filter(Boolean).join(', ');
    return el('li', { 'data-jour': jour }, el('button', { type: 'button', class: 'autre', disabled: !total, onclick: () => detail(jour, entrees) },
      el('span', {}, majuscule(ecrireJour(jour))), el('small', {}, texte)));
  }))));

  function detail(jour, entrees) {
    feuille(majuscule(ecrireJour(jour)), () => el('ul', { class: 'faites' }, entrees.map(e =>
      el('li', { class: 'colonne' }, el('small', {}, NOMS_MOMENTS[e.moment]), el('strong', {}, e.nom), el('small', {}, texteValeurs(e.valeurs, s.reglages))))));
  }
}
