import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contenu, programme } from './exemples/contenu.js';
import { muscu } from './exemples/journal.js';
import { etatInitial } from '../moteur/etat.js';
import { apresMuscu, effetCourbatures, estAllegee, niveauxApresTest, positionsDe, preparer, propositions, questionsAvant } from '../moteur/progression.js';

const semaine = (numero, mode = 'programme') => ({ mode, numero, ouverte: '2027-03-01', places: [] });
const J = ['2027-03-01', '2027-03-04', '2027-03-08', '2027-03-11', '2027-03-15'];
const HAUT = { pompes: [10, 10, 10] }, BAS = { pompes: [7, 7, 8] }, MOYEN = { pompes: [9, 9, 8] };
const LEGERES = { pectoraux: 'legeres' };

/** État après des muscus : liste de réglages, une par jour. */
function apres(seances, { sem = semaine(6), positions = {} } = {}) {
  const e = etatInitial();
  for (const [ex, position] of Object.entries(positions)) e.exercices[ex] = { position, reussis: 0, sous: 0, attente: null, derniers: null, fait: 1, bloque: false, douleur: null, douleurs: 0 };
  seances.forEach((s, i) => apresMuscu(contenu, e, muscu(J[i], 'A', { courbatures: i ? LEGERES : undefined, ...s }), sem));
  return e;
}
const proposer = (e, options = {}, sem = semaine(6)) => propositions(contenu, e, sem, { modele: 'A', jour: J[2], courbatures: LEGERES, ...options });
const resume = liste => liste.map(c => [c.ex, c.de, c.vers, c.sens]);

describe('courbatures', () => {
  const cas = [
    // réponse, jours, effet attendu
    ['finies_tot', 3, { facteur: 1 }], ['finies_tard', 5, { facteur: 0.5 }],
    ['encore', 7, { facteur: 0, attente: true }], ['encore', 8, { facteur: 0, consulter: true }],
    ['legeres', 2, { facteur: 1 }], ['genantes', 2, { facteur: 0.5, reserve: 2 }],
    ['fortes', 2, { facteur: 0 }], ['genantes', 8, { facteur: 0, consulter: true }], ['fortes', 8, { facteur: 0, consulter: true }],
    ['legeres', 9, { facteur: 1 }], ['finies_tard', 9, { facteur: 0.5 }], [undefined, 3, { facteur: 1 }],
  ];
  for (const [valeur, jours, attendu] of cas) test(`${valeur}, ${jours} jours`, () => assert.deepEqual(effetCourbatures(valeur, jours), attendu));
});

describe('avant une séance', () => {
  test('on demande les groupes travaillés la dernière fois, avec l’échelle de la semaine', () => {
    const e = apres([{ exercices: { pompes: [8], fentes: [8] } }]);
    const q = questionsAvant(contenu, e, semaine(3), J[1]);
    assert.deepEqual([q.jours, q.echelle, q.groupes], [3, 'debut', ['pectoraux', 'jambes']]);
    assert.equal(questionsAvant(contenu, e, semaine(5), J[1]).echelle, 'suite');
    assert.equal(questionsAvant(contenu, e, semaine(1, 'entretien'), J[1]).echelle, 'suite');
  });
  test('après plus de 14 jours, plus de question', () => {
    const e = apres([{}]);
    assert.equal(questionsAvant(contenu, e, semaine(5), '2027-03-15').groupes.length, 2);
    assert.deepEqual(questionsAvant(contenu, e, semaine(5), '2027-03-16').groupes, []);
  });
  test('séance allégée de 8 à 14 jours', () => {
    const e = apres([{}]);
    assert.deepEqual(['2027-03-08', '2027-03-09', '2027-03-15', '2027-03-16'].map(d => estAllegee(contenu, e, d)), [false, true, true, false]);
    assert.equal(estAllegee(contenu, etatInitial(), J[0]), false);
  });
});

