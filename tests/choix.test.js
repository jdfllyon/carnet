// Choisir ses plats : ce qui est proposé, l'avis sur la journée, et la correction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contenuRepas } from './exemples/repas.js';
import { avisJournee, choisir, corriger, options } from '../moteur/choix.js';
import { trouver } from '../moteur/energie.js';
import { MOMENTS, prevoirJournee } from '../moteur/repas.js';

const contenu = contenuRepas(), LUNDI = '2027-01-04';
const j = prevoirJournee(contenu, { jour: LUNDI });
const base = x => trouver(contenu, x.recette).base;

test('la journée composée par l’app est cohérente, et chaque moment garde un plat cohérent', () => {
  assert.deepEqual(avisJournee(contenu, j).raisons, []);
  for (const m of MOMENTS) {
    const l = options(contenu, j, m);
    assert.equal(l.filter(o => o.choisie).length, 1, m);
    assert.equal(l.find(o => o.choisie).repas.recette, j.repas.find(x => x.moment === m).recette);
    assert.equal(l[0].niveau, 'bon', m);
    assert.equal(new Set(l.map(o => o.recette.id)).size, l.length);
  }
});

test('choisir un plat garde les autres plats et règle les quantités', () => {
  for (const o of options(contenu, j, 'diner').filter(x => !x.choisie)) {
    assert.deepEqual(o.journee.repas.map(x => x.recette), j.repas.map(x => (x.moment === 'diner' ? o.recette.id : x.recette)));
    assert.ok(Math.abs(o.journee.total.kcal - o.journee.repas.reduce((t, x) => t + x.valeurs.kcal, 0)) < 0.01);
    if (o.niveau === 'bon') assert.ok(Math.abs(o.journee.ecart_kcal) <= 60.01 && o.journee.total.proteines >= j.besoins.proteines_min - 0.01);
  }
});

test('changer puis revenir rend la même journée', () => {
  const autre = options(contenu, j, 'diner').find(o => !o.choisie);
  const retour = options(contenu, autre.journee, 'diner', { seule: j.repas[3].recette })[0];
  assert.deepEqual(retour.journee.repas.map(x => x.recette), j.repas.map(x => x.recette));
  assert.ok(Math.abs(retour.journee.ecart_kcal) <= 60.01);
});

test('la même base midi et soir se dit, et se corrige', () => {
  const midi = j.repas.find(x => x.moment === 'dejeuner');
  const o = options(contenu, j, 'diner').find(x => x.recette.base === base(midi) && x.recette.id !== midi.recette);
  assert.ok(o.raisons.some(x => x.quoi === 'meme_base'));
  assert.notEqual(o.niveau, 'bon');
  const c = corriger(contenu, o.journee);
  assert.equal(avisJournee(contenu, c.journee).niveau, 'bon');
  assert.equal(corriger(contenu, j), null);
});

test('un plafond de la semaine dépassé est « à éviter »', () => {
  const o = options(contenu, j, 'diner').find(x => x.recette.base === 'soja');
  const mange = [1, 2, 3].map(n => ({ jour: LUNDI, moment: 'diner', recette: o.recette.id, valeurs: {}, n }));
  const jeudi = { ...o.journee, jour: '2027-01-07' };
  const avis = avisJournee(contenu, jeudi, { mange });
  assert.equal(avis.niveau, 'non');
  assert.ok(avis.raisons.some(x => x.quoi === 'soja' && x.compte > x.max));
});

test('un jour de travail, un plat qui ne s’emporte pas est « à éviter » ; un jour libre, non', () => {
  const o = options(contenu, j, 'dejeuner', { reglages: { cuisine: { micro_ondes_au_travail: false } } }).filter(x => !x.recette.froid);
  assert.ok(o.length && o.every(x => x.niveau === 'non' && x.raisons.some(y => y.quoi === 'emporter')));
  assert.ok(options(contenu, { ...j, type: 'libre' }, 'dejeuner').every(x => !x.raisons.some(y => y.quoi === 'emporter')));
});

test('un repas déjà noté ne bouge plus ; les autres rattrapent', () => {
  const matin = j.repas[0], notes = { petit_dejeuner: { ...matin, valeurs: { ...matin.valeurs, kcal: matin.valeurs.kcal + 120 } } };
  const autre = options(contenu, j, 'diner', { notes }).find(o => !o.choisie && o.niveau === 'bon');
  assert.deepEqual(autre.journee.repas[0], matin);
  const total = notes.petit_dejeuner.valeurs.kcal + autre.journee.repas.slice(1).reduce((t, x) => t + x.valeurs.kcal, 0);
  assert.ok(Math.abs(total - j.besoins.cible) <= 60.01);
});

test('ce qu’il faut acheter suit le placard ; un aliment refusé ne se propose pas', () => {
  const manque = placard => options(contenu, j, 'diner', { placard }).flatMap(o => o.a_racheter.map(a => a.aliment));
  assert.ok(!manque([]).includes('riz'));
  assert.ok(manque([{ id: 'riz', en_stock: false }]).includes('riz'));
  assert.ok(options(contenu, j, 'diner', { reglages: { soja_max: 0 } }).every(o => o.choisie || o.recette.base !== 'soja'));
  assert.equal(choisir(contenu, j, j.repas[3]).atteint, true);
});
