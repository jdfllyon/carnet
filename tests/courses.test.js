import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assaisonnements, listeCourses } from '../moteur/courses.js';
import { apresJournee, prevoirJournee } from '../moteur/repas.js';
import { ajouterJours } from '../moteur/dates.js';
import { cuisiner } from '../moteur/stock.js';
import { quantites, trouver, valeurs } from '../moteur/energie.js';
import { contenuRepas } from './exemples/repas.js';

const contenu = contenuRepas();
const articles = blocs => Object.fromEntries(blocs.flatMap(b => b.articles.map(a => [a.aliment, a])));
const MIJOTE = trouver(contenu, 'mijote');

/** Les menus de `n` jours, comme l'app les prévoit. */
function menus(jour, n, { stock = [], mange = [], ...reste } = {}) {
  const liste = [];
  for (let i = 0; i < n; i++) {
    const j = prevoirJournee(contenu, { jour: ajouterJours(jour, i), stock, mange, ...reste });
    ({ stock, mange } = apresJournee(contenu, { stock, mange }, j));
    liste.push(j);
  }
  return liste;
}
const repas = (id, champs = {}) => ({ moment: 'diner', recette: id, mois: 1, portion: null, cuisson: { parts: 1, congeler: 0 }, crans: 2, sans: [], valeurs: valeurs(contenu, trouver(contenu, id), { mois: 1 }), ...champs });
const jour = (...liste) => [{ jour: '2027-01-04', repas: liste }];
const semaine = menus('2027-01-04', 7);

test('quatre rayons, chaque aliment à sa place', () => {
  const l = listeCourses(contenu, semaine);
  assert.deepEqual(l.map(b => b.id), ['primeur', 'frais', 'surgele', 'placard']);
  const rayon = Object.fromEntries(l.flatMap(b => b.articles.map(a => [a.aliment, b.id])));
  assert.equal(rayon.pois, 'placard');
  assert.equal(rayon.tofu, 'frais');
  assert.equal(rayon.chou, 'primeur');
  const a = articles(listeCourses(contenu, jour(repas('omelette'))));
  assert.equal(a.salade.besoin_g, 100);
  assert.equal(a.salade.fragile, true);
  assert.equal(a.oeuf.fragile, false);
});
test('tout ce que le menu demande est dans la liste, et rien d’autre', () => {
  const a = articles(listeCourses(contenu, semaine));
  const demandes = new Set(semaine.flatMap(j => j.repas).flatMap(x => x.valeurs.ingredients.map(l => l.aliment)));
  assert.deepEqual(Object.keys(a).sort(), [...demandes].sort());
});
test('paquets entiers, pièces entières, jamais moins que le besoin', () => {
  const a = articles(listeCourses(contenu, semaine));
  for (const x of Object.values(a)) assert.ok(x.achat_g >= x.besoin_g - 1 && x.besoin_g > 0, x.aliment);
  assert.equal(a.pois.achat_g % 500, 0);
  assert.equal(a.pomme.achat_g, a.pomme.pieces * 150);
  assert.equal(a.chou.achat_g % 50, 0);
  const o = articles(listeCourses(contenu, jour(repas('omelette')))).oeuf;
  assert.deepEqual([o.pieces, o.paquets, o.achat_g], [2, 1, 300]);
  const t = articles(listeCourses(contenu, jour(repas('gratin')))).tomme;
  assert.equal(t.a_verifier, true);
  assert.deepEqual(t.produits, ['Tomme d’essai']);
});
test('un lot s’achète en entier le jour où il se cuisine, féculent des autres parts à part', () => {
  const a = articles(listeCourses(contenu, jour(repas('mijote', { cuisson: { parts: 4, congeler: 2 } }))));
  assert.equal(a.pois.besoin_g, 4 * 75);
  assert.equal(a.riz.besoin_g, 60);
});
test('le féculent cuit dans le plat compte pour tout le lot, le fromage du service pour la seule part mangée', () => {
  assert.equal(articles(listeCourses(contenu, jour(repas('tarte', { cuisson: { parts: 4, congeler: 2 } })))).pate.besoin_g, 4 * 60);
  const soupe = articles(listeCourses(contenu, jour(repas('soupe', { cuisson: { parts: 4, congeler: 2 } }))));
  assert.equal(soupe.pois.besoin_g, 4 * 75);
  assert.equal(soupe.tomme.besoin_g, 20);
});
test('une part déjà cuite ne demande que son accompagnement', () => {
  const part = id => articles(listeCourses(contenu, jour(repas(id, { portion: 'p', cuisson: null }))));
  assert.deepEqual(Object.keys(part('mijote')), ['riz']);
  assert.deepEqual(Object.keys(part('soupe')).sort(), ['riz', 'tomme']);
  assert.deepEqual(Object.keys(part('tarte')), ['skyr']);
});
test('sur deux semaines, chaque part cuisinée est achetée une fois', () => {
  const quinze = menus('2027-01-04', 14, { stock: cuisiner([], MIJOTE, '2027-01-03') });
  const parts = quinze.flatMap(j => j.repas).filter(x => !x.portion && trouver(contenu, x.recette).ingredients.some(i => i.aliment === 'pois')).reduce((n, x) => n + (x.cuisson?.parts ?? 1), 0);
  assert.ok(quinze.flatMap(j => j.repas).some(x => x.portion));
  assert.equal(articles(listeCourses(contenu, quinze)).pois.besoin_g, parts * 75);
});
test('ce qui est au placard ne s’achète pas', () => {
  const a = articles(listeCourses(contenu, semaine, [{ id: 'riz', en_stock: true }, { id: 'noix', en_stock: false }]));
  assert.equal(a.riz, undefined);
  assert.ok(a.noix);
});
test('un repas sans recette, ou aucun repas, ne casse rien', () => {
  assert.deepEqual(listeCourses(contenu, jour({ moment: 'diner', recette: null, valeurs: null })).flatMap(b => b.articles), []);
  assert.deepEqual(listeCourses(contenu, []).flatMap(b => b.articles), []);
});
test('les quantités d’un repas sont celles de son menu, pas celles de la fiche', () => {
  const x = repas('bol_pois', { crans: 4, valeurs: valeurs(contenu, trouver(contenu, 'bol_pois'), { crans: 4, mois: 1 }) });
  assert.equal(articles(listeCourses(contenu, jour(x))).riz.besoin_g, 120);
  assert.equal(quantites(trouver(contenu, 'bol_pois')).find(l => l.aliment === 'riz').g, 60);
});
test('les assaisonnements viennent des étapes des plats à cuisiner', () => {
  const c = contenuRepas(), avec = (id, etapes) => { trouver(c, id).etapes = etapes; };
  avec('bol_pois', ['Faire revenir avec l’ail, le curry doux et du cumin.', 'Saler, poivrer. Le détail du travail ne compte pas.']);
  avec('omelette', ['Ajouter du paprika fumé doux et de l’ail.']);
  avec('mijote', ['Ajouter du thym.']);
  const de = (...liste) => assaisonnements(c, jour(...liste)).map(a => a.nom);
  assert.deepEqual(de(repas('bol_pois'), repas('omelette')), ['Ail', 'Cumin', 'Curry doux', 'Paprika fumé doux', 'Sel et poivre']);
  assert.deepEqual(de(repas('mijote', { portion: 'p', cuisson: null })), []);
  assert.deepEqual(de(repas('omelette')), ['Ail', 'Paprika fumé doux', 'Sel et poivre']);
  assert.ok(assaisonnements(c, jour(repas('omelette'))).every(a => a.aliment.startsWith('epice_')));
});
