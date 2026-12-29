// Les repas pris dehors : un plat approchant, sa taille, ce qui l'accompagne, un nom libre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { contenuRepas } from './exemples/repas.js';
import { dejaDehors, EXTRAS_DEHORS, imageDehors, PLATS_DEHORS, repasDehors, TAILLES_DEHORS } from '../moteur/dehors.js';
import { avisJournee } from '../moteur/choix.js';
import { apresJournee, prevoirJournee } from '../moteur/repas.js';
import { totalJour } from '../moteur/saisie.js';
import { ajouterJours } from '../moteur/dates.js';

const c = contenuRepas(), LUNDI = '2027-01-04';
const plat = id => PLATS_DEHORS.find(p => p.id === id);

test('chaque plat a son image et des valeurs qui se tiennent', () => {
  assert.equal(new Set(PLATS_DEHORS.map(p => p.id)).size, PLATS_DEHORS.length);
  for (const p of PLATS_DEHORS) {
    assert.ok(existsSync(new URL(`../${imageDehors(p.id)}`, import.meta.url)), p.id);
    const { kcal, proteines, glucides, lipides, fibres } = p.valeurs;
    assert.ok(Math.abs(kcal - (4 * proteines + 4 * glucides + 9 * lipides + 2 * fibres)) < 25, p.id);
    assert.ok(kcal >= 400 && kcal <= 1000, p.id);
  }
  for (const x of EXTRAS_DEHORS) assert.ok(x.valeurs.kcal > 0 && x.valeurs.kcal < 450, x.id);
});

test('un plat, sa taille et ses accompagnements', () => {
  const e = repasDehors('diner', { plat: 'pizza' }), v = plat('pizza').valeurs;
  assert.deepEqual([e.moment, e.recette, e.dehors, e.nom], ['diner', null, 'pizza', 'Pizza']);
  assert.equal(e.valeurs.kcal, v.kcal);
  assert.equal(e.valeurs.proteines, v.proteines);
  assert.ok(!e.valeurs.au_moins.includes('proteines') && e.valeurs.au_moins.includes('fer'), 'le fer d’un restaurant ne se devine pas');
  const grosse = TAILLES_DEHORS.find(t => t.id === 'grosse').part, dessert = EXTRAS_DEHORS.find(x => x.id === 'dessert').valeurs;
  const f = repasDehors('diner', { plat: 'pizza', taille: 'grosse', extras: { dessert: 2, vin: 0 }, precision: '  Chez Léa ' });
  assert.ok(Math.abs(f.valeurs.kcal - (v.kcal * grosse + 2 * dessert.kcal)) < 1e-6);
  assert.equal(f.nom, 'Pizza (Chez Léa), dessert × 2');
  assert.deepEqual(f.extras, { dessert: 2 });
});

test('autre chose : son nom à soi, des calories estimées, les protéines restent inconnues', () => {
  assert.deepEqual(TAILLES_DEHORS.map(t => repasDehors('diner', { taille: t.id }).valeurs.kcal), [500, 750, 1000]);
  const e = repasDehors('diner', { precision: 'Raclette chez des amis', extras: { vin: 1 } });
  assert.equal(e.nom, 'Raclette chez des amis, verre de vin');
  assert.equal(e.valeurs.proteines, null);
  assert.equal(repasDehors('diner').nom, 'Repas dehors');
  const t = totalJour([e]);
  assert.ok(t.estimee && t.au_moins.includes('proteines'));
});

test('ce qui a été nommé revient en premier, une seule fois, le plus récent d’abord', () => {
  const j = (jour, moment, o) => ({ id: jour, jour, mange: { [moment]: repasDehors(moment, o) } });
  const journees = [j('2027-01-02', 'diner', { plat: 'pizza', precision: 'Léa' }), j('2027-01-05', 'dejeuner', { precision: 'Cantine' }), j('2027-01-06', 'diner', { plat: 'pizza', precision: 'Léa', taille: 'grosse' }),
    j('2027-01-07', 'diner', { plat: 'sushis' }), { id: '2027-01-08', jour: '2027-01-08' }];
  const l = dejaDehors(journees);
  assert.deepEqual(l.map(x => x.precision), ['Léa', 'Cantine']);
  assert.equal(l[0].taille, 'grosse');
  assert.deepEqual(repasDehors('diner', l[0]).valeurs, journees[2].mange.diner.valeurs);
  assert.equal(dejaDehors(journees, 1).length, 1);
});

test('une saisie de l’ancienne version reste lisible', () => {
  const ancienne = { moment: 'diner', dehors: 'normal', nom: 'Repas dehors, normal', valeurs: { kcal: 750 } };
  assert.equal(imageDehors(ancienne.dehors), null);
  assert.deepEqual(dejaDehors([{ id: 'x', jour: 'x', mange: { diner: ancienne } }]), []);
});

test('l’avis d’une journée avec un repas dehors ne gronde pas', () => {
  const j = prevoirJournee(c, { jour: LUNDI });
  const avis = o => avisJournee(c, j, { notes: { diner: repasDehors('diner', o) } });
  const gros = avis({ plat: 'burger', taille: 'grosse', extras: { dessert: 2, biere: 2 } });
  assert.equal(gros.niveau, 'moyen');
  assert.ok(gros.raisons.some(x => x.quoi === 'trop'));
  assert.ok(!avis({ precision: 'chez des amis' }).raisons.some(x => x.quoi === 'proteines'), 'inconnu ne veut pas dire trop peu');
});

test('un repas dehors annoncé d’avance ne se cuisine pas, et le lendemain se prévoit', () => {
  const jour = ajouterJours(LUNDI, 2), j = prevoirJournee(c, { jour });
  const note = { jour, ...repasDehors('diner', { plat: 'sushis' }) };
  const s = apresJournee(c, { stock: [], mange: [note] }, j);
  assert.equal(s.mange.filter(m => m.jour === jour).length, 4);
  assert.equal(s.mange.find(m => m.jour === jour && m.moment === 'diner').dehors, 'sushis');
  assert.equal(prevoirJournee(c, { jour: ajouterJours(jour, 1), ...s }).repas.length, 4);
  assert.equal(prevoirJournee(c, { jour: LUNDI, stock: [], mange: [note] }).repas.length, 4, 'la veille n’en est pas gênée');
});
