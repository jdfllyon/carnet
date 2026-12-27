import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contenuRepas } from './exemples/repas.js';
import { besoins } from '../moteur/energie.js';
import { journeesTypes } from '../moteur/courses.js';
import { prevoirJournee, semaineRepas } from '../moteur/repas.js';
import { cuisiner } from '../moteur/stock.js';
import { annuler, autreQuantite, dehors, aliment, autreRecette, saute, lundisDeLAnnee, noterEntree, partsManquantes, totalJour, TAILLES_DEHORS } from '../moteur/saisie.js';

const c = contenuRepas(), JOUR = '2027-01-04';
const vide = { stock: [], mange: [] };
const journee = () => prevoirJournee(c, { jour: JOUR, type: 'libre' });

test('noter puis annuler rend le stock d’avant', () => {
  const repas = journee().repas.find(r => r.cuisson?.parts > 1);
  const n = noterEntree(c, vide, JOUR, repas);
  assert.equal(n.stock.length, repas.cuisson.parts - 1);
  assert.equal(n.entree.moment, repas.moment);
  assert.equal(n.entree.nom, c.recettes.find(r => r.id === repas.recette).nom);
  assert.deepEqual(annuler(n.stock, n.entree), []);
});

test('annuler rend la part prise dans le stock', () => {
  const stock = cuisiner([], c.recettes.find(r => r.id === 'mijote'), '2027-01-03', { congeler: 0 });
  const repas = { moment: 'diner', recette: 'mijote', portion: stock[0].id, cuisson: null, mois: 1, valeurs: { kcal: 500, ingredients: [] }, sans: [] };
  const n = noterEntree(c, { stock, mange: [] }, JOUR, repas);
  assert.equal(n.stock.length, 3);
  assert.deepEqual(annuler(n.stock, n.entree).map(p => p.id).sort(), stock.map(p => p.id).sort());
});

test('autre quantité : valeurs et grammes à proportion', () => {
  const repas = journee().repas[0];
  const e = autreQuantite(repas, 0.5);
  assert.equal(e.part, 0.5);
  assert.ok(Math.abs(e.valeurs.kcal - repas.valeurs.kcal / 2) < 1e-6);
  assert.equal(e.valeurs.ingredients[0].g, repas.valeurs.ingredients[0].g / 2);
});

test('autre quantité d’un repas déjà noté : toujours par rapport au repas prévu', () => {
  const repas = { ...journee().repas[0], part: 0.8 };             // une collation proposée à 80 %
  const moitie = autreQuantite(repas, 0.5), apres = autreQuantite(moitie, 1.5);
  assert.ok(Math.abs(apres.valeurs.kcal - repas.valeurs.kcal * 1.5) < 1e-6);
  assert.ok(Math.abs(apres.part - 1.2) < 1e-9, 'la part sert au compte des œufs');
  assert.equal(apres.facteur, 1.5);
  assert.ok(Math.abs(autreQuantite(apres, 1).valeurs.kcal - repas.valeurs.kcal) < 1e-6);
});

test('un repas sauté compte zéro, sans rien d’inconnu', () => {
  const e = noterEntree(c, vide, JOUR, saute('collation')).entree;
  assert.equal(e.nom, 'Rien mangé');
  const t = totalJour([e]);
  assert.deepEqual([t.kcal, t.proteines, t.au_moins, t.estimee], [0, 0, [], false]);
});

test('repas dehors : calories estimées, le reste inconnu', () => {
  assert.deepEqual(TAILLES_DEHORS.map(t => t.kcal), [500, 750, 1000]);
  const e = dehors('diner', 'normal');
  assert.equal(e.recette, null);
  assert.equal(e.valeurs.kcal, 750);
  assert.equal(e.valeurs.proteines, null);
  const t = totalJour([e]);
  assert.equal(t.kcal, 750);
  assert.ok(t.estimee);
  assert.ok(t.au_moins.includes('proteines'));
});

test('un aliment de la table', () => {
  const e = aliment(c, 'collation', 'pomme', 200);
  assert.equal(e.valeurs.kcal, 100);
  assert.equal(e.nom, 'Pomme, 200 g');
  assert.ok(!totalJour([e]).estimee);
});

test('une autre recette prend la part cuite si elle existe', () => {
  const stock = cuisiner([], c.recettes.find(r => r.id === 'mijote'), '2027-01-03', { congeler: 0 });
  const e = autreRecette(c, { id: 'mijote', moment: 'diner', jour: JOUR, stock });
  assert.equal(e.portion, stock[0].id);
  assert.ok(e.valeurs.kcal > 0);
  assert.equal(noterEntree(c, { stock, mange: [] }, JOUR, e).stock.length, 3);
  const f = autreRecette(c, { id: 'omelette', moment: 'diner', jour: JOUR, stock: [] });
  assert.equal(noterEntree(c, vide, JOUR, f).stock.length, 0);
});

test('une journée sans saisie n’a pas de total', () => assert.equal(totalJour([]), null));

test('une part prévue qui n’est plus là', () => {
  const j = { repas: [{ moment: 'diner', recette: 'mijote', portion: 'x' }] };
  assert.ok(partsManquantes(j, [], []));
  assert.ok(!partsManquantes(j, [{ id: 'x' }], []));
  assert.ok(!partsManquantes(j, [], [{ moment: 'diner' }]));
});

test('52 lundis à partir du début du plan', () => {
  const l = lundisDeLAnnee(c, '2026-12-27');
  assert.equal(l.length, 52);
  assert.deepEqual([l[0], l[51]], ['2027-01-04', '2027-12-27']);
  assert.equal(lundisDeLAnnee(c, '2028-03-01')[0], '2028-01-03');
});

test('les journées types d’une semaine servent à l’année', () => {
  const b = besoins(c.profil, 100);
  const j = journeesTypes(c, semaineRepas(c, JOUR), b);
  assert.equal(j.length, 7);
  for (const x of j) assert.equal(x.repas.length, 4);
  assert.ok(Math.abs(j[0].total.kcal - b.cible) < 100);
});
