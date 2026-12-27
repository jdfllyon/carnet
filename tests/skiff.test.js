import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crans, decoder, encoder, lienSkiff, lireRetour, pourSkiff, recevoir, sortieLibre } from '../moteur/skiff.js';
import { clore } from '../moteur/suivi.js';
import { rejouer } from '../moteur/etat.js';
import { arretee } from '../moteur/horloge.js';
import { choisirRameur, segments } from '../moteur/rameur.js';
import { paquet } from './exemples/paquet.js';

const T = Date.UTC(2026, 11, 20, 10), MAINTENANT = T + 3600e3;
const segs = [
  { type: 'facile', nom: 'Facile', duree_s: 300, cadence: 18, effort: [2, 3], cran: { ecart: -2 } },
  { type: 'pause', nom: 'Debout', duree_s: 120, cadence: null, effort: null, cran: null },
  { type: 'test', nom: 'Test', duree_s: 600, cadence: null, effort: [6, 7], cran: { ecart: 0 } },
];
const seance = (plus = {}) => ({
  id: 'abc', jour: '2026-12-20', heure: '10:00:00', genre: 'rameur', place: 'endurance', modele: 'E1', nom: 'Vagues é', famille: 'x', premiere: null,
  prevue_s: 900, faite_s: 0, cran: 7, en_cours: { phase: 'skiff', segs, appuis: [], horloge: arretee(T), cran_max: 24 }, ...plus,
});
const retour = (plus = {}) => encoder({ v: 1, id: 'abc', sid: 's1', nom: 'Vagues', t: T, s: 880, m: 2100, w: 95, c: 20.4, test: 1450, ...plus });

test('le code fait l’aller et retour, accents compris, et tient dans une adresse', () => {
  const o = { nom: 'Échelle « œuf » 🌊', n: [1, 2] };
  assert.deepEqual(decoder(encoder(o)), o);
  assert.match(encoder(o), /^[\w-]+$/);
});

test('séance envoyée : durées, cadences, crans réglés, pause et test', () => {
  const m = pourSkiff(seance());
  assert.deepEqual([m.v, m.id, m.nom, m.d], [1, 'abc', 'Vagues é', 900]);
  assert.deepEqual(m.p, [
    { n: 'Facile', s: 300, c: [18, 18], e: 2.5, r: 5 },
    { n: 'Debout', s: 120, pause: 1 },
    { n: 'Test', s: 600, e: 6.5, r: 7, test: 1 },
  ]);
});

test('cran inconnu : rien d’imposé ; cran hors limites : ramené dans la console', () => {
  assert.equal('r' in pourSkiff(seance({ cran: null })).p[0], false);
  assert.match(pourSkiff(seance({ cran: null })).p[0].x, /ton cran − 2/);
  assert.equal(pourSkiff(seance({ cran: 1 })).p[0].r, 1);
});

test('étapes en mètres et échelle de coups : la consigne suit', () => {
  const x = { type: 'etape', nom: 'Étape', cadence: 20, effort: 3, cran: { ecart: 0 }, geste: true, duree_s: 300 };
  const e = seance();
  e.en_cours.segs = [{ ...x, distance_m: 700 }, { ...x, distance_m: 1400 }, { ...x, type: 'echelle', geste: false, distance_m: undefined, coups: 3 }];
  const { p } = pourSkiff(e);
  assert.deepEqual(p.map(y => y.m), [700, 700, undefined]);
  assert.match(p[2].x, /3 coups appuyés, 3 légers/);
});

test('toutes les séances du paquet s’envoient, sans perdre une seconde', () => {
  const etat = rejouer(paquet, { seances: [], evenements: [] }, '2026-12-20');
  for (const s of paquet.rameur.seances.filter(y => y.genre === 'endurance' && !y.avec_test)) {
    const l = segments(paquet, etat, { modele: s.id, duree_s: 1800, ecart_cran: 0, premiere: null });
    const e = seance({ prevue_s: 1800 });
    e.en_cours.segs = l;
    const m = pourSkiff(e);
    assert.ok(Math.abs(m.p.reduce((t, y) => t + (y.pause ? 0 : y.s), 0) - 1800) < 0.01, s.id);
    assert.ok(m.p.every(y => y.pause || (y.r >= 1 && y.r <= 24)), s.id);
  }
});

