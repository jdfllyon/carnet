// Séries réglées semaine par semaine, tests d'un exercice absent de la séance, et remplacement sans élastique.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { programme as exemple } from './exemples/contenu.js';
import { exercicesSeance } from '../moteur/programme.js';
import { etatInitial } from '../moteur/etat.js';
import { construireMuscu } from '../moteur/muscu.js';
import { contenu } from './exemples/contenu.js';

const programme = structuredClone(exemple);
Object.assign(programme.exercices, {
  pousser: { nom: 'Pousser', groupe: 'pectoraux', niveaux: { 1: ['léger'] }, charge: 'elastique', sans_elastique: 'sac', consigne: '' },
  sac: { nom: 'Sac', groupe: 'pectoraux', niveaux: { 1: ['8 kg'] }, charge: 'sac', consigne: '' },
});
programme.muscu.semaines_1_4.A[0] = { ex: 'pousser', series_des: { 1: 1, 3: 2 }, reps: [10, 12], repos_s: 60 };
programme.muscu.semaines_1_4.B[0] = { ex: 'sac', reps: [8, 10], repos_s: 60 };
programme.muscu.semaines_5_13.A[0] = { ex: 'pousser', series_des: { 5: 2, 9: 3, 13: 1 }, reps: [10, 12], repos_s: 60 };
const premier = (numero, materiel) => exercicesSeance(programme, 'A', numero, { materiel })[0];

test('le nombre de séries suit la semaine et passe avant celui de la semaine', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8, 9, 12, 13].map(n => premier(n).series), [1, 1, 2, 2, 2, 2, 3, 3, 1]);
  assert.equal(exercicesSeance(programme, 'A', 3)[1].series, 3);
});

test('sans élastique, l’exercice laisse sa place et garde ses séries ; un élastique trop court ne change rien', () => {
  const x = premier(3, { elastiques: false });
  assert.deepEqual([x.ex, x.series, x.min], ['sac', 2, 8]);
  assert.equal(premier(3, { elastique_tour_de_pied: false }).ex, 'pousser');
});

test('une réduction vaut pour le muscle entier, même réparti sur deux exercices d’une série', () => {
  const deux = structuredClone(contenu);
  const pecs = deux.programme.muscu.semaines_1_4.A;
  pecs[0].series_des = { 1: 1, 3: 2 };
  pecs.push({ ex: 'ecartes', series_des: { 1: 1 }, reps: [10, 12], repos_s: 60 });
  const plan = (numero, options = {}, dernier = '2027-03-07') => {
    const e = { ...etatInitial(), derniereMuscu: dernier, groupes: ['pectoraux', 'dos', 'jambes', 'abdos'], semaine: { mode: 'programme', numero, ouverte: '2027-03-08', places: [] }, testMuscuDu: null };
    const p = construireMuscu(deux, e, { semaine: e.semaine, modele: 'A', jour: '2027-03-10', ...options }).plan;
    return [p.pompes?.series ?? 0, p.ecartes?.series ?? 0];
  };
  assert.deepEqual(plan(1), [1, 1]);
  assert.deepEqual(plan(1, { courbatures: { pectoraux: 'finies_tard' } }), [1, 0], 'courbatures finies tard : moitié');
  assert.deepEqual(plan(1, {}, '2027-02-28'), [1, 0], 'dix jours sans muscu : une série de moins');
  assert.deepEqual(plan(3, { courbatures: { pectoraux: 'finies_tard' } }), [1, 1], 'deux séries sur trois, comme avec un seul exercice');
});
