// Noter ce qui est mangé : le repas prévu ou autre chose. Une entrée garde ses valeurs telles qu'au moment du repas,
// et de quoi défaire ses effets sur le stock.

import { ajouterJours, lundiDe } from './dates.js';
import { additionner, NUTRIMENTS, quantites, trouver, valeursDe } from './energie.js';
import { noter, semaineRepas } from './repas.js';

export const TAILLES_DEHORS = [
  { id: 'leger', nom: 'léger', kcal: 500 }, { id: 'normal', nom: 'normal', kcal: 750 }, { id: 'copieux', nom: 'copieux', kcal: 1000 },
];

const libre = (moment, champs) => ({ moment, recette: null, portion: null, cuisson: null, sans: [], ...champs });

/** Repas dehors : seules les calories sont estimées, le reste manque. */
export function dehors(moment, taille) {
  const t = TAILLES_DEHORS.find(x => x.id === taille);
  const valeurs = Object.fromEntries(NUTRIMENTS.map(n => [n, null]));
  return libre(moment, { nom: `Repas dehors, ${t.nom}`, dehors: taille, valeurs: { ...valeurs, kcal: t.kcal, ingredients: [], au_moins: NUTRIMENTS.filter(n => n !== 'kcal') } });
}

/** Rien mangé à ce moment : zéro, et non une réponse qui manque. */
export const saute = moment =>
  libre(moment, { nom: 'Rien mangé', saute: true, valeurs: { ...Object.fromEntries(NUTRIMENTS.map(n => [n, 0])), ingredients: [], au_moins: [] } });

export const aliment = (contenu, moment, code, g) =>
  libre(moment, { nom: `${contenu.aliments[code].nom}, ${g} g`, aliment: code, valeurs: valeursDe(contenu, [{ aliment: code, g, role: 'ingredient' }]) });

const fois = (valeurs, f) => ({
  ...valeurs,
  ...Object.fromEntries(NUTRIMENTS.map(n => [n, valeurs[n] == null ? valeurs[n] : valeurs[n] * f])),
  ingredients: (valeurs.ingredients ?? []).map(l => ({ ...l, g: l.g * f, ...Object.fromEntries(NUTRIMENTS.map(n => [n, l[n] == null ? l[n] : l[n] * f])) })),
});

/** Le repas prévu, en plus ou moins grande quantité (1 : comme prévu), même s'il est déjà noté dans une autre. */
export function autreQuantite(repas, facteur) {
  const f = facteur / (repas.facteur ?? 1);
  return { ...repas, facteur, part: (repas.part ?? 1) * f, valeurs: fois(repas.valeurs, f) };
}

/** Une autre recette que celle prévue : la part cuite la plus proche de sa limite, sinon une assiette cuisinée. */
export function autreRecette(contenu, { id, moment, jour, stock }) {
  const recette = trouver(contenu, id);
  const portion = stock.filter(p => p.recette === id && p.limite >= jour).sort((a, b) => a.limite.localeCompare(b.limite))[0] ?? null;
  const mois = portion?.mois ?? semaineRepas(contenu, jour).mois;
  return {
    moment, recette: id, mois, sans: [], crans: 2, ajouts: [],
    portion: portion?.id ?? null, lieu: portion?.lieu ?? null, cuisine_le: portion?.cuisine_le ?? jour,
    cuisson: portion || recette.type === 'collation' || recette.type === 'petit_dejeuner' ? null : { parts: 1, congeler: 0 },
    valeurs: valeursDe(contenu, quantites(recette, { mois })),
  };
}

/** Note une entrée. Rend le nouveau stock et le nouveau `mange` ; l'entrée porte `avant`, de quoi annuler. */
export function noterEntree(contenu, { stock, mange }, jour, repas) {
  const nom = repas.nom ?? trouver(contenu, repas.recette).nom;
  const s = noter(contenu, { stock, mange }, jour, { ...repas, nom });
  const restant = new Set(s.stock.map(p => p.id)), ancien = new Set(stock.map(p => p.id));
  const entree = { ...s.mange.find(m => m.jour === jour && m.moment === repas.moment), avant: { retirees: stock.filter(p => !restant.has(p.id)), ajoutees: s.stock.filter(p => !ancien.has(p.id)).map(p => p.id) } };
  return { stock: s.stock, entree, mange: s.mange.map(m => (m.jour === jour && m.moment === repas.moment ? entree : m)) };
}

export function annuler(stock, entree) {
  const { retirees = [], ajoutees = [] } = entree.avant ?? {};
  const oter = new Set(ajoutees);
  const reste = stock.filter(p => !oter.has(p.id));
  // une part déjà revenue (ou créée puis mangée par la même entrée) n'est pas remise deux fois
  const presentes = new Set(reste.map(p => p.id));
  return [...reste, ...retirees.filter(p => !presentes.has(p.id) && !oter.has(p.id))];
}

/** Calories et protéines de ce qui est noté ; null si rien : une journée sans réponse n'est pas à zéro. */
export function totalJour(entrees) {
  if (!entrees.length) return null;
  return { ...additionner(entrees.map(e => e.valeurs)), estimee: entrees.some(e => e.dehors) };
}

/** Un repas encore à manger compte sur une part qui n'est plus dans le stock. */
export function partsManquantes(menu, stock, mange) {
  const ids = new Set(stock.map(p => p.id)), notes = new Set(mange.map(m => m.moment));
  return menu.repas.some(r => r.portion && !notes.has(r.moment) && !ids.has(r.portion));
}

/** Les lundis des 52 semaines : la première année du plan, puis celle du jour. */
export function lundisDeLAnnee(contenu, jour) {
  let debut = contenu.annee.debut;
  if (jour >= ajouterJours(debut, 364)) debut = lundiDe(`${jour.slice(0, 4)}-01-04`);
  return Array.from({ length: 52 }, (_, i) => ajouterJours(debut, 7 * i));
}
