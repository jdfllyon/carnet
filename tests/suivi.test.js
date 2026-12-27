import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../moteur/suivi.js';
import { arretee, repartir } from '../moteur/horloge.js';

const etape = (ex, serie, sur, reste = {}) => ({ ex, nom: ex, serie, sur, min: 8, max: 10, cible: 8, tenue: false, par: null, repos_s: 60, reserve: 5, position: 0, charge: null, ...reste });
const plan = () => [etape('pompes', 1, 2), etape('pompes', 2, 2, { cible: 9 }), etape('planche', 1, 1, { tenue: true, min: 20, max: 30, cible: 20 })];
const seance = (etapes = plan()) => ({
  id: 'x', jour: '2027-01-04', heure: '18:00:00', genre: 'muscu', prevues: etapes.length, series: [], ressentis: {}, douleurs: [],
  en_cours: S.debutSeries(etapes),
});
const T = 1_000_000;

describe('muscu', () => {
  test('valider écrit la série, lance le repos et prépare la suivante', () => {
    const s = seance();
    assert.equal(s.en_cours.valeur, 8);
    assert.equal(S.valider(s, 0, 9, T), true);
    const { heure, ...serie } = s.series[0];
    assert.match(heure, /^\d\d:\d\d:\d\d$/);
    assert.deepEqual(serie, { ex: 'pompes', serie: 1, sur: 2, min: 8, max: 10, tenue: false, cible: 8, fait: 9, charge: null, position: 0 });
    assert.deepEqual([s.en_cours.rang, s.en_cours.valeur, s.en_cours.repos_fin], [1, 9, T + 60000]);
  });
  test('un double appui ne compte qu’une fois', () => {
    const s = seance();
    S.valider(s, 0, 9, T);
    assert.equal(S.valider(s, 0, 9, T), false);
    assert.equal(s.series.length, 1);
  });
  test('la réserve se demande après la dernière série d’un exercice de répétitions, pas après une tenue', () => {
    const s = seance();
    S.valider(s, 0, 9, T); assert.equal(s.en_cours.question, null);
    S.valider(s, 1, 9, T); assert.equal(s.en_cours.question, 'pompes');
    S.ressentir(s, 'pompes', 'prevu');
    assert.deepEqual([s.ressentis, s.en_cours.question], [{ pompes: 'prevu' }, null]);
    S.valider(s, 2, 25, T);
    assert.deepEqual([s.en_cours.question, s.en_cours.phase, s.en_cours.repos_fin], [null, 'bilan', null]);
  });
  test('la question finale retient le bilan', () => {
    const s = seance([etape('pompes', 1, 1)]);
    S.valider(s, 0, 8, T);
    assert.equal(s.en_cours.phase, 'series');
    S.ressentir(s, 'pompes', 'moins');
    assert.equal(s.en_cours.phase, 'bilan');
  });
  test('passer une série ou tout l’exercice', () => {
    const s = seance();
    S.passer(s, 0); assert.deepEqual([s.en_cours.rang, s.series.length], [1, 0]);
    const t = seance();
    S.passerExercice(t, 'pompes'); assert.equal(t.en_cours.etapes[t.en_cours.rang].ex, 'planche');
    S.passerExercice(t, 'planche'); assert.equal(t.en_cours.phase, 'bilan');
  });
  test('passer la dernière série demande quand même la réserve si une autre est faite', () => {
    const s = seance();
    S.valider(s, 0, 8, T); S.passer(s, 1);
    assert.equal(s.en_cours.question, 'pompes');
  });
  test('douleur : l’exercice s’arrête, une seule fois dans la liste', () => {
    const s = seance();
    S.valider(s, 0, 8, T); S.douleur(s, 'pompes'); S.douleur(s, 'pompes');
    assert.deepEqual([s.douleurs, s.en_cours.etapes[s.en_cours.rang].ex, s.en_cours.question, s.series.length], [['pompes'], 'planche', null, 1]);
  });
  test('corriger la dernière série et régler le repos', () => {
    const s = seance();
    S.valider(s, 0, 8, T); S.corriger(s, 1); assert.equal(s.series[0].fait, 9);
    S.corriger(s, -20); assert.equal(s.series[0].fait, 0);
    S.reglerRepos(s, 15); assert.equal(s.en_cours.repos_fin, T + 75000);
  });
  test('la charge choisie suit l’exercice', () => {
    const s = seance([etape('rowing', 1, 2, { charge: { type: 'sac', derniere: 6 } }), etape('rowing', 2, 2, { charge: { type: 'sac', derniere: 6 } })]);
    assert.equal(S.chargeDe(s, 'rowing'), 6);
    S.charger(s, 'rowing', 8); S.valider(s, 0, 8, T);
    assert.deepEqual([s.series[0].charge, S.chargeDe(s, 'rowing')], [8, 8]);
  });
});

describe('clore une séance interrompue', () => {
  const fin = Date.parse('2027-01-04T18:30:00');
  test('muscu : gardée dès qu’il y a une série, un test ou une douleur', () => {
    assert.equal(S.clore(seance(), fin), null);
    const s = seance(); S.valider(s, 0, 8, T);
    const c = S.clore(s, fin);
    assert.deepEqual([c.fin, 'en_cours' in c, c.series.length], ['2027-01-04T18:30:00', false, 1]);
    assert.ok(S.clore({ ...seance(), douleurs: ['pompes'] }, fin));
    assert.ok(S.clore({ ...seance(), tests: { gainage_creux_s: 30 } }, fin));
  });
  const rameur = depuis => ({ genre: 'rameur', prevue_s: 600, faite_s: 0, en_cours: { segs: [{ type: 'facile', duree_s: 600 }], appuis: [], horloge: repartir(arretee(0), depuis) } });
  test('rameur : temps ramé au dernier signe de vie, rien sous une minute', () => {
    assert.equal(S.clore(rameur(fin - 400000), fin).faite_s, 400);
    assert.equal(S.clore(rameur(fin - 30000), fin), null);
  });
  test('rameur : la saisie de fin est gardée, le test refusé aussi', () => {
    const r = rameur(fin - 400000);
    r.en_cours.saisie = { distance_m: 2100, watts: null, sans_test: 'refuse' };
    const c = S.clore(r, fin);
    assert.deepEqual([c.distance_m, 'watts' in c, 'sans_test' in c, c.test_refuse], [2100, false, false, true]);
    r.en_cours.saisie.test_m = 2000;
    assert.deepEqual([S.clore(r, fin).test_m, S.clore(r, fin).test_refuse], [2000, undefined]);
  });
  test('Cindy : temps borné à la durée prévue', () => {
    const c = { genre: 'cindy', prevue_s: 600, tours: 3, en_cours: { phase: 'boucle', horloge: repartir(arretee(0), fin - 900000) } };
    assert.deepEqual([S.clore(c, fin).faite_s, S.clore(c, fin).tours], [600, 3]);
    assert.equal(S.clore({ genre: 'cindy', prevue_s: 600, tours: 0, en_cours: { phase: 'echauffement', horloge: arretee(0) } }, fin), null);
  });
});
