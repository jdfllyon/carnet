import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { programme } from './exemples/contenu.js';
import { chargeDe, echelle, exercicesSeance, infosSemaine, numeroContenu, positionDe, positionMax } from '../moteur/programme.js';

const noms = (modele, numero, options) => exercicesSeance(programme, modele, numero, options).map(e => e.ex);
const un = (modele, numero, ex, options) => exercicesSeance(programme, modele, numero, options).find(e => e.ex === ex);

test('chaque semaine a ses réglages, une semaine absente est refusée', () => {
  assert.deepEqual([infosSemaine(programme, 4).reserve, infosSemaine(programme, 5).reserve, infosSemaine(programme, 5).tests, infosSemaine(programme, 6).tests], [5, 4, true, false]);
  assert.throws(() => infosSemaine(programme, 14), /semaine 14/);
});
test('hors programme, les séances sont celles de la dernière semaine de travail', () => {
  assert.equal(numeroContenu(programme, { mode: 'entretien', numero: 2 }), 12);
  assert.equal(numeroContenu(programme, { mode: 'cindy', numero: 5 }), 12);
  assert.equal(numeroContenu(programme, { mode: 'reprise', numero: 7 }), 7);
  assert.equal(numeroContenu(programme, { mode: 'reprise', numero: null }), 12);
});

describe('échelle des niveaux', () => {
  test('toutes les étapes, de la plus facile à la plus dure', () => {
    assert.deepEqual(echelle(programme, 'pompes').map(e => `${e.niveau}.${e.etape}`), ['1.1', '1.2', '1.3', '2.1', '2.2', '3.1']);
  });
  test('un niveau absent donne le plus proche en dessous', () => {
    assert.equal(positionDe(programme, 'pompes', 2, 2), 4);
    assert.equal(positionDe(programme, 'ecartes', 3), 1);
  });
  test('sans la barre, les relevés de genoux s’arrêtent au niveau 2', () => {
    assert.equal(positionMax(programme, 'releves_genoux'), 1);
    assert.equal(positionMax(programme, 'releves_genoux', { barre: true }), 2);
  });
  test('la charge dépend du niveau, ou vaut pour tous', () => {
    assert.deepEqual([chargeDe(programme, 'pompes', 4), chargeDe(programme, 'pompes', 5), chargeDe(programme, 'rowing_un_bras', 0), chargeDe(programme, 'fentes', 0)], [null, 'elastique', 'sac', null]);
  });
});

describe('exercices d’une séance', () => {
  test('le nombre de séries de la semaine l’emporte sur celui de l’exercice', () => {
    assert.deepEqual([1, 3, 6, 13].map(n => un('A', n, 'pompes').series), [2, 3, 3, 2]);
  });
  test('un exercice n’apparaît que dans ses semaines', () => {
    assert.equal(noms('A', 8).includes('ecartes'), false);
    assert.equal(noms('A', 9).includes('ecartes'), true);
    assert.equal(noms('A', 13).includes('ecartes'), false);
  });
  test('avec la barre, les tractions remplacent le rowing, sauf si elles sont nouvelles et que rien de nouveau n’est permis', () => {
    assert.equal(noms('A', 6, { materiel: { barre: true } })[1], 'tractions');
    assert.equal(noms('A', 6, { materiel: { barre: true }, connus: ['pompes', 'rowing_assis'] })[1], 'rowing_assis');
    assert.equal(un('A', 6, 'tractions', { materiel: { barre: true } }).min, 3);
  });
  test('sans tour d’élastique autour du pied, le rowing assis laisse place au sac à dos', () => {
    const e = un('A', 6, 'rowing_un_bras', { materiel: { elastique_tour_de_pied: false } });
    assert.deepEqual([e.par, e.min, e.max, e.series], ['bras', 8, 10, 3]);
    assert.equal(noms('A', 6, { materiel: { elastique_tour_de_pied: null } })[1], 'rowing_assis');
  });
  test('sans élastique : le remplaçant, ou rien ; les pompes restent au sol', () => {
    const sans = { elastiques: false };
    assert.deepEqual(noms('A', 9, { materiel: sans }), ['pompes', 'rowing_un_bras', 'fentes', 'releves_genoux']);
    assert.deepEqual([positionMax(programme, 'pompes', sans), positionMax(programme, 'pompes', { elastiques: true })], [4, 5]);
  });
});
