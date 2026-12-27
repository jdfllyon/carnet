import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contenu } from './exemples/contenu.js';
import { etatInitial } from '../moteur/etat.js';
import { construireMuscu } from '../moteur/muscu.js';

const JOUR = '2027-03-10';
const semaine = (numero, reste = {}) => ({ mode: 'programme', numero, ouverte: '2027-03-08', places: [], ...reste });
const TOUS = ['pompes', 'rowing_un_bras', 'rowing_assis', 'fentes', 'releves_genoux', 'gainage_creux'];

/** Tous les exercices de base déjà faits, aucun test dû, dernière muscu il y a 3 jours. */
function etatAvec({ sem = semaine(6), connus = TOUS, exercices = {}, ...reste } = {}) {
  const e = { ...etatInitial(), semaine: sem, testMuscuDu: null, derniereMuscu: '2027-03-07', groupes: ['pectoraux', 'dos', 'jambes', 'abdos'], ...reste };
  for (const ex of [...connus, ...Object.keys(exercices)]) {
    e.exercices[ex] = { position: 0, reussis: 0, sous: 0, attente: null, derniers: null, fait: 1, bloque: false, douleur: null, douleurs: 0, ...exercices[ex] };
  }
  return e;
}
const construire = (e, options = {}) => construireMuscu(contenu, e, { semaine: e.semaine, modele: 'A', jour: JOUR, ...options });
const series = m => Object.fromEntries(Object.entries(m.plan).map(([ex, p]) => [ex, p.series]));
const reserves = m => Object.fromEntries(m.etapes.map(x => [x.ex, x.reserve]));
const ordre = m => m.etapes.map(x => `${x.ex} ${x.serie}/${x.sur}`);

describe('séance complète', () => {
  test('semaine 1 : deux séries de chaque, réserve 5, dans l’ordre', () => {
    const m = construire(etatAvec({ sem: semaine(1) }));
    assert.deepEqual(ordre(m), ['pompes 1/2', 'pompes 2/2', 'rowing_un_bras 1/2', 'rowing_un_bras 2/2', 'fentes 1/2', 'fentes 2/2', 'releves_genoux 1/2', 'releves_genoux 2/2']);
    assert.deepEqual([m.version, m.prevues, m.attente, new Set(m.etapes.map(x => x.reserve))], ['complete', 8, false, new Set([5])]);
    assert.equal(Object.values(m.plan).some(p => p.reduite), false);
  });
  test('durée : même calcul que le tableau du programme', () => {
    // 385 + 2 × (14 + 60) + 2 × (54 + 60) + 2 × (48 + 60) + 2 × (30 + 60) = 1 157 s
    assert.equal(construire(etatAvec({ sem: semaine(1) })).duree_min, 19);
    assert.equal(construire(etatAvec({ sem: semaine(3) })).duree_min, 26);
  });
  test('sans précision, la séance est celle qui suit', () => {
    assert.equal(construire(etatAvec({ modele: 'B' }), { modele: undefined }).modele, 'B');
  });
  test('la cible reprend la dernière fois, série par série, sans dépasser le haut', () => {
    const cibles = derniers => construire(etatAvec({ exercices: { pompes: { derniers } } })).etapes.filter(x => x.ex === 'pompes').map(x => x.cible);
    assert.deepEqual(cibles(null), [8, 8, 8]);
    assert.deepEqual(cibles([9, 8]), [9, 8, 8]);
    assert.deepEqual(cibles([12, 7, 9]), [10, 7, 9]);
  });
  test('sans élastique, les pompes se font à l’étape du dessous', () => {
    const e = etatAvec({ sem: semaine(6), exercices: { pompes: { position: 5 } } });
    const p = construire(e, { materiel: { elastiques: false } }).etapes.find(x => x.ex === 'pompes');
    assert.deepEqual([p.position, p.charge], [4, null]);
  });
  test('chaque série porte son niveau, sa charge et son côté', () => {
    const m = construire(etatAvec({ sem: semaine(1), exercices: { rowing_un_bras: { charge: '6 kg' } } }));
    const x = m.etapes.find(e => e.ex === 'rowing_un_bras');
    assert.deepEqual([x.nom, x.position, x.par, x.repos_s, x.tenue, x.charge], ['Rowing à un bras', 0, 'bras', 60, false, { type: 'sac', derniere: '6 kg' }]);
    assert.equal(m.etapes[0].charge, null);
  });
  test('un exercice nouveau est permis dans une séance normale', () => {
    assert.equal(series(construire(etatAvec({ sem: semaine(9) }))).ecartes, 2);
  });
  test('entretien et Cindy : la semaine 12, réserve 2 ; sans pompes avec Cindy', () => {
    const entretien = construire(etatAvec({ sem: semaine(2, { mode: 'entretien' }) }));
    assert.deepEqual(series(entretien), { pompes: 3, rowing_assis: 3, fentes: 3, ecartes: 2, releves_genoux: 3 });
    assert.equal(reserves(entretien).pompes, 2);
    const B = construire(etatAvec({ sem: semaine(2, { mode: 'cindy' }) }), { modele: 'B' });
    assert.deepEqual(Object.keys(series(B)), ['rowing_un_bras', 'fentes', 'gainage_creux']);
  });
});

