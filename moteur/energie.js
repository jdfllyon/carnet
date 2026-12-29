// Calories et protéines : les besoins, les valeurs d'une recette, le réglage d'une journée.
// Une seule quantité suit la cible : le féculent, par crans d'environ 105 kcal.

import { numeroContenu } from './programme.js';

export const NUTRIMENTS = ['kcal', 'proteines', 'glucides', 'lipides', 'fibres', 'omega3', 'calcium', 'fer', 'iode', 'zinc', 'b12', 'vit_d', 'sel'];
export const PRINCIPAUX = ['dejeuner', 'diner'];
export const TOLERANCE = 60;          // kcal, en plus ou en moins, sur la journée
export const CRANS_FICHE = 2;         // crans pour lesquels les fiches sont écrites
const CRANS = [1, 2, 3, 4];

// Ce qui complète le féculent : un laitage maigre pour les protéines, puis des noix et de l'huile au-delà de 4 crans.
export const LAITAGE_G = 185;
const plancherDuContenu = p => (p?.proteines_min_par_kg ? Math.ceil(p.proteines_min_par_kg * p.poids_kg) : Infinity);
/** Le contenu peut demander une portion plus petite. Un objectif de protéines plus haut, comme en déficit, garde la grande. */
export function laitage(contenu, besoin) {
  const petite = besoin.proteines_min <= plancherDuContenu(contenu.profil);
  return { aliment: 'skyr', g: (petite && contenu.profil?.laitage_g) || LAITAGE_G, role: 'laitage' };
}
export const PAIN = { aliment: 'pain_complet', g: 45, role: 'feculent' };
export const NOIX = { aliment: 'noix', g: 15, role: 'gras' };
const HUILE = { aliment: 'huile_olive', g: 10, role: 'gras' };
const GRAS = [['collation', NOIX], ['petit_dejeuner', NOIX], ['dejeuner', HUILE], ['dejeuner', HUILE]];
const ECHANGES_MAX = 2;

const SANS_DEFICIT = { par_kg: 1.8 }, EN_DEFICIT = { par_kg: 2 };
const dizaineAuDessus = x => Math.ceil(Math.round(x * 10) / 100) * 10;

/** Les minutes de sport de la phase, et la dépense nette d'une durée, en kcal. semaine : celle de l'état, ou null. */
function phase(contenu, profil, semaine) {
  const numero = semaine ? numeroContenu(contenu.programme, semaine) : 1;
  const { met, semaines } = contenu.sport;
  const s = semaines.find(x => numero >= x.de && numero <= x.a);
  return { ...s, net: (genre, minutes) => (met[genre] - profil.activite) * minutes / 60 * repos(profil) / 24 };
}

/** Dépense nette des séances, en kcal par jour, moyenne de la phase. */
export function sportMoyen(contenu, profil, semaine = null) {
  const { net, muscu_min, rameur_min, rapide_min } = phase(contenu, profil, semaine);
  return (net('muscu', muscu_min) + net('rameur', rameur_min - rapide_min) + net('rapide', rapide_min)) / 7;
}

/**
 * Dépense nette du jour le plus chargé de la phase : une muscu, puis un rameur, le fractionné s'il y en a un.
 * Elle entre dans le minimum de calories ; celui-ci vaut ainsi pour tous les jours, sans dépendre de la séance choisie.
 */
export function sportDuJour(contenu, profil, semaine = null) {
  const { net, muscu_min, rameur_min, rapide_min } = phase(contenu, profil, semaine);
  return net('muscu', muscu_min / 2) + net('rameur', rameur_min / 2 - rapide_min) + net('rapide', rapide_min);
}

export const repos = p => 10 * p.poids_kg + 6.25 * p.taille_cm - 5 * p.age + (p.sexe === 'femme' ? -161 : 5);

export const lipides = (profil, cible) => Math.max(0.8 * profil.poids_kg, cible * 0.25 / 9);

/** sportMoyen : kcal par jour. ecart : 0 au maintien, −0,05 pour 5 % de moins. correction : kcal, d'après la dépense réelle. */
export function besoins(profil, sport, ecart = 0, correction = 0) {
  const r = repos(profil);
  const maintien = r * profil.activite + sport + correction;
  const cible = maintien * (1 + ecart);
  const proteines = dizaineAuDessus((ecart < 0 ? EN_DEFICIT : SANS_DEFICIT).par_kg * profil.poids_kg);
  // sans déficit, le contenu peut fixer un minimum plus bas que l'objectif
  const plancher = ecart >= 0 ? plancherDuContenu(profil) : Infinity;
  return { repos: r, maintien, cible, proteines, proteines_min: Math.min(proteines - 5, plancher), lipides: lipides(profil, cible) };
}

export const trouver = (contenu, id) => contenu.recettes.find(r => r.id === id) ?? null;