test('le lien vise Skiff, et revient dans Carnet si elle manque', () => {
  const l = lienSkiff(seance(), 'https://exemple.fr/carnet/#/avant/endurance');
  assert.match(l, /^intent:\/\/seance\?d=[\w-]+#Intent;scheme=skiff;package=fr\.skiff\.app;S\.browser_fallback_url=[^;]+;end$/);
  assert.ok(l.includes(encodeURIComponent('https://exemple.fr/carnet/#/skiff/absent')));
});

test('retour lu depuis un code seul, une adresse ou un texte collé', () => {
  const code = retour();
  for (const t of [code, `https://exemple.fr/carnet/#/skiff/${code}`, `  Ma séance : https://exemple.fr/carnet/#/skiff/${code}\n`]) {
    assert.deepEqual(lireRetour(t, MAINTENANT), { id: 'abc', sid: 's1', nom: 'Vagues', t: T, s: 880, sol: null, distance_m: 2100, watts: 95, cadence: 20, test_m: 1450 });
  }
});

test('retour douteux : refusé, ou privé de la valeur impossible', () => {
  for (const t of ['', null, 'absent', 'bonjour', encoder(null), encoder([1]), retour({ v: 2 }), retour({ s: 0 }), retour({ s: 1e6 }), retour({ s: '880' }), retour({ sid: '' }), retour({ sid: 4 }), retour({ t: T + 9e8 }), retour({ t: 0 })]) {
    assert.equal(lireRetour(t, MAINTENANT), null, String(t));
  }
  const r = lireRetour(retour({ m: -4, w: 5000, c: null, test: 'x', nom: 'a'.repeat(500), id: 7 }), MAINTENANT);
  assert.deepEqual([r.distance_m, r.watts, r.cadence, r.test_m, r.id], [null, null, null, null, null]);
  assert.equal(r.nom.length, 60);
});

test('séance prévue : le résultat remplit la fiche, puis la clôture', () => {
  const s = seance();
  recevoir(s, lireRetour(retour(), MAINTENANT));
  assert.equal(s.en_cours.phase, 'fin');
  s.en_cours.saisie.dos = 1;
  const f = clore(s, MAINTENANT);
  assert.deepEqual([f.faite_s, f.distance_m, f.watts, f.cadence, f.test_m, f.dos, f.skiff], [880, 2100, 95, 20, 1450, 1, 's1']);
  assert.equal(f.en_cours, undefined);
});

test('envoyée puis abandonnée : aucune trace', () => assert.equal(clore(seance(), MAINTENANT), null));

test('crans vus : seulement ceux des morceaux ramés', () => {
  const e = (absolu, duree_s) => ({ type: 'endurance', duree_s, cran: { absolu } });
  const l = [e(4, 240), { type: 'pause', duree_s: 120 }, e(6, 240), e(8, 240)];
  assert.deepEqual(crans(l, 300), [4, 6]);
  assert.deepEqual(crans(l, 720), [4, 6, 8]);
});

test('sortie libre : elle prend la place d’une endurance et compte comme un rameur', () => {
  const r = lireRetour(retour({ id: undefined, nom: 'L’orage' }), MAINTENANT);
  const s = sortieLibre(r, { place: 'endurance', effort: 4, dos: 0 });
  assert.deepEqual([s.genre, s.modele, s.nom, s.faite_s, s.prevue_s, s.skiff, s.effort, s.dos], ['rameur', 'skiff', 'Skiff, L’orage', 880, 880, 's1', 4, 0]);
  const q = { id: 'q', jour: s.jour, heure: '00:00:01', type: 'questionnaire', resultat: 'non' };
  const etat = rejouer(paquet, { seances: [{ ...s, id: 'z' }], evenements: [q] }, s.jour);
  assert.equal(etat.semaine.places.filter(p => p.seance === 'z' && p.genre === 'endurance').length, 1);
  assert.equal(etat.rameur.seances.length, 1);
  assert.equal(etat.rameur.faites, 0, 'les quatre premières séances restent à faire');
  assert.ok(choisirRameur(paquet, etat, { semaine: etat.semaine, jour: '2026-12-22' }));
});
