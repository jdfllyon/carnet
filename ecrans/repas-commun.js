// Textes et feuilles partagés par les écrans des repas.

import { bouton, choix, compteur, el, feuille } from '../modules/elements.js';
import { entreesDe, noterRepas, annulerRepas, optionsDe } from '../modules/table.js';
import { tuilePlat } from './tuile-plat.js';
import { trouver } from '../moteur/energie.js';
import { MOMENTS } from '../moteur/repas.js';
import { imageDehors } from '../moteur/dehors.js';
import { aliment, autreQuantite, autreRecette, saute } from '../moteur/saisie.js';
import { majuscule } from './commun.js';
import { feuilleDehors } from './dehors.js';

export const NOMS_MOMENTS = { petit_dejeuner: 'Petit-déjeuner', dejeuner: 'Déjeuner', collation: 'Collation', diner: 'Dîner' };
export const LIEUX = { frigo: 'au réfrigérateur', congelateur: 'au congélateur' };

const arrondi = x => Math.round(x / 10) * 10;
export const milliers = x => x.toLocaleString('fr-FR');

/** « 620 kcal, 32 g de protéines » ; rien en mode sans chiffres. */
export function texteValeurs(v, reglages) {
  if (!v || reglages.sans_chiffres) return '';
  const au = n => (v.au_moins?.includes(n) ? 'au moins ' : '');
  return [v.kcal != null && `${au('kcal')}${milliers(arrondi(v.kcal))} kcal`,
    v.proteines != null && v.proteines > 0 && `${au('proteines')}${Math.round(v.proteines)} g de protéines`].filter(Boolean).join(', ');
}

export const grammes = g => `${milliers(Math.round(g))} g`;
export const nomAliment = (contenu, code) => contenu.aliments[code].nom;
export const ligneAliment = (contenu, l) => `${nomAliment(contenu, l.aliment).toLowerCase()} ${grammes(l.g)}`;

/** Ce que dessine l'assiette d'un repas : la recette, ou le plat approchant d'un repas dehors. */
export const platDe = (contenu, r) => (r.dehors ? { image: imageDehors(r.dehors) } : trouver(contenu, r.recette));
/** Ce qui se prépare la veille, sans les repas déjà notés ou pris dehors. */
export const sansNotes = (menu, notes = {}) => ({ ...menu, a_sortir: menu.a_sortir.filter(x => !notes[x.moment]), a_preparer: menu.a_preparer.filter(x => !notes[x.moment]) });

export const nomRepas = (contenu, r) => r.nom ?? trouver(contenu, r.recette)?.nom ?? r.recette;

/** Ce qui se pèse en plus : féculent, dessert, laitage, noix ; la part cuite se dit d'abord. */
export function resume(contenu, r) {
  const variables = (r.valeurs?.ingredients ?? []).filter(l => l.role !== 'ingredient');
  const lignes = [r.portion && `1 part cuite, ${LIEUX[r.lieu] ?? 'du stock'}`, ...variables.map(l => ligneAliment(contenu, l))].filter(Boolean);
  return majuscule(lignes.join(', '));
}

export function detailQuantites(contenu, r) {
  return el('ul', { class: 'quantites' }, (r.valeurs.ingredients ?? []).filter(l => !(r.portion && l.role === 'ingredient'))
    .map(l => el('li', {}, el('span', {}, nomAliment(contenu, l.aliment)), el('strong', {}, grammes(l.g)))));
}

const textePart = f => ({ 0.25: 'un quart', 0.5: 'une demie', 0.75: 'trois quarts', 1: 'comme prévu', 1.25: 'un quart de plus', 1.5: 'la moitié de plus', 1.75: 'les trois quarts de plus', 2: 'le double' }[f] ?? `× ${f}`);