describe('exercices arrêtés', () => {
  test('bloqué ou retiré jusqu’à une date', () => {
    assert.equal('fentes' in series(construire(etatAvec({ exercices: { fentes: { bloque: true } } }))), false);
    const retire = jour => 'fentes' in series(construire(etatAvec({ exercices: { fentes: { retire: jour } } })));
    assert.deepEqual([retire('2027-03-11'), retire('2027-03-10')], [false, true]);
  });
  test('pompes contre un mur : nommées comme telles, et sans effet sur la progression', () => {
    const m = construire(etatAvec({ exercices: { pompes: { douleur: '2027-03-07' } } }), { reponses_douleur: { pompes: 'absente' } });
    assert.deepEqual([m.etapes[0].nom, m.etapes[0].mur, m.plan.pompes.reduite], ['Pompes contre un mur', true, true]);
  });
});

describe('courbatures', () => {
  const debut = (valeur, jour = JOUR) => construire(etatAvec({ sem: semaine(3) }), { courbatures: { pectoraux: valeur, dos: 'finies_tot' }, jour });
  const suite = (valeur, jour = JOUR) => construire(etatAvec(), { courbatures: { pectoraux: valeur, dos: 'legeres' }, jour });
  test('semaines 1 à 4, finies tard : moitié des séries pour ce groupe seulement', () => {
    const m = debut('finies_tard');
    assert.deepEqual(series(m), { pompes: 2, rowing_un_bras: 3, fentes: 3, releves_genoux: 3 });
    assert.deepEqual([m.plan.pompes.reduite, m.plan.rowing_un_bras.reduite, reserves(m).pompes], [true, false, 5]);
  });
  test('semaines 1 à 4, encore là : toute la muscu attend', () => {
    const m = debut('encore');
    assert.deepEqual([m.attente, m.etapes, m.prevues], [true, [], 0]);
  });
  test('semaines 1 à 4, encore là après 7 jours : groupe arrêté, consulter', () => {
    const m = debut('encore', '2027-03-15');
    assert.deepEqual([m.attente, m.consulter, 'pompes' in m.plan, 'fentes' in m.plan], [false, ['pectoraux'], false, true]);
  });
  test('dès la semaine 5, gênantes : moitié des séries et réserve + 2 pour ce groupe', () => {
    const m = suite('genantes');
    assert.deepEqual([series(m).pompes, series(m).rowing_assis, reserves(m).pompes, reserves(m).rowing_assis], [2, 3, 5, 3]);
  });
  test('dès la semaine 5, fortes : le groupe ne travaille pas, le reste a lieu', () => {
    const m = suite('fortes');
    assert.deepEqual([m.attente, m.consulter, Object.keys(m.plan)], [false, [], ['rowing_assis', 'fentes', 'releves_genoux']]);
  });
  test('le lendemain d’une muscu, tout autre chose que des courbatures légères fait attendre', () => {
    const lendemain = c => construire(etatAvec({ derniereMuscu: '2027-03-09' }), { lendemain: true, courbatures: c }).attente;
    assert.deepEqual([lendemain({ pectoraux: 'legeres' }), lendemain({ pectoraux: 'legeres', dos: 'genantes' }), lendemain(undefined)], [false, true, false]);
  });
});