/** L'aliment d'un ingrédient pour un mois : le légume change avec la saison. */
export const alimentDuMois = (ingredient, mois) => ingredient.selon_mois?.[mois] ?? ingredient.aliment;

/** Ce qui se pèse pour une assiette : [{aliment, g, role}], role parmi ingredient, feculent, dessert, laitage, gras. */
export function quantites(recette, { crans = CRANS_FICHE, mois = null, part = 1, ajouts = [], sans = [] } = {}) {
  const lignes = recette.ingredients.map(i => ({ aliment: alimentDuMois(i, mois), g: i.g * part, role: 'ingredient' }))
    .filter(l => !sans.includes(l.aliment));
  if (recette.feculent) lignes.push({ aliment: recette.feculent.aliment, g: recette.feculent.g_par_cran * crans * part, role: 'feculent' });
  if (recette.dessert) lignes.push({ aliment: recette.dessert.aliment, g: recette.dessert.g * part, role: 'dessert' });
  return [...lignes, ...ajouts.map(a => ({ ...a }))].filter(l => l.g > 0);
}

/** Valeurs d'une liste de quantités. Une valeur inconnue compte pour rien et son nom passe dans au_moins. */
export function valeursDe(contenu, lignes) {
  const total = Object.fromEntries(NUTRIMENTS.map(n => [n, 0])), au_moins = new Set();
  const ingredients = lignes.map(l => {
    const a = contenu.aliments[l.aliment];
    if (!a) throw new RangeError(`aliment « ${l.aliment} » absent de la table`);
    const valeurs = {};
    for (const n of NUTRIMENTS) {
      if (a[n] == null) { au_moins.add(n); valeurs[n] = null; continue; }
      valeurs[n] = a[n] * l.g / 100;
      total[n] += valeurs[n];
    }
    return { ...l, ...valeurs };
  });
  return { ...total, ingredients, au_moins: NUTRIMENTS.filter(n => au_moins.has(n)) };
}

export const valeurs = (contenu, recette, options) => valeursDe(contenu, quantites(recette, options));

/** Somme de plusieurs valeurs ; celles d'un repas inconnu (null) manquent, elles ne comptent pas zéro sans le dire. */
export function additionner(liste) {
  const connus = liste.filter(Boolean);
  return {
    ...Object.fromEntries(NUTRIMENTS.map(n => [n, connus.reduce((t, v) => t + (v[n] ?? 0), 0)])),
    au_moins: NUTRIMENTS.filter(n => connus.length < liste.length || connus.some(v => v[n] == null || v.au_moins?.includes(n))),
  };
}

const COMPTES = ['kcal', 'proteines'];
const compter = (contenu, lignes) => {
  const v = valeursDe(contenu, lignes);
  return COMPTES.map(n => v[n]);
};
export const estOleagineux = (contenu, code) => contenu.aliments[code]?.famille === 'gras' && !/^(huile|beurre)/.test(code);
const famille = (contenu, lignes, nom) => lignes.filter(l => contenu.aliments[l.aliment].famille === nom).reduce((t, l) => t + l.g, 0);

/** Crans permis pour un repas. Un féculent cuit dans le plat reste à celui de la fiche ; le pain fait le reste. */
function cransPossibles(contenu, recette) {
  if (!recette?.feculent) return [null];
  if (!recette.feculent.dans_le_plat) return CRANS;
  return contenu.aliments[PAIN.aliment] ? CRANS.filter(c => c >= CRANS_FICHE) : [CRANS_FICHE];
}

const reglageDe = (recette, c) => {
  if (c === null) return { crans: null, ajouts: [] };
  if (!recette.feculent.dans_le_plat) return { crans: c, ajouts: [] };
  return { crans: CRANS_FICHE, ajouts: c > CRANS_FICHE ? [{ ...PAIN, g: PAIN.g * (c - CRANS_FICHE) }] : [] };
};

/** Partage de n crans : autant à chaque repas, le reste au déjeuner puis au dîner. */
export function partage(n) {
  const b = Math.floor(n / 3), r = n % 3;
  return { petit_dejeuner: b, dejeuner: b + (r >= 1), diner: b + (r === 2) };
}

/**
 * Règle une journée sur la cible. repas : [{moment, recette, mois?, …}], recette étant un identifiant.
 * Cherche le nombre de crans de chaque repas ; si besoin, échange des crans contre un laitage maigre (protéines),
 * retire les fruits à coque de la collation puis du petit-déjeuner (cible basse), ajoute noix ou huile (cible haute).
 * Rend {repas, total, ecart_kcal, atteint}.
 */