/** Autre recette, un aliment, un repas dehors, autre quantité. `apres` redessine. */
export function feuilleSaisie(s, jour, repas, apres) {
  const c = s.contenu, deja = entreesDe(s, jour)[repas.moment];
  feuille(NOMS_MOMENTS[repas.moment], fermer => {
    const noter = async entree => { fermer(); await noterRepas(jour, entree); await apres(); };
    const zone = el('div', { class: 'pile' });
    let facteur = repas.facteur ?? 1;
    const autre = () => zone.replaceChildren(
      el('h3', {}, 'Autre quantité'),
      compteur('Quantité', facteur, v => { facteur = v; }, { min: 0.25, max: 2, pas: 0.25, lire: textePart }),
      bouton('Noter', () => noter(autreQuantite(repas, facteur)), { classe: 'principal', 'data-action': 'noter-quantite' }));
    const recettes = () => zone.replaceChildren(
      el('h3', {}, 'Autre recette'),
      el('ul', { class: 'autres' }, c.recettes.filter(x => repas.moment === 'dejeuner' || repas.moment === 'diner' ? ['plat', 'placard', 'fete'].includes(x.type) : x.type === repas.moment)
        .map(x => el('li', {}, el('button', { type: 'button', class: 'autre', 'data-recette': x.id, onclick: () => noter(autreRecette(c, { id: x.id, moment: repas.moment, jour, stock: s.stock })) }, x.nom)))));
    const chercher = () => {
      const champ = el('input', { type: 'text', 'aria-label': 'Chercher un aliment', placeholder: 'Chercher un aliment' });
      const liste = el('ul', { class: 'autres' });
      const simple = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      champ.addEventListener('input', () => {
        const q = simple(champ.value.trim());
        liste.replaceChildren(...(q.length < 2 ? [] : Object.entries(c.aliments).filter(([, a]) => simple(a.nom).includes(q)).slice(0, 8)
          .map(([code, a]) => el('li', {}, el('button', { type: 'button', class: 'autre', 'data-aliment': code, onclick: () => quantite(code) }, a.nom)))));
      });
      zone.replaceChildren(el('h3', {}, 'Un aliment'), champ, liste);
      champ.focus();
    };
    const quantite = code => {
      const piece = c.aliments[code].piece_g;
      let g = piece ?? 100;
      zone.replaceChildren(el('h3', {}, nomAliment(c, code)),
        compteur('Grammes', g, v => { g = v; }, { min: 5, max: 1000, pas: piece && piece < 100 ? piece : 10, lire: grammes }),
        bouton('Noter', () => noter(aliment(c, repas.moment, code, g)), { classe: 'principal', 'data-action': 'noter-aliment' }));
    };
    return [
      repas.recette && el('p', { class: 'titre petit' }, nomRepas(c, repas)),
      repas.recette && detailQuantites(c, repas),
      repas.recette && el('a', { class: 'bouton lien', href: `#/recette/${repas.recette}`, onclick: fermer }, 'Voir la recette'),
      el('div', { class: 'pile' },
        !deja && repas.recette && bouton('Mangé comme prévu', () => noter(repas), { classe: 'principal', 'data-action': 'comme-prevu' }),
        repas.recette && bouton('Autre quantité', autre, { 'data-action': 'autre-quantite' }),
        bouton('Autre recette', recettes, { 'data-action': 'autre-recette' }),
        bouton('Un aliment', chercher, { 'data-action': 'autre-aliment' }),
        bouton('Repas dehors', () => { fermer(); feuilleDehors(s, jour, repas.moment, apres); }, { 'data-action': 'dehors' }),
        !repas.saute && bouton('Rien mangé', () => noter(saute(repas.moment)), { 'data-action': 'saute' }),
        deja && bouton('Annuler la saisie', async () => { fermer(); await annulerRepas(jour, repas.moment); await apres(); }, { 'data-action': 'annuler-saisie' })),
      zone];
  });
}

/** Tous les plats possibles à un moment, en tuiles. `choisir(option)`. */
export async function feuilleChanger(s, menu, moment, choisir) {
  const liste = await optionsDe(s, menu, moment);
  feuille(`Choisir : ${NOMS_MOMENTS[moment].toLowerCase()}`, fermer => liste.length > 1
    ? el('ul', { class: 'vignettes plats-tuiles' }, liste.map(o => el('li', {}, tuilePlat(s, o, () => { fermer(); if (!o.choisie) choisir(o); }))))
    : el('p', {}, 'Aucune autre recette ne convient ce jour-là.'));
}

export const enOrdre = obj => MOMENTS.map(m => obj[m]).filter(Boolean);
