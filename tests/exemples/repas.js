// Aliments, recettes et plan d'exemple : même format que le vrai contenu, valeurs rondes et inventées.
// `simulerRepas` joue des semaines entières, sur ce contenu ou sur le vrai.

import assert from 'node:assert/strict';
import { ajouterJours } from '../../moteur/dates.js';
import { PRINCIPAUX, trouver } from '../../moteur/energie.js';
import { apports, apresJournee, emportable, MOMENTS, prevoirJournee, reglagesRepas, semaineRepas } from '../../moteur/repas.js';
import { sortir } from '../../moteur/stock.js';
import { programme } from './contenu.js';

const aliment = (nom, famille, rayon, kcal, proteines, lipides, reste = {}) =>
  ({ nom, famille, rayon, kcal, proteines, glucides: 10, lipides, fibres: 2, omega3: 0, calcium: 50, fer: 1, iode: null, zinc: 1, b12: 0, vit_d: 0, sel: 0, ...reste });

export const aliments = {
  pois: aliment('Pois', 'legumes_secs', 'placard', 340, 24, 2, { conditionnement_g: 500 }),
  tofu: aliment('Tofu', 'soja', 'frais_5j', 140, 15, 8, { conditionnement_g: 250 }),
  oeuf: aliment('Œuf', 'oeuf', 'frais_5j', 140, 12, 10, { piece_g: 50, conditionnement_g: 300 }),
  tomme: aliment('Tomme', 'fromage', 'frais_5j', 350, 25, 28, { conditionnement_g: 200, presure: 'a_verifier', produits: ['Tomme d’essai'] }),
  skyr: aliment('Skyr', 'laitage', 'frais_5j', 57, 9.5, 0.5, { conditionnement_g: 480, presure: 'a_verifier' }),
  riz: aliment('Riz', 'feculent', 'placard', 350, 7, 1, { conditionnement_g: 1000 }),
  pate: aliment('Pâte', 'feculent', 'frais_5j', 350, 7, 15, { conditionnement_g: 230 }),
  pain_complet: aliment('Pain complet', 'feculent', 'frais_5j', 233, 9, 2, { conditionnement_g: 400 }),
  chou: aliment('Chou', 'legume', 'frais_5j', 30, 2, 0),
  salade: aliment('Salade', 'legume', 'frais_3j', 20, 1, 0),
  carotte: aliment('Carotte', 'legume', 'frais_5j', 40, 1, 0, { doux: true }),
  pomme: aliment('Pomme', 'fruit', 'frais_5j', 50, 0, 0, { piece_g: 150 }),
  noix: aliment('Noix', 'gras', 'placard', 700, 15, 67, { conditionnement_g: 200 }),
  huile_colza: aliment('Huile de colza', 'gras', 'placard', 900, 0, 100, { conditionnement_g: 900 }),
};

const TOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const plat = (id, base, reste = {}) => ({
  id, nom: id, type: 'plat', file: 'travail', saison: 'permanent', mois: TOUS, base, parts: 2, lot: false, actif_min: 15, total_min: 20,
  froid: true, emporter: true, feculent: { aliment: 'riz', g_par_cran: 30 }, frigo_j: 3, congelateur_mois: 0, materiel: [], etapes: ['Cuire.'], ...reste,
});
const lot = { parts: 4, lot: true, froid: false, congelateur_mois: 2, total_min: 60 };
const secs = { ingredients: [{ aliment: 'pois', g: 75 }, { aliment: 'chou', g: 150 }, { aliment: 'huile_colza', g: 10 }] };
const soja = { ingredients: [{ aliment: 'tofu', g: 180 }, { aliment: 'chou', g: 150 }, { aliment: 'huile_colza', g: 8 }] };
const oeufs = { ingredients: [{ aliment: 'oeuf', g: 100 }, { aliment: 'salade', g: 100 }], dessert: { aliment: 'skyr', g: 150 } };
const fromage = { ingredients: [{ aliment: 'tomme', g: 35 }, { aliment: 'chou', g: 200 }], dessert: { aliment: 'skyr', g: 150 } };
const petit = (id, type, reste) => plat(id, 'laitage', { type, parts: 1, frigo_j: 1, total_min: 5, actif_min: 5, ...reste });
const collation = (id, ingredients) => {
  const { feculent: _, ...r } = petit(id, 'collation', { ingredients });
  return r;
};

