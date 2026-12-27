import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graduations, placer, seriesExercices, seriesRameur, troisiemeLecture } from '../moteur/series.js';
import { muscu, rameur } from './exemples/journal.js';

test('une valeur par séance et par exercice : la moyenne des séries, dans l’ordre', () => {
  const s = seriesExercices([
    muscu('2027-01-08', 'A', { exercices: { pompes: [9, 10] } }),
    muscu('2027-01-04', 'A', { exercices: { pompes: [8, 8] } }),
    { ...muscu('2027-01-10', 'A', { exercices: { pompes: [20, 20] } }), fin: undefined },
  ]);
  assert.deepEqual(s.pompes.map(p => [p.jour, p.valeur, p.position, p.tenue]), [['2027-01-04', 8, 0, false], ['2027-01-08', 9.5, 0, false]]);
});

test('rameur : distance, watts et test de 10 minutes, chacun quand il est noté', () => {
  const s = seriesRameur([
    rameur('2027-01-05', 'e1', 'E1', { distance_m: 5000, watts: 90 }),
    rameur('2027-01-04', 'test', 'test', { test_m: 1900 }),
    rameur('2027-01-06', 'e2', 'E2'),
  ]);
  assert.deepEqual(s.distance.map(p => p.valeur), [5000]);
  assert.deepEqual(s.watts.map(p => p.valeur), [90]);
  assert.deepEqual(s.test.map(p => [p.jour, p.valeur]), [['2027-01-04', 1900]]);
});

test('une troisième lecture du tour de taille au-delà de 1 cm d’écart', () => {
  assert.equal(troisiemeLecture(80, 81), false);
  assert.equal(troisiemeLecture(80, 81.1), true);
  assert.equal(troisiemeLecture(80, null), false);
});

test('les graduations sont des nombres ronds qui entourent les valeurs', () => {
  const g = graduations(63.2, 64.9, 2);
  assert.ok(g[0] <= 63.2 && g.at(-1) >= 64.9);
  assert.ok(g.at(-1) - g[0] >= 2, 'l’axe couvre au moins l’étendue demandée : le bruit ne paraît pas énorme');
  assert.ok(g.length >= 3 && g.length <= 6);
  assert.ok(g.every(x => Math.abs(x * 2 - Math.round(x * 2)) < 1e-9));
});

test('les points tiennent dans le cadre, le temps de gauche à droite et la valeur de bas en haut', () => {
  const p = placer([{ jour: '2027-01-01', valeur: 60 }, { jour: '2027-01-11', valeur: 62 }], { debut: '2027-01-01', fin: '2027-01-11', bas: 60, haut: 62, x0: 10, x1: 110, y0: 100, y1: 0 });
  assert.deepEqual(p.map(q => [q.x, q.y]), [[10, 100], [110, 0]]);
});
