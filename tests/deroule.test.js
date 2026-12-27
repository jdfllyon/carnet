import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../moteur/horloge.js';
import { changements, dureeRamee, passerPause, situer } from '../moteur/deroule.js';

describe('horloge', () => {
  test('se calcule depuis le départ, pauses déduites', () => {
    let h = H.nouvelle(1000);
    assert.equal(H.ecoule(h, 61000), 60);
    h = H.arreter(h, 61000);
    assert.equal(H.ecoule(h, 999000), 60);
    assert.deepEqual(H.arreter(h, 70000), h);
    h = H.repartir(h, 161000);
    assert.equal(H.ecoule(h, 171000), 70);
    assert.equal(H.instant(h, 70), 171000);
  });
  test('prête mais pas partie', () => {
    const h = H.arretee(5000);
    assert.equal(H.ecoule(h, 90000), 0);
    assert.equal(H.ecoule(H.repartir(h, 90000), 91000), 1);
  });
  test('écriture des durées', () => {
    assert.deepEqual([0, 9, 60, 102, 1800, 3700].map(H.ecrireDuree), ['0:00', '0:09', '1:00', '1:42', '30:00', '61:40']);
  });
});

describe('rameur : où en est-on', () => {
  const s = (duree_s, reste = {}) => ({ type: 'endurance', duree_s, ...reste });
  const pause = (duree_s, reste = {}) => ({ type: 'pause', duree_s, ...reste });
  const segs = [s(300), pause(120, { refusable: true }), s(300)];

  test('segments à durée fixe', () => {
    assert.deepEqual(situer(segs, [], 0), { rang: 0, dans: 0, reste_s: 300, restant_s: 720, rame_s: 0, fini: false });
    assert.deepEqual(situer(segs, [], 310), { rang: 1, dans: 10, reste_s: 110, restant_s: 410, rame_s: 300, fini: false });
    assert.deepEqual(situer(segs, [], 420).rang, 2);
    const fin = situer(segs, [], 5000);
    assert.deepEqual([fin.fini, fin.rame_s, fin.restant_s], [true, 600, 0]);
  });
  test('des durées à virgule finissent quand même', () => {
    const tiers = [s(1000 / 3), s(1000 / 3), s(1000 / 3)];
    assert.equal(situer(tiers, [], 1000).fini, true);
    assert.ok(Math.abs(dureeRamee(tiers) - 1000) < 1e-6);
  });
  test('pause écourtée : la suite avance d’autant', () => {
    const court = passerPause(segs, 1, 10);
    assert.equal(situer(court, [], 310).rang, 2);
    assert.equal(segs[1].duree_s, 120);
    assert.equal(situer(court, [], 610).fini, true);
  });
  describe('étapes finies à l’appui', () => {
    const e = s(300, { geste: true }), etapes = [e, e, s(300)];
    test('elles ne finissent jamais seules', () => {
      const p = situer(etapes, [], 700);
      assert.deepEqual([p.rang, p.reste_s, p.restant_s], [0, null, 200]);
    });
    test('un appui passe à la suivante ; en avance, la fin s’allonge', () => {
      assert.equal(situer(etapes, [250], 260).rang, 1);
      const p = situer(etapes, [250, 500], 550);
      assert.deepEqual([p.rang, p.reste_s, p.fini], [2, 350, false]);
    });
    test('le temps total arrête la séance', () => {
      assert.equal(situer(etapes, [400], 900).fini, true);
      assert.equal(situer(etapes, [400], 900).rame_s, 900);
    });
    test('la pause debout ne compte pas dans le temps ramé', () => {
      const avec = [e, pause(120), e, s(300)];
      assert.deepEqual([situer(avec, [300], 420).rang, situer(avec, [300], 1019).fini, situer(avec, [300], 1020).fini], [2, false, true]);
      assert.equal(situer(avec, [], 900).fini, true);
    });
  });
  test('changements à venir, avec le type de ce qui commence', () => {
    assert.deepEqual(changements(segs, [], 310), [{ a_s: 420, vers: 2 }, { a_s: 720, vers: null }]);
    const e = s(300, { geste: true });
    assert.deepEqual(changements([e, s(300)], [], 100), [{ a_s: 600, vers: null }]);
  });
});
