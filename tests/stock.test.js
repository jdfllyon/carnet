import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aSurveiller, cuisiner, manger, sortir } from '../moteur/stock.js';
import { trouver } from '../moteur/energie.js';
import { contenuRepas } from './exemples/repas.js';

const contenu = contenuRepas(), LOT = trouver(contenu, 'mijote'), SALADE = trouver(contenu, 'salade_pois');
const JOUR = '2027-02-26';

test('un lot : deux parts au réfrigérateur pour 3 jours, deux au congélateur pour 2 mois', () => {
  const s = cuisiner([], LOT, JOUR);
  assert.deepEqual(s.map(p => [p.lieu, p.limite]), [['frigo', '2027-03-01'], ['frigo', '2027-03-01'], ['congelateur', '2027-04-27'], ['congelateur', '2027-04-27']]);
  assert.ok(s.every(p => p.recette === 'mijote' && p.cuisine_le === JOUR && p.mois === 2));
});
test('première semaine : trois parts à manger, une à congeler', () => {
  assert.deepEqual(cuisiner([], LOT, JOUR, { congeler: 1 }).map(p => p.lieu), ['frigo', 'frigo', 'frigo', 'congelateur']);
});
test('un plat qui ne se congèle pas reste au réfrigérateur, sans dépasser sa durée', () => {
  assert.deepEqual(cuisiner([], SALADE, JOUR, { congeler: 2 }).map(p => p.lieu), ['frigo', 'frigo']);
  assert.equal(cuisiner([], { ...SALADE, frigo_j: 9 }, JOUR)[0].limite, '2027-03-01');
  assert.equal(cuisiner([], { ...SALADE, frigo_j: 2 }, JOUR)[0].limite, '2027-02-28');
});
test('le stock donné n’est jamais modifié, et chaque part a son identifiant', () => {
  const a = cuisiner([], LOT, JOUR), b = cuisiner(a, LOT, JOUR);
  assert.equal(a.length, 4);
  assert.equal(new Set(b.map(p => p.id)).size, 8);
  assert.equal(manger(b, b[0]).length, 7);
  assert.equal(manger(b, b[0].id).some(p => p.id === b[0].id), false);
  assert.equal(b.length, 8);
});
test('manger une part déjà partie est une erreur', () => assert.throws(() => manger([], 'x'), /plus dans le stock/));
test('sortie du congélateur : à manger dans les deux jours, jamais au-delà de la première limite', () => {
  const s = cuisiner([], LOT, JOUR), p = s[3];
  const apres = sortir(s, p, '2027-03-10').find(x => x.id === p.id);
  assert.deepEqual([apres.lieu, apres.limite], ['frigo', '2027-03-12']);
  assert.equal(sortir(s, p, '2027-04-27').find(x => x.id === p.id).limite, '2027-04-27');
  assert.deepEqual(sortir(s, s[0], '2027-02-27'), s);
});
test('à surveiller : à jeter, dernier jour, bientôt', () => {
  const s = cuisiner(cuisiner([], LOT, JOUR), SALADE, '2027-02-25');
  assert.deepEqual(aSurveiller(s, '2027-02-27').map(x => x.verdict), ['bientot', 'bientot']);
  assert.deepEqual(aSurveiller(s, '2027-03-01').map(x => [x.verdict, x.jours]), [['a_jeter', -1], ['a_jeter', -1], ['dernier_jour', 0], ['dernier_jour', 0]]);
  assert.equal(aSurveiller(s, '2027-04-21').filter(x => x.portion.lieu === 'congelateur').length, 2);
});