describe('réductions', () => {
  test('8 à 14 jours, dès la semaine 5 : une série de moins, réserve + 2, rien de nouveau', () => {
    const m = construire(etatAvec({ sem: semaine(9), derniereMuscu: '2027-02-28' }));
    assert.deepEqual(series(m), { pompes: 2, rowing_assis: 2, fentes: 2, releves_genoux: 2 });
    assert.deepEqual([reserves(m).pompes, m.plan.pompes.reduite], [5, true]);
  });
  test('8 à 14 jours, semaines 1 à 4 : une série de moins seulement, B garde ses exercices jamais faits', () => {
    const m = construire(etatAvec({ sem: semaine(1), derniereMuscu: '2027-02-28', connus: ['pompes'] }), { modele: 'B' });
    assert.deepEqual(series(m), { pompes: 1, rowing_assis: 1, fentes: 1, gainage_creux: 1 });
    assert.equal(reserves(m).pompes, 5);
  });
  test('retour de 10 jours et courbatures gênantes : la plus forte, jamais le produit', () => {
    const m = construire(etatAvec({ derniereMuscu: '2027-03-01' }), { courbatures: { pectoraux: 'legeres' } });
    assert.equal(series(m).pompes, 2);
    // 7 jours au plus pour que « gênantes » reste une réduction : la reprise joue ici le rôle du retour
    const r = construire(etatAvec({ sem: semaine(6, { mode: 'reprise', rang: 1, genre: 'courte' }) }), { courbatures: { pectoraux: 'genantes' } });
    assert.deepEqual([series(r).pompes, reserves(r).pompes], [2, 5]);
  });
  test('semaines de reprise : moitié puis 70 % des séries, réserve 4 au moins, rien de nouveau', () => {
    const reprise = rang => construire(etatAvec({ sem: semaine(9, { mode: 'reprise', rang, genre: 'courte' }), connus: [...TOUS, 'ecartes'] }));
    assert.deepEqual(series(reprise(1)), { pompes: 2, rowing_assis: 2, fentes: 2, ecartes: 1, releves_genoux: 2 });
    assert.deepEqual(series(reprise(2)), { pompes: 2, rowing_assis: 2, fentes: 2, ecartes: 1, releves_genoux: 2 });
    assert.equal(reserves(reprise(1)).pompes, 4);
    const sans = construire(etatAvec({ sem: semaine(9, { mode: 'reprise', rang: 1, genre: 'courte' }) }));
    assert.equal('ecartes' in sans.plan, false);
  });
  test('première semaine après une longue reprise : 80 % des séries', () => {
    const m = construire(etatAvec({ sem: semaine(9), facteur: 0.8 }));
    assert.deepEqual(series(m), { pompes: 2, rowing_assis: 2, fentes: 2, ecartes: 2, releves_genoux: 2 });
    assert.equal(m.plan.pompes.reduite, true);
  });
  test('jamais moins d’une série', () => {
    const m = construire(etatAvec({ sem: semaine(13), derniereMuscu: '2027-02-28' }), { courbatures: { pectoraux: 'finies_tard' } });
    assert.equal(series(m).pompes, 1);
  });
});