describe('progression', () => {
  test('deux passages réussis de suite proposent l’étape suivante', () => {
    assert.deepEqual(resume(proposer(apres([{ exercices: HAUT }, { exercices: HAUT }]))), [['pompes', 0, 1, 'monter']]);
  });
  test('un seul passage, ou un passage moyen entre deux, ne suffit pas', () => {
    assert.deepEqual(proposer(apres([{ exercices: HAUT }])), []);
    assert.deepEqual(proposer(apres([{ exercices: HAUT }, { exercices: MOYEN }, { exercices: HAUT }]), { jour: J[3] }), []);
  });
  test('un passage sous la fourchette efface la réussite d’avant', () => {
    assert.deepEqual(proposer(apres([{ exercices: HAUT }, { exercices: BAS }, { exercices: HAUT }]), { jour: J[3] }), []);
  });
  test('des courbatures gênantes après le second passage l’annulent', () => {
    assert.deepEqual(proposer(apres([{ exercices: HAUT }, { exercices: HAUT }]), { courbatures: { pectoraux: 'genantes' } }), []);
  });
  test('« moins que prévu » en réserve n’est pas un passage réussi', () => {
    const moins = { exercices: HAUT, ressentis: { pompes: 'moins' } };
    assert.deepEqual(resume(proposer(apres([moins, moins], { positions: { pompes: 2 } }))), [['pompes', 2, 1, 'descendre']]);
  });
  test('un passage réduit ne compte pas', () => {
    const r = { exercices: HAUT, reduite: true };
    assert.deepEqual(proposer(apres([r, r])), []);
  });
  test('une série manquante empêche la réussite', () => {
    const s = muscu(J[1], 'A', { exercices: { pompes: [10, 10] }, courbatures: LEGERES });
    s.plan.pompes.series = 3;
    const e = apres([{ exercices: HAUT }]);
    apresMuscu(contenu, e, s, semaine(6));
    assert.deepEqual(proposer(e), []);
  });
  test('deux passages sous la fourchette proposent l’étape d’avant', () => {
    assert.deepEqual(resume(proposer(apres([{ exercices: BAS }, { exercices: BAS }], { positions: { pompes: 2 } }))), [['pompes', 2, 1, 'descendre']]);
    assert.deepEqual(proposer(apres([{ exercices: BAS }, { exercices: BAS }])), []);
  });
  test('la moitié des séries dans la fourchette suffit à y rester', () => {
    const s = { exercices: { pompes: [9, 7] } };
    assert.deepEqual(proposer(apres([s, s], { positions: { pompes: 2 } })), []);
  });
  test('refuser un changement demande un passage de plus, l’accepter repart du bas', () => {
    const e = apres([{ exercices: HAUT }, { exercices: HAUT }]);
    const [c] = proposer(e);
    const garde = preparer(contenu, e, { jour: J[2], courbatures: LEGERES, changements: [{ ...c, accepte: false }] });
    assert.deepEqual([garde.exercices.pompes.position, garde.exercices.pompes.reussis], [0, 1]);
    const change = preparer(contenu, e, { jour: J[2], courbatures: LEGERES, changements: [{ ...c, accepte: true }] });
    assert.deepEqual([change.exercices.pompes.position, change.exercices.pompes.reussis, change.exercices.pompes.derniers], [1, 0, null]);
  });
  test('sans la barre, les relevés de genoux restent au niveau 2 et ralentissent', () => {
    const s = { exercices: { releves_genoux: [10, 10] } };
    const e = apres([s, s], { positions: { releves_genoux: 1 } });
    const [c] = proposer(e);
    assert.deepEqual([c.ex, c.sens, c.de, c.vers, c.texteVers], ['releves_genoux', 'charge', 1, 1, 'descente en 3 secondes']);
    assert.deepEqual(resume(proposer(e, { materiel: { barre: true } })), [['releves_genoux', 1, 2, 'monter']]);
  });
  test('au sommet, la charge augmente', () => {
    const e = apres([{ exercices: HAUT }, { exercices: HAUT }], { positions: { pompes: 5 } });
    assert.equal(proposer(e)[0].texteVers, 'élastique plus fort');
  });
  test('rien pendant une reprise ni après 8 à 14 jours', () => {
    const e = apres([{ exercices: HAUT }, { exercices: HAUT }]);
    assert.deepEqual(proposer(e, {}, semaine(6, 'reprise')), []);
    assert.deepEqual(proposer(e, { jour: '2027-03-12' }), []);
  });
});

describe('semaines 1 à 4', () => {
  const debut = (numero, valeur, reste) => proposer(apres([{ exercices: HAUT }, { exercices: HAUT }], { sem: semaine(numero), ...reste }), { courbatures: { pectoraux: valeur } }, semaine(numero));
  test('seule la chaise est proposée, en semaine 3 ou 4, après des courbatures courtes', () => {
    assert.deepEqual([1, 2, 3, 4].map(n => debut(n, 'finies_tot').length), [0, 0, 1, 1]);
    assert.deepEqual(resume(debut(3, 'finies_tot')), [['pompes', 0, 1, 'monter']]);
    assert.deepEqual(debut(3, 'finies_tard'), []);
  });
  test('jamais plus haut que la chaise', () => assert.deepEqual(debut(4, 'finies_tot', { positions: { pompes: 1 } }), []));
  test('les séances réussies n’y comptent pas pour la suite', () => {
    const e = apres([{ exercices: HAUT }, { exercices: HAUT }], { sem: semaine(4) });
    assert.deepEqual(proposer(e, {}, semaine(5)), []);
  });
});

