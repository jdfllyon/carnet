import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listeCourses } from '../moteur/courses.js';
import { semaineRepas } from '../moteur/repas.js';
import { cuisiner } from '../moteur/stock.js';
import { trouver } from '../moteur/energie.js';
import { contenuRepas } from './exemples/repas.js';

const contenu = contenuRepas(), semaine = semaineRepas(contenu, '2027-01-04');
const articles = blocs => Object.fromEntries(blocs.flatMap(b => b.articles.map(a => [a.aliment, a])));

test('trois blocs, chaque aliment à sa place', () => {
  const l = listeCourses(contenu, semaine);
  assert.deepEqual(l.map(b => b.id), ['placard', 'frais', 'fragile']);
  assert.ok(l[0].articles.some(a => a.aliment === 'pois') && l[1].articles.some(a => a.aliment === 'tofu') && l[2].articles.some(a => a.aliment === 'salade'));
});
test('paquets entiers, pièces entières, jamais moins que le besoin', () => {
  const a = articles(listeCourses(contenu, semaine));
  for (const x of Object.values(a)) assert.ok(x.achat_g >= x.besoin_g - 1 && x.besoin_g > 0, x.aliment);
  assert.equal(a.pois.achat_g % 500, 0);
  assert.equal(a.pomme.achat_g, a.pomme.pieces * 150);
  assert.equal(a.chou.achat_g % 50, 0);
  assert.equal(a.tomme.a_verifier, true);
  assert.deepEqual(a.tomme.produits, ['Tomme d’essai']);
});
test('les lots comptent quatre parts', () => {
  const a = articles(listeCourses(contenu, semaine, cuisiner([], trouver(contenu, 'mijote'), '2027-01-02')));
  // braisé : 4 parts ; tofu sauté : 1 part
  assert.equal(a.tofu.besoin_g, 5 * 180);
  // mijoté : 4 parts ; salade et bol : 1 part chacun ; les parts en stock ne redemandent pas de pois
  assert.equal(a.pois.besoin_g, 6 * 75);
});
test('ce qui est au placard ne s’achète pas', () => {
  const placard = [{ id: 'riz', en_stock: true }, { id: 'noix', en_stock: false }];
  const a = articles(listeCourses(contenu, semaine, [], placard));
  assert.equal(a.riz, undefined);
  assert.ok(a.noix);
});
test('sans parts cuites, les repas de placard des premiers jours sont dans la liste', () => {
  const sans = articles(listeCourses(contenu, semaine));
  assert.ok(sans.pois.recettes.includes('conserve'));
  const avec = articles(listeCourses(contenu, semaine, cuisiner([], trouver(contenu, 'mijote'), '2027-01-02')));
  assert.ok(!avec.pois.recettes.includes('conserve'));
});
test('les réglages valent pour la liste : ni œufs, ni soja, ni fromage refusés, et toujours 14 repas', () => {
  const de = reglages => articles(listeCourses(contenu, semaine, [], [], { reglages }));
  assert.ok(de({}).oeuf && de({}).tofu && de({}).tomme);
  assert.equal(de({ oeufs_max: 0 }).oeuf, undefined);
  assert.equal(de({ soja_max: 0 }).tofu, undefined);
  assert.equal(de({ sans: ['tomme'] }).tomme, undefined);
  assert.ok(de({ soja_max: 0 }).riz.besoin_g > 0.8 * de({}).riz.besoin_g);
});
test('sans congélateur, un lot ne fait que trois parts', () => {
  const a = articles(listeCourses(contenu, semaine, cuisiner([], trouver(contenu, 'mijote'), '2027-01-03'), [], { reglages: { cuisine: { congelateur: false } } }));
  assert.ok(a.tofu.besoin_g < 5 * 180);
});
test('une part périmée ne remplace pas un repas à acheter', () => {
  const vieilles = cuisiner([], trouver(contenu, 'mijote'), '2026-12-20', { congeler: 0 });
  assert.deepEqual(listeCourses(contenu, semaine, vieilles), listeCourses(contenu, semaine, []));
});
test('la quantité de féculent suit la cible', () => {
  const pour = cible => articles(listeCourses(contenu, semaine, [], [], { besoins: { cible, proteines: 110, proteines_min: 105 } })).riz.besoin_g;
  assert.ok(pour(2500) > pour(2000));
});
