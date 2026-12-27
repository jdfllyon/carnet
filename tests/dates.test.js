import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ajouterJours, ecartJours, jourLocal, lundiDe, rangDansSemaine } from '../moteur/dates.js';

test('l’écart en jours ne varie pas au changement d’heure', () => {
  assert.equal(ecartJours('2027-03-27', '2027-03-29'), 2);
  assert.equal(ecartJours('2027-10-30', '2027-11-01'), 2);
  assert.equal(ecartJours('2027-03-29', '2027-03-27'), -2);
});
test('ajouter des jours passe les mois, les années et le 29 février', () => {
  assert.equal(ajouterJours('2027-12-30', 3), '2028-01-02');
  assert.equal(ajouterJours('2028-02-28', 1), '2028-02-29');
  assert.equal(ajouterJours('2027-03-28', 1), '2027-03-29');
});
test('le jour local reste le même à 23 h 59', () => {
  assert.equal(jourLocal(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
  assert.equal(jourLocal(new Date(2027, 0, 5, 0, 1)), '2027-01-05');
});
test('la semaine commence le lundi', () => {
  assert.equal(rangDansSemaine('2027-01-04'), 0);
  assert.equal(rangDansSemaine('2027-01-10'), 6);
  assert.equal(lundiDe('2027-01-10'), '2027-01-04');
});
