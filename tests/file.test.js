import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contenu } from './exemples/contenu.js';
import { faireMuscu, faireRameur, libre, muscu, rameur } from './exemples/journal.js';
import { ajouterJours } from '../moteur/dates.js';
import { avancer, enregistrer, etatInitial, rejouer } from '../moteur/etat.js';
import { limiteCourse, proposer } from '../moteur/file.js';
import { construireMuscu } from '../moteur/muscu.js';

const L = '2027-03-01';
const j = n => ajouterJours(L, n);

/** État prêt à ouvrir la semaine donnée au jour 0, quatre premiers rameurs faits, questionnaire rempli. */
function pret(numero, reste = {}) {
  const e = { ...etatInitial(), suivant: numero, testMuscuDu: null, questionnaire: { jour: j(-10), ouvert: true }, intenseVu: true, ...reste };
  Object.assign(e.rameur, { faites: 4, cran: 8, seances: [{ jour: j(-2), modele: 'E7', famille: 'coupures', duree_s: 2700, dos: 0, valide: true }] });
  e.tests = [{ jour: j(-2), type: 'rameur_10min_m', valeur: 2000 }, { jour: j(-2), type: 'pompes_sol', valeur: 12 }];
  return e;
}
const suite = (e, seances) => seances.reduce((etat, s) => enregistrer(contenu, etat, s), e);
const demander = (e, jour, options) => proposer(contenu, avancer(contenu, e, jour), jour, options);
const court = p => (p.choix.genre === 'muscu' ? p.choix.modele : p.choix.place ? p.choix.place[0].toUpperCase() : p.choix.genre);
const refus = (p, genre) => p.autres.find(x => x.place === genre && !x.permise)?.raison;
const complet = { exercices: { pompes: [8, 8, 8], fentes: [8, 8, 8] } };

test('sans questionnaire, les séances sont fermées', () => {
  const p = demander({ ...pret(1), questionnaire: null }, j(0));
  assert.deepEqual([p.ferme, p.choix, p.autres], ['questionnaire', null, []]);
});

describe('ordre des séances', () => {
  test('avant la première séance, la semaine à ouvrir est annoncée', () => {
    const p = demander(pret(1), j(0));
    assert.deepEqual([court(p), p.semaine.numero, p.faites, p.total], ['A', 1, 0, 4]);
  });
  test('le lendemain d’une muscu : le rameur', () => {
    const p = demander(suite(pret(2), [muscu(j(0), 'A')]), j(1));
    assert.deepEqual([court(p), p.faites, refus(p, 'muscu')], ['E', 1, 'un jour de repos entre deux muscus']);
  });
  test('endurance avant la troisième muscu, fractionné en dernier', () => {
    const base = [muscu(j(0), 'A', complet), muscu(j(2), 'B', complet)];
    assert.equal(court(demander(suite(pret(6), base), j(4))), 'E');
    const avecE = [...base, rameur(j(4), 'E4', 'technique')];
    assert.equal(court(demander(suite(pret(6), avecE), j(5))), 'A');
    assert.equal(court(demander(suite(pret(6), [...avecE, muscu(j(5), 'A', complet)]), j(6))), 'F');
  });
  test('après une muscu du jour : le rameur à enchaîner', () => {
    const p = demander(suite(pret(2), [muscu(j(0), 'A')]), j(0));
    assert.deepEqual([court(p), refus(p, 'muscu')], ['E', 'déjà une muscu aujourd’hui']);
  });
  test('un seul rameur par jour', () => {
    const p = demander(suite(pret(2), [muscu(j(0), 'A'), rameur(j(0), 'E4', 'technique')]), j(0));
    assert.deepEqual([p.choix.genre, refus(p, 'endurance')], ['libre', 'déjà un rameur aujourd’hui']);
  });
  test('semaine finie avant 7 jours : activité libre, avec le jour d’ouverture de la suivante', () => {
    const e = suite(pret(2), [muscu(j(0), 'A'), rameur(j(1), 'E4', 'technique'), muscu(j(2), 'B'), rameur(j(3), 'E2', 'cadence')]);
    const p = demander(e, j(4));
    assert.deepEqual([p.choix.genre, p.semaine, p.choix.ouverture], ['libre', null, j(7)]);
    assert.deepEqual([court(demander(e, j(7))), demander(e, j(7)).semaine.numero], ['A', 3]);
  });
});

describe('deux muscus de suite', () => {
  const apres = (numero, modeles) => suite(pret(numero), modeles.map(([n, m]) => muscu(j(n), m, complet)));
  test('dès la semaine 5, semaine ouverte depuis 5 jours et B manquante : permis', () => {
    const e = suite(pret(5), [rameur(j(0), 'E4', 'technique'), muscu(j(4), 'A', complet)]);
    const p = demander(e, j(5));
    assert.deepEqual([court(p), p.choix.lendemain], ['B', true]);
  });
  test('pas avant 5 jours, ni en semaines 1 à 4', () => {
    const e = numero => suite(pret(numero), [rameur(j(0), 'E4', 'technique'), muscu(j(3), 'A', complet)]);
    assert.equal(court(demander(e(5), j(4))), 'F');
    const debut = suite(pret(3), [rameur(j(0), 'E4', 'technique'), muscu(j(5), 'A', complet)]);
    assert.equal(court(demander(debut, j(6))), 'E');
  });
  test('la troisième muscu n’a jamais cette exception', () => {
    const e = suite(apres(6, [[0, 'A'], [5, 'B']]), []);
    assert.equal(court(demander(e, j(6))), 'E');
    assert.equal(refus(demander(e, j(6)), 'muscu'), 'un jour de repos entre deux muscus');
  });
});