describe('versions courtes', () => {
  test('semaines 1, 2 et 13 : aucune', () => {
    for (const n of [1, 2, 13]) assert.equal(construire(etatAvec({ sem: semaine(n) }), { minutes: 15 }), null);
  });
  test('semaines 3 et 4 : deux séries', () => {
    const m = construire(etatAvec({ sem: semaine(3) }), { minutes: 20 });
    assert.deepEqual([m.version, m.duree_min, series(m).pompes, series(m).fentes], ['26', 19, 2, 2]);
    assert.equal(construire(etatAvec({ sem: semaine(3) }), { minutes: 18 }), null);
  });
  test('la complète si elle tient', () => assert.equal(construire(etatAvec(), { minutes: 45 }).version, 'complete'));

  // programme d'exemple allongé, pour que la séance complète dépasse 30 min
  const long = structuredClone(contenu);
  for (const modele of Object.values(long.programme.muscu.semaines_5_13)) for (const x of modele) x.repos_s = 120;
  const court = (e, options) => construireMuscu(long, e, { semaine: e.semaine, modele: 'A', jour: JOUR, ...options });

  test('20 min : trois tours pompes et dos en alternance, deux jambes, deux abdos', () => {
    const m = court(etatAvec(), { minutes: 20 });
    assert.deepEqual(ordre(m), ['pompes 1/3', 'rowing_assis 1/3', 'pompes 2/3', 'rowing_assis 2/3', 'pompes 3/3', 'rowing_assis 3/3', 'fentes 1/2', 'fentes 2/2', 'releves_genoux 1/2', 'releves_genoux 2/2']);
    assert.deepEqual([m.version, m.etapes[0].repos_s, m.etapes[6].repos_s], ['20', 60, 120]);
    assert.deepEqual([m.plan.pompes.reduite, m.plan.fentes.reduite], [false, true]);
    assert.deepEqual(m.echauffement, [{ ex: 'marche_sur_place', duree_s: 120 }]);
  });
  test('30 min : les écartés en plus s’ils sont connus, trois jambes, trois abdos', () => {
    const m = court(etatAvec({ sem: semaine(9), connus: [...TOUS, 'ecartes'] }), { minutes: 30 });
    assert.deepEqual([m.version, series(m)], ['30', { pompes: 3, rowing_assis: 3, ecartes: 2, fentes: 3, releves_genoux: 3 }]);
    assert.equal('ecartes' in court(etatAvec({ sem: semaine(9) }), { minutes: 30 }).plan, false);
  });
  test('de 20 à 29 min : version de 20 ; moins de 20 : rien', () => {
    assert.equal(court(etatAvec(), { minutes: 29 }).version, '20');
    assert.equal(court(etatAvec(), { minutes: 19 }), null);
  });
  test('en entretien aussi, même la première semaine', () => {
    assert.equal(court(etatAvec({ sem: semaine(1, { mode: 'entretien' }) }), { minutes: 20 }).version, '20');
  });
  test('avec des courbatures gênantes : la plus forte des réductions', () => {
    const m = court(etatAvec(), { minutes: 20, courbatures: { pectoraux: 'genantes' } });
    assert.deepEqual(ordre(m).slice(0, 5), ['pompes 1/2', 'rowing_assis 1/3', 'pompes 2/2', 'rowing_assis 2/3', 'rowing_assis 3/3']);
  });
});