export const recettes = [
  plat('mijote', 'legumes_secs', { ...secs, ...lot, etapes: ['La veille, faire tremper les pois.', 'Cuire.'] }),
  plat('soupe', 'legumes_secs', { ...lot, file: 'libre', ingredients: [...secs.ingredients, { aliment: 'tomme', g: 20, au_service: true }] }),
  plat('braise', 'soja', { ...soja, ...lot }),
  plat('tarte', 'oeuf', { ...oeufs, ...lot, file: 'libre', materiel: ['four'], feculent: { aliment: 'pate', g_par_cran: 30, dans_le_plat: true } }),
  plat('salade_pois', 'legumes_secs', { ingredients: [...secs.ingredients.slice(0, 1), { aliment: 'chou', g: 150, selon_mois: { 6: 'salade', 7: 'salade' } }, secs.ingredients[2]] }),
  plat('bol_pois', 'legumes_secs', secs),
  plat('galette_pois', 'legumes_secs', { ingredients: [...secs.ingredients, { aliment: 'carotte', g: 50 }] }),
  plat('tofu_saute', 'soja', { ...soja, froid: false }),
  plat('omelette', 'oeuf', oeufs),
  plat('gratin', 'fromage', { ...fromage, file: 'libre', froid: false, materiel: ['four'] }),
  plat('conserve', 'legumes_secs', { type: 'placard', parts: 1, frigo_j: 1, total_min: 10, actif_min: 10, ingredients: [{ aliment: 'pois', g: 75 }, { aliment: 'noix', g: 10 }] }),
  petit('bol', 'petit_dejeuner', { ingredients: [{ aliment: 'skyr', g: 250 }, { aliment: 'pomme', g: 150 }, { aliment: 'noix', g: 15 }] }),
  petit('tartines', 'petit_dejeuner', { feculent: { aliment: 'pain_complet', g_par_cran: 45 }, ingredients: [{ aliment: 'skyr', g: 190 }, { aliment: 'pomme', g: 100 }, { aliment: 'noix', g: 10 }] }),
  petit('porridge', 'petit_dejeuner', { ingredients: [{ aliment: 'skyr', g: 260 }, { aliment: 'pomme', g: 120 }, { aliment: 'noix', g: 12 }] }),
  petit('bouillie', 'petit_dejeuner', { ingredients: [{ aliment: 'skyr', g: 240 }, { aliment: 'pomme', g: 130 }, { aliment: 'noix', g: 14 }] }),
  collation('gouter', [{ aliment: 'skyr', g: 200 }, { aliment: 'pomme', g: 150 }, { aliment: 'noix', g: 10 }]),
  collation('gouter_noix', [{ aliment: 'skyr', g: 180 }, { aliment: 'pomme', g: 100 }, { aliment: 'noix', g: 15 }]),
  collation('gouter_pomme', [{ aliment: 'skyr', g: 200 }, { aliment: 'pomme', g: 200 }, { aliment: 'noix', g: 8 }]),
  collation('gouter_double', [{ aliment: 'skyr', g: 220 }, { aliment: 'pomme', g: 150 }, { aliment: 'noix', g: 8 }]),
  plat('galette_des_rois', 'oeuf', { type: 'fete', mois: [1], ingredients: [{ aliment: 'oeuf', g: 20 }, { aliment: 'noix', g: 30 }] }),
];

const paquet = {
  lot_a: 'mijote', lot_b: 'braise', rapides: ['salade_pois', 'bol_pois', 'omelette', 'tofu_saute'], libre: 'gratin',
  petits_dejeuners: ['bol', 'tartines'], collations: ['gouter', 'gouter_noix'],
};
const saison = { semaines: [paquet, { ...paquet, lot_b: 'tarte' }, paquet, { ...paquet, lot_b: 'tarte' }], tampon: { ...paquet, lot_a: 'soupe' } };