describe('selon le temps', () => {
  test('20 min en semaine 2 : activité libre, et la muscu reste la prochaine', () => {
    const e = pret(2);
    assert.equal(demander(e, j(0), { minutes: 18 }).choix.genre, 'libre');
    assert.equal(refus(demander(e, j(0), { minutes: 18 }), 'muscu'), 'pas assez de temps');
    assert.equal(court(demander(e, j(1))), 'A');
  });
  test('0 min : repos', () => assert.equal(demander(pret(6), j(0), { minutes: 0 }).choix.genre, 'repos'));
  test('fractionné long avec 30 min : 20 min d’endurance, qui remplissent sa place', () => {
    const base = [muscu(j(0), 'A', complet), rameur(j(1), 'E4', 'technique', { duree_s: 2700 }), muscu(j(2), 'B', complet), muscu(j(4), 'A', complet)];
    const e = suite(pret(9), base), p = demander(e, j(5), { minutes: 30 });
    assert.deepEqual([p.choix.place, p.choix.duree_s, p.choix.modele[0]], ['fractionne', 1200, 'E']);
    assert.equal(suite(e, [faireRameur(j(5), p.choix)]).semaine, null);
  });
  test('24 min en semaine 6 : la version courte, si ses exercices sont connus', () => {
    const connue = suite(pret(5), [muscu(j(-7), 'B', complet)]);
    Object.assign(connue, { semaine: null, derniereOuverture: j(-7), suivant: 6 });
    const p = demander(connue, j(0), { minutes: 24 });
    assert.deepEqual([p.choix.genre, p.choix.version], ['muscu', '20']);
    assert.equal(refus(demander(pret(6), j(0), { minutes: 24 }), 'muscu'), 'aucun exercice possible');
    assert.equal(court(demander(pret(6), j(0), { minutes: 24 })), 'E');
  });
});

describe('ce que la proposition annonce', () => {
  test('durée, version et tests de la muscu', () => {
    const p = demander(pret(5, { tests: [] }), j(0));
    assert.deepEqual([p.choix.version, p.choix.tests], ['complete', []]);
    const e = pret(5);
    e.tests = [];
    assert.deepEqual(demander(e, j(0)).choix.tests, ['gainage_creux_s', 'pompes_sol']);
  });
  test('avertissement avant le premier fractionné, une seule fois', () => {
    const base = [muscu(j(0), 'A', complet), rameur(j(1), 'E4', 'technique'), muscu(j(2), 'B', complet)];
    const essai = vu => demander(suite(pret(5, { intenseVu: vu }), base), j(3)).choix;
    assert.deepEqual([essai(false).place, essai(false).avertir_intense, essai(true).avertir_intense], ['fractionne', true, false]);
    assert.equal(demander(suite(pret(5, { intenseVu: false }), base.slice(0, 1)), j(1)).choix.avertir_intense, false);
  });
  test('elle ne modifie pas l’état', () => {
    const e = pret(5), copie = structuredClone(e);
    proposer(contenu, e, j(0));
    assert.deepEqual(e, copie);
  });
});

describe('avec Cindy', () => {
  const cindy = () => pret(1, { mode: 'cindy' });
  test('Cindy d’abord, puis un jour sans muscu, sans exception', () => {
    const p = demander(cindy(), j(0));
    assert.deepEqual([p.choix.genre, p.choix.duree_min], ['cindy', 15]);
    const e = suite(cindy(), [{ id: 'c', jour: j(0), heure: '18:00:00', fin: 'x', genre: 'cindy', place: 'cindy', prevue_s: 600, faite_s: 600, tours: 5 }]);
    assert.equal(court(demander(e, j(1))), 'E');
    assert.equal(court(demander(e, j(2))), 'A');
  });
  test('la veille d’une Cindy, pas de muscu non plus', () => {
    const e = suite(cindy(), [muscu(j(0), 'A', complet)]);
    assert.equal(court(demander(e, j(1))), 'E');
    assert.equal(refus(demander(e, j(1)), 'cindy'), 'un jour de repos entre Cindy et une muscu');
    assert.equal(demander(e, j(2)).choix.genre, 'cindy');
  });
});

describe('course', () => {
  const course = (jour, distance_m, reste) => libre(jour, { activite: 'course', distance_m, ...reste });
  test('110 % de la plus longue sortie des 30 derniers jours', () => {
    assert.equal(limiteCourse([course(j(0), 5000), course(j(5), 3000)], j(30)), 5500);
    assert.equal(limiteCourse([course(j(0), 5000), course(j(5), 3000)], j(31)), 3300);
  });
  test('aucune sortie récente : pas de limite chiffrée', () => {
    assert.equal(limiteCourse([libre(j(0), { distance_m: 9000 }), course(j(1), 4000, { fin: null })], j(2)), null);
  });
});

test('trois semaines suivies depuis le journal donnent le même état que pas à pas', () => {
  let e = rejouer(contenu, { evenements: [{ id: 'q', jour: j(0), heure: '08:00:00', type: 'questionnaire', resultat: 'non' }] }, j(0));
  const seances = [];
  for (let n = 0; n < 21; n++) {
    e = avancer(contenu, e, j(n));
    const { choix, semaine } = proposer(contenu, e, j(n));
    if (!choix.place) continue;
    const s = choix.genre === 'muscu' ? faireMuscu(j(n), construireMuscu(contenu, e, { semaine, jour: j(n) })) : faireRameur(j(n), choix);
    seances.push(s);
    e = enregistrer(contenu, e, s);
  }
  const evenements = [{ id: 'q', jour: j(0), heure: '08:00:00', type: 'questionnaire', resultat: 'non' }];
  assert.deepEqual(rejouer(contenu, { seances, evenements }, j(21)), avancer(contenu, e, j(21)));
  assert.equal(e.historique.length, 3);
});