export function regler(contenu, repas, besoin, mois) {
  const liste = repas.map(r => {
    const recette = trouver(contenu, r.recette), m = r.mois ?? mois;
    const lignes = quantites(recette, { crans: 0, mois: m, sans: r.sans });
    const possibles = cransPossibles(contenu, recette);
    return {
      r, recette, m, lignes, possibles, fixe: compter(contenu, lignes),
      par_cran: possibles.map(c => {
        const { crans, ajouts } = reglageDe(recette, c);
        return crans === null ? [0, 0] : compter(contenu, [{ aliment: recette.feculent.aliment, g: recette.feculent.g_par_cran * crans }, ...ajouts]);
      }),
    };
  });
  const de = moment => liste.find(x => x.r.moment === moment);
  const LAITAGE = laitage(contenu, besoin);
  const existe = a => !!contenu.aliments[a.aliment];

  // Le laitage va d'abord au repas principal qui en a le moins, puis à l'autre, puis à la collation.
  const ordre = [...PRINCIPAUX, 'collation'].map(de).filter(Boolean)
    .map((x, i) => ({ x, i, lait: famille(contenu, x.lignes, 'laitage') + (x.r.moment === 'collation' ? 1000 : 0) }))
    .sort((a, b) => a.lait - b.lait || a.i - b.i).map(o => o.x);
  const echanges = existe(LAITAGE) ? ordre.slice(0, ECHANGES_MAX) : [];
  const allegements = ['collation', 'petit_dejeuner'].map(de).filter(Boolean)
    .map(x => ({ x, lignes: x.lignes.filter(l => l.role === 'ingredient' && estOleagineux(contenu, l.aliment)) })).filter(a => a.lignes.length);
  const gras = GRAS.map(([moment, a]) => ({ x: de(moment), a })).filter(g => g.x && existe(g.a));

  const cumul = (tableau, valeur) => tableau.reduce((t, e) => { const v = valeur(e), d = t.at(-1); return [...t, [d[0] + v[0], d[1] + v[1]]]; }, [[0, 0]]);
  const plus = cumul(echanges, () => compter(contenu, [LAITAGE]));
  const moins = cumul(allegements, a => compter(contenu, a.lignes));
  const extra = cumul(gras, g => compter(contenu, [g.a]));
  const base = liste.reduce((t, x) => [t[0] + x.fixe[0], t[1] + x.fixe[1]], [0, 0]);

  let meilleur = null;
  const essayer = choix => {
    let kcal = base[0], prot = base[1], n = 0, max = true;
    choix.forEach((i, k) => {
      const x = liste[k], c = x.possibles[i];
      kcal += x.par_cran[i][0]; prot += x.par_cran[i][1];
      if (c !== null) { n += c; if (c < 4) max = false; }
    });
    const ideal = partage(n);
    const distance = choix.reduce((t, i, k) => t + (liste[k].possibles[i] === null ? 0 : Math.abs(liste[k].possibles[i] - (ideal[liste[k].r.moment] ?? 0))), 0);
    for (let e = 0; e < plus.length; e++) for (let a = 0; a < moins.length; a++) for (let g = 0; g < (max ? extra.length : 1); g++) {
      if (a && g) continue;
      const k = kcal + plus[e][0] - moins[a][0] + extra[g][0], p = prot + plus[e][1] - moins[a][1] + extra[g][1];
      const ecart = k - besoin.cible, manque = Math.max(0, besoin.proteines_min - p);
      const cout = 1000 * Math.max(0, Math.abs(ecart) - TOLERANCE) + 3000 * manque
        + 4 * e + 3 * a + 2 * g + 2 * distance + Math.abs(ecart) / TOLERANCE + Math.max(0, besoin.proteines - p) / 10;
      if (!meilleur || cout < meilleur.cout) meilleur = { cout, choix, e, a, g };
    }
  };
  const parcourir = (k, choix) => {
    if (k === liste.length) return essayer(choix);
    liste[k].possibles.forEach((_, i) => parcourir(k + 1, [...choix, i]));
  };
  parcourir(0, []);

  const regles = liste.map((x, k) => {
    const { crans, ajouts } = reglageDe(x.recette, x.possibles[meilleur.choix[k]]);
    const sans = [...(x.r.sans ?? []), ...allegements.slice(0, meilleur.a).filter(a => a.x === x).flatMap(a => a.lignes.map(l => l.aliment))];
    const tous = [...ajouts,
      ...echanges.slice(0, meilleur.e).filter(y => y === x).map(() => ({ ...LAITAGE })),
      ...gras.slice(0, meilleur.g).filter(g => g.x === x).map(g => ({ ...g.a }))];
    return { ...x.r, mois: x.m, crans, ajouts: tous, sans, valeurs: valeurs(contenu, x.recette, { crans: crans ?? 0, mois: x.m, ajouts: tous, sans }) };
  });
  const total = additionner(regles.map(r => r.valeurs));
  const ecart_kcal = total.kcal - besoin.cible;
  return { repas: regles, total, ecart_kcal, atteint: Math.abs(ecart_kcal) <= TOLERANCE + 1e-6 && total.proteines >= besoin.proteines_min - 1e-6 };
}
