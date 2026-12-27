// Chaque étape de chaque exercice a sa vidéo, sa vignette et une explication complète.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { contenu } from './exemples/contenu.js';
import { aExpliquer, EXPLICATIONS, gesteDe } from '../modules/gestes.js';
import { echelle } from '../moteur/programme.js';

const fichier = f => existsSync(new URL(`../demos/${f}`, import.meta.url));

test('chaque étape du programme a une démonstration et une explication', () => {
  const { programme } = contenu;
  const gestes = Object.keys(programme.exercices).flatMap(ex => echelle(programme, ex).map((_, i) => [ex, gesteDe(ex, i)]));
  for (const ex of ['rameur_facile', 'cercles_de_bras', 'pompes_contre_un_mur']) gestes.push([ex, gesteDe(ex)]);
  gestes.push(['squats', gesteDe('squats')], ['mur', gesteDe('pompes', 0, true)], ['rameur', gesteDe('rameur')]);
  for (const [ex, geste] of gestes) {
    assert.ok(EXPLICATIONS[geste], `${ex} : pas d’explication (${geste})`);
    assert.ok(fichier(`${geste}.webm`) && fichier(`${geste}.webp`), `${geste} : pas de vidéo`);
  }
});

test('une explication dit tout : placement, geste, souffle, erreurs, ressenti, version facile', () => {
  for (const [geste, x] of Object.entries(EXPLICATIONS)) {
    for (const cle of ['muscles', 'cle', 'souffle', 'sentir', 'facile']) assert.ok(x[cle]?.length > 3, `${geste} : ${cle}`);
    for (const cle of ['depart', 'geste', 'eviter']) assert.ok(x[cle].length >= 1 && x[cle].every(t => /[.!?]$/.test(t)), `${geste} : ${cle}`);
  }
});

test('expliqué les deux premières séances, puis plus, sauf si on le demande', () => {
  const faite = { fin: 'x', genre: 'muscu', series: [{ ex: 'fentes', position: 0, fait: 8 }] };
  assert.equal(aExpliquer('fente-arriere', { seances: [] }), true);
  assert.equal(aExpliquer('fente-arriere', { seances: [faite] }), true);
  assert.equal(aExpliquer('fente-arriere', { seances: [faite, faite] }), false);
  assert.equal(aExpliquer('fente-bulgare', { seances: [faite, faite] }), true, 'une étape nouvelle est un geste nouveau');
  assert.equal(aExpliquer('fente-arriere', { seances: [faite, faite], reglage: 'toujours' }), true);
  assert.equal(aExpliquer('fente-arriere', { seances: [], reglage: 'jamais' }), false);
  assert.equal(aExpliquer(null, { seances: [] }), false);
  const rame = { fin: 'x', genre: 'rameur' };
  assert.equal(aExpliquer('rameur', { seances: [rame], genre: 'rameur' }), true);
  assert.equal(aExpliquer('rameur', { seances: [rame, rame], genre: 'rameur' }), false);
});