/** Un contenu neuf à chaque appel : les tests peuvent le changer. */
export const contenuRepas = () => structuredClone({
  profil: { sexe: 'femme', age: 30, taille_cm: 170, poids_kg: 60, activite: 1.5, oeufs_max_semaine: 4, soja_max_semaine: 3 },
  programme, aliments, recettes,
  sport: { met: { muscu: 3.5, rameur: 5, rapide: 7.3 }, semaines: [{ de: 1, a: 4, muscu_min: 60, rameur_min: 60, rapide_min: 0 }, { de: 5, a: 13, muscu_min: 120, rameur_min: 70, rapide_min: 10 }] },
  annee: { debut: '2027-01-04', hiver: saison, printemps: saison, ete: saison, automne: saison, fetes: [{ recette: 'galette_des_rois', jour: '01-06' }, { recette: 'galette_des_rois', paques: -47 }] },
});

/**
 * Joue `semaines` semaines, chaque soir pour le lendemain, en mangeant comme prévu.
 * travaille(n) : le jour n est-il travaillé ? Vérifie à chaque pas ce qui doit toujours être vrai.
 * Rend {semaines: [comptes], journees, perdues}.
 */
export function simulerRepas(contenu, { travaille, semaines, besoins = null, reglages = {}, debut = '2027-01-04' }) {
  const r = reglagesRepas(contenu, reglages);
  let stock = [], mange = [], perdues = 0;
  const comptes = [], journees = [];
  for (let n = 0; n < semaines * 7; n++) {
    const jour = ajouterJours(debut, n), type = travaille(n) ? 'travail' : 'libre';
    if (n % 7 === 0) comptes.push({ legumes_secs: 0, oeufs: 0, soja: 0, fromage: 0, repas: 0, meme_base: 0, lots: 0, placard: 0 });
    const c = comptes.at(-1), semaine = semaineRepas(contenu, jour);
    const j = prevoirJournee(contenu, { jour, type, stock, mange, reglages, besoins });
    assert.deepEqual(j.repas.map(x => x.moment), MOMENTS);
    for (const { portion } of j.a_sortir) stock = sortir(stock, portion, ajouterJours(jour, -1));
    const bases = [];
    for (const x of j.repas) {
      const recette = trouver(contenu, x.recette), a = apports(contenu, recette, x.sans);
      for (const k of ['legumes_secs', 'oeufs', 'soja', 'fromage']) c[k] += a[k];
      if (x.portion) {
        const p = stock.find(y => y.id === x.portion);
        assert.ok(p && p.limite >= jour && p.lieu === 'frigo', `${jour} : part absente, périmée ou encore gelée`);
      } else {
        assert.ok(['permanent', semaine.saison].includes(recette.saison), `${jour} : ${x.recette} hors saison`);
        for (const l of x.valeurs.ingredients) assert.ok((contenu.aliments[l.aliment].mois ?? [semaine.mois]).includes(semaine.mois), `${jour} : ${l.aliment} hors saison`);
      }
      if (PRINCIPAUX.includes(x.moment)) { bases.push(recette.base); c.repas++; c.placard += recette.type === 'placard'; }
      if (type === 'travail' && x.moment === 'dejeuner') {
        assert.ok(emportable(recette, r), `${jour} : ${x.recette} ne s'emporte pas`);
        assert.ok(x.portion || recette.type === 'placard' || recette.froid, `${jour} : cuisson un matin de travail`);
      }
      c.lots += x.cuisson?.parts >= 3;
    }
    ({ stock, mange } = apresJournee(contenu, { stock, mange }, j));
    c.meme_base += bases[0] === bases[1];
    const gardees = stock.filter(p => p.limite > jour);
    perdues += stock.length - gardees.length;
    stock = gardees;
    mange = mange.filter(m => m.jour >= ajouterJours(jour, -8));
    c.congelateur = stock.filter(p => p.lieu === 'congelateur').length;
    journees.push(j);
  }
  return { semaines: comptes, journees, perdues };
}
