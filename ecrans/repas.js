// L'onglet « Repas » : la semaine prévue, ce qui a été noté, et le reste.

import { bouton, carte, el, feuille } from '../modules/elements.js';
import { icone } from '../modules/icones.js';
import { assiette } from '../modules/assiette.js';
import { entreesDe, situationRepas } from '../modules/table.js';
import { ajouterJours, ecrireJour } from '../moteur/dates.js';
import { trouver } from '../moteur/energie.js';
import { semainePermise, semaineRepas } from '../moteur/repas.js';
import { totalJour } from '../moteur/saisie.js';
import { choisirRepas } from './choisir-repas.js';
import { majuscule } from './commun.js';
import { enOrdre, NOMS_MOMENTS, texteValeurs } from './repas-commun.js';

const PLACES = [['Les deux plats à cuisiner d’avance', 'Plusieurs parts chacun : pour les déjeuners de la semaine.', ['lot_a', 'lot_b']], ['Le plat du jour libre', 'Quand tu as le temps de cuisiner.', ['libre']],
  ['Les dîners rapides', 'Prêts en quelques minutes.', ['rapides']], ['Petits-déjeuners', null, ['petits_dejeuners']], ['Collations', null, ['collations']]];
export const NOMS_SAISONS = { hiver: 'hiver', printemps: 'printemps', ete: 'été', automne: 'automne' };

export const lien = (contenu, id) => el('a', { href: `#/recette/${id}` }, trouver(contenu, id).nom);

export default async function repas({ racine, aller, suite: [jour] = [] }) {
  const s = await situationRepas();
  racine.append(el('header', { class: 'entete' }, el('h1', {}, 'Repas')));
  if (!s) return void racine.append(carte(null, el('p', {}, 'Ce fichier de contenu n’a pas encore le plan des repas. Dans les Réglages, touche « Chercher une nouvelle version » ou charge le nouveau fichier.'), bouton('Ouvrir les Réglages', () => aller('reglages'), { 'data-action': 'vers-reglages' })));
  const c = s.contenu, semaine = semainePermise(c, semaineRepas(c, s.jour), s.moteur);

  const choisi = choisirRepas(s, jour, { apresSaisie: () => liste.replaceChildren(...lignes()) });
  await choisi.pret;
  racine.append(el('p', {}, 'Touche une image pour choisir ton plat.'), choisi.zone);

  racine.append(el('ul', { class: 'vignettes trois' }, [['Courses', 'courses', 'panier', 'la liste'], ['Stock', 'stock', 'boite', 'plats cuisinés'], ['Placard', 'placard', 'placard', 'ce que tu as'], ['Recettes', 'recettes', 'livre', 'toutes'], ['Année', 'annee', 'agenda', '52 semaines']]
    .map(([t, x, dessin, texte]) => el('li', {}, bouton([icone(dessin, 34), el('strong', {}, t), el('small', {}, texte)], () => aller(x), { classe: 'tuile', 'data-action': x })))));

  racine.append(carte(`Cette semaine, ${NOMS_SAISONS[semaine.saison]} ${semaine.numero}`,
    PLACES.map(([titre, texte, cles]) => el('div', { class: 'pile' }, el('h3', {}, titre), texte && el('p', { class: 'doux' }, texte),
      el('ul', { class: 'plats' }, cles.flatMap(cle => semaine.paquet[cle]).map(id => el('li', {}, el('a', { href: `#/recette/${id}` }, assiette(trouver(c, id)), el('span', {}, trouver(c, id).nom)))))))));

  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(semaine.lundi, i)).filter(j => j <= s.jour);
  const lignes = () => jours.map(jour => {
    const entrees = enOrdre(entreesDe(s, jour)), total = totalJour(entrees);
    const texte = !total ? 'rien de noté' : [texteValeurs(total, s.reglages) || `${entrees.length} repas`, total.estimee && 'estimée', entrees.length < 4 && 'incomplète'].filter(Boolean).join(', ');
    return el('li', { 'data-jour': jour }, el('button', { type: 'button', class: 'autre', disabled: !total, onclick: () => detail(jour, entrees) },
      el('span', {}, majuscule(ecrireJour(jour))), el('small', {}, texte)));
  });
  const liste = el('ul', { class: 'faites jours' }, lignes());
  racine.append(carte('Ce qui a été noté', liste));

  function detail(jour, entrees) {
    feuille(majuscule(ecrireJour(jour)), () => el('ul', { class: 'faites' }, entrees.map(e =>
      el('li', { class: 'colonne' }, el('small', {}, NOMS_MOMENTS[e.moment]), el('strong', {}, e.nom), el('small', {}, texteValeurs(e.valeurs, s.reglages))))));
  }
}