describe('tests', () => {
  test('pompes au sol : chaque résultat donne son étape', () => {
    const position = n => niveauxApresTest(programme, { pompes_sol: n }).pompes;
    assert.deepEqual([0, 4, 5, 9, 10, 13, 14, 19, 20].map(position), [1, 1, 2, 2, 3, 3, 4, 4, 5]);
  });
  test('gainage creux : 19, 20, 45 et 46 secondes', () => {
    const position = n => niveauxApresTest(programme, { gainage_creux_s: n }, { barre: true });
    assert.deepEqual([19, 20, 45, 46].map(n => position(n).gainage_creux), [0, 1, 1, 2]);
    assert.deepEqual([19, 20, 45, 46].map(n => position(n).releves_genoux), [0, 1, 1, 2]);
    assert.equal(niveauxApresTest(programme, { gainage_creux_s: 46 }).releves_genoux, 1);
  });
  test('tractions : 0, 5 et 6', () => {
    assert.deepEqual([0, 5, 6].map(n => niveauxApresTest(programme, { tractions: n }).tractions), [0, 1, 2]);
  });
  test('le test de départ ne change aucun niveau, le test complet si', () => {
    const e = etatInitial();
    apresMuscu(contenu, e, muscu(J[0], 'A', { tests: { gainage_creux_s: 50 } }), semaine(1));
    assert.deepEqual([e.exercices.gainage_creux, e.testMuscuDu, e.tests.length], [undefined, null, 1]);
    e.testMuscuDu = 'complet';
    apresMuscu(contenu, e, muscu(J[2], 'A', { tests: { gainage_creux_s: 50, pompes_sol: 12 } }), semaine(5));
    assert.deepEqual([e.exercices.gainage_creux.position, e.exercices.pompes.position, e.testMuscuDu], [2, 3, null]);
  });
  test('un test refusé n’est plus dû, un test remis le reste', () => {
    const essai = reste => { const e = etatInitial(); apresMuscu(contenu, e, muscu(J[0], 'A', reste), semaine(1)); return e.testMuscuDu; };
    assert.equal(essai({ tests_refuses: true }), null);
    assert.equal(essai({}), 'depart');
  });
  test('les pompes pieds surélevés suivent le niveau des pompes jusqu’à leur première fois', () => {
    const e = apres([], { positions: { pompes: 4 } });
    assert.equal(positionsDe(programme, e).pompes_pieds_sureleves, 1);
    e.exercices.pompes_pieds_sureleves = { position: 0, fait: 1 };
    assert.equal(positionsDe(programme, e).pompes_pieds_sureleves, 0);
  });
});

describe('douleur dans une articulation', () => {
  const avecDouleur = position => apres([{ douleurs: ['pompes'] }], { positions: { pompes: position } });
  const repondre = (e, reponse) => preparer(contenu, e, { jour: J[1], courbatures: LEGERES, reponses_douleur: { pompes: reponse } });
  test('la question est posée la fois suivante', () => {
    assert.deepEqual(questionsAvant(contenu, avecDouleur(2), semaine(6), J[1]).douleurs, ['pompes']);
  });
  test('disparue : une étape plus bas', () => {
    const e = repondre(avecDouleur(2), 'absente');
    assert.deepEqual([e.exercices.pompes.position, e.exercices.pompes.bloque], [1, false]);
  });
  test('disparue mais déjà au plus bas : pompes contre un mur, ou exercice retiré une semaine', () => {
    assert.equal(repondre(avecDouleur(0), 'absente').exercices.pompes.mur, true);
    const e = apres([{ exercices: { fentes: [8] }, douleurs: ['fentes'] }]);
    const suite = preparer(contenu, e, { jour: '2027-03-04', reponses_douleur: { fentes: 'absente' } });
    assert.equal(suite.exercices.fentes.retire, '2027-03-11');
  });
  test('encore présente, ou revenue : exercice bloqué', () => {
    assert.equal(repondre(avecDouleur(2), 'presente').exercices.pompes.bloque, true);
    const e = apres([{ douleurs: ['pompes'] }, { reponses_douleur: { pompes: 'absente' }, douleurs: ['pompes'] }], { positions: { pompes: 3 } });
    assert.equal(e.exercices.pompes.bloque, true);
  });
});

test('une douleur avant la première série finie est gardée, sans compter une muscu', () => {
  const e = apres([{ exercices: {}, prevues: 8, douleurs: ['pompes'] }]);
  assert.equal(e.exercices.pompes.douleur, J[0]);
  assert.notEqual(e.derniereMuscu, J[0]);
});