describe('tests de force', () => {
  const types = m => m.tests.map(t => t.type);
  const complet = (reste = {}) => etatAvec({ sem: semaine(5), testMuscuDu: 'complet', ...reste });
  const recent = (type, jour) => ({ tests: [{ jour, type, valeur: 12 }] });

  test('au départ : le gainage creux seul, sans rien retirer à la séance A', () => {
    const m = construire(etatAvec({ sem: semaine(1), testMuscuDu: 'depart', derniereMuscu: null, connus: [] }));
    assert.deepEqual([types(m), m.prevues], [['gainage_creux_s'], 8]);
    assert.equal(m.duree_min, 21);
  });
  test('complet : gainage creux, pompes au sol à 2 en réserve ; tractions avec la barre', () => {
    const m = construire(complet());
    assert.deepEqual(m.tests.map(t => [t.type, t.ex, t.reserve]), [['gainage_creux_s', 'gainage_creux', null], ['pompes_sol', 'pompes', 2]]);
    assert.deepEqual(types(construire(complet(), { materiel: { barre: true } })), ['gainage_creux_s', 'pompes_sol', 'tractions']);
  });
  test('chaque test remplace une série de son exercice, qui ne compte pas pour la progression', () => {
    const A = construire(complet()), B = construire(complet(), { modele: 'B' });
    assert.deepEqual([series(A).pompes, series(A).releves_genoux, A.plan.pompes.reduite], [2, 3, true]);
    assert.deepEqual([series(B).pompes, series(B).gainage_creux], [2, 2]);
    assert.equal(A.etapes[0].sur, 2);
  });
  test('ils attendent si une réduction s’applique, ou en version courte', () => {
    assert.deepEqual(types(construire(complet({ derniereMuscu: '2027-02-28' }))), []);
    assert.deepEqual(types(construire(complet(), { courbatures: { dos: 'genantes' } })), []);
    assert.deepEqual(types(construire(complet({ facteur: 0.8 }))), []);
    assert.deepEqual(types(construire(complet(), { minutes: 20 })), []);
  });
  test('un test de moins de 21 jours n’est pas refait, ni celui d’un exercice bloqué', () => {
    assert.deepEqual(types(construire(complet(recent('gainage_creux_s', '2027-02-18')))), ['pompes_sol']);
    assert.deepEqual(types(construire(complet(recent('gainage_creux_s', '2027-02-17')))), ['gainage_creux_s', 'pompes_sol']);
    assert.deepEqual(types(construire(complet({ exercices: { pompes: { bloque: true } } }))), ['gainage_creux_s']);
  });
  test('avec les résultats, le reste de la séance passe aux nouveaux niveaux', () => {
    const m = construire(complet({ exercices: { pompes: { derniers: [10, 10, 10] } } }), { tests: { gainage_creux_s: 30, pompes_sol: 11 } });
    const pompes = m.etapes.filter(x => x.ex === 'pompes');
    assert.deepEqual(pompes.map(x => [x.position, x.cible]), [[3, 8], [3, 8]]);
    assert.equal(m.etapes.find(x => x.ex === 'releves_genoux').position, 1);
  });
  test('le résultat du départ ne change aucun niveau', () => {
    const m = construire(etatAvec({ sem: semaine(1), testMuscuDu: 'depart' }), { tests: { gainage_creux_s: 60 } });
    assert.equal(m.etapes.find(x => x.ex === 'releves_genoux').position, 0);
  });
  test('remis ou refusés, ils rendent leurs séries', () => {
    const m = construire(complet(), { tests: false });
    assert.deepEqual([m.tests, series(m).pompes], [[], 3]);
  });
  test('semaine pas encore ouverte : les tests de la semaine 5 sont déjà annoncés', () => {
    const e = etatAvec();
    e.semaine = null;
    assert.deepEqual(types(construire(e, { semaine: semaine(5) })), ['gainage_creux_s', 'pompes_sol']);
  });
  test('reprise longue : seulement à la dernière muscu de la seconde semaine', () => {
    const sem = (rang, seance) => semaine(9, { mode: 'reprise', rang, genre: 'longue', places: [{ genre: 'muscu', seance }, { genre: 'muscu', seance: null }] });
    const essai = (rang, seance) => types(construire(complet({ sem: sem(rang, seance) }))).length;
    assert.deepEqual([essai(1, 'x'), essai(2, null), essai(2, 'x')], [0, 0, 2]);
  });
});
