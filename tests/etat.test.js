import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contenu } from './exemples/contenu.js';
import { libre, muscu, rameur } from './exemples/journal.js';
import { ajouterJours } from '../moteur/dates.js';
import { positionsDe } from '../moteur/progression.js';
import { appliquer, avancer, cindyPossible, enregistrer, etatInitial, peutOuvrir, rejouer, seancesOuvertes } from '../moteur/etat.js';

const L = '2027-01-04';
const j = n => ajouterJours(L, n);
const etat = (seances, jour, evenements = []) => rejouer(contenu, { seances, evenements }, jour);
const vieux = { modele: 'E4', famille: 'technique' };

/** A et B, à 3 jours d'écart, chaque semaine de 1 à n. */
const semainesFaites = n => Array.from({ length: n }, (_, i) => [
  muscu(j(7 * i), 'A'), muscu(j(7 * i + 3), 'B'),
]).flat();

describe('la semaine de programme', () => {
  test('elle s’ouvre à la première séance', () => {
    assert.equal(etat([], j(0)).semaine, null);
    const e = etat([muscu(j(0), 'A')], j(0));
    assert.deepEqual([e.semaine.numero, e.semaine.ouverte], [1, j(0)]);
  });
  test('elle se ferme dès que tout est fait, la suivante attend 7 jours', () => {
    const seances = [muscu(j(0), 'A'), rameur(j(1), 'cran', 'crans'), muscu(j(2), 'B'), rameur(j(3), 'test', 'test')];
    const e = etat(seances, j(3));
    assert.equal(e.semaine, null);
    assert.equal(e.suivant, 2);
    assert.equal(peutOuvrir(e, j(6)), false);
    assert.equal(peutOuvrir(e, j(7)), true);
  });
  test('après 7 jours, A et B suffisent à la fermer', () => {
    const seances = [muscu(j(0), 'A'), muscu(j(2), 'B')];
    assert.equal(etat(seances, j(6)).semaine.numero, 1);
    assert.equal(etat(seances, j(7)).semaine, null);
    assert.equal(etat(seances, j(7)).suivant, 2);
  });
  test('sans B, elle reste ouverte au-delà de 7 jours', () => {
    const e = etat([muscu(j(0), 'A'), rameur(j(1), 'cran', 'crans')], j(8));
    assert.equal(e.semaine.numero, 1);
    assert.equal(e.modele, 'B');
  });
  test('une séance à moins de la moitié des séries ne compte pas', () => {
    const court = faits => muscu(j(0), 'A', { exercices: { pompes: faits }, prevues: 4 });
    const e = etat([court([8])], j(0));
    assert.deepEqual([e.modele, e.semaine.places[0].seance], ['A', null]);
    assert.equal(etat([court([8, 8])], j(0)).modele, 'B');
  });
  test('un rameur à moins de la moitié du temps ne compte pas', () => {
    const fait = faite_s => etat([rameur(j(0), 'E4', 'technique', { faite_s })], j(0)).semaine.places.some(p => p.seance);
    assert.deepEqual([fait(899), fait(900)], [false, true]);
  });
  test('A et B alternent même d’une semaine à l’autre', () => {
    const e = etat(semainesFaites(5).concat(muscu(j(35), 'A'), muscu(j(37), 'B'), muscu(j(39), 'A')), j(42));
    assert.equal(e.suivant, 7);
    assert.equal(e.modele, 'B');
  });
  test('une activité libre n’ouvre rien, une course peut remplacer l’endurance', () => {
    assert.equal(etat([libre(j(0))], j(0)).semaine, null);
    const e = etat([libre(j(0), { activite: 'course', remplace_endurance: true })], j(0));
    assert.deepEqual(e.semaine.places.filter(p => p.seance).map(p => p.genre), ['endurance']);
  });
});

describe('le journal', () => {
  test('supprimer une séance rend l’état d’avant', () => {
    const [a, b] = [muscu(j(0), 'A'), muscu(j(2), 'B')];
    assert.deepEqual(etat([a], j(3)), etat([a, b].filter(s => s !== b), j(3)));
    assert.notDeepEqual(etat([a, b], j(3)), etat([a], j(3)));
  });
  test('l’ordre de saisie ne change rien', () => {
    const s = semainesFaites(2);
    assert.deepEqual(etat(s.toReversed(), j(14)), etat(s, j(14)));
  });
  test('une séance en cours ne compte pas encore', () => {
    assert.deepEqual(etat([muscu(j(0), 'A', { fin: null })], j(0)), etat([], j(0)));
  });
  test('une séance finie après minuit garde le jour de son début', () => {
    const e = etat([muscu(j(0), 'A', { heure: '23:40:00', fin: `${j(1)}T00:20:00` })], j(1));
    assert.equal(e.derniereMuscu, j(0));
  });
  test('deux événements de la même seconde se rejouent dans l’ordre des gestes', () => {
    const a = { id: 'z', jour: j(0), heure: '08:00:00', instant: Date.parse(`${j(0)}T08:00:00`) + 100, type: 'blocage', ex: 'pompes' };
    const b = { id: 'a', jour: j(0), heure: '08:00:00', instant: a.instant + 300, type: 'deblocage', ex: 'pompes' };
    for (const evts of [[a, b], [b, a]]) assert.equal(etat([], j(0), evts).exercices.pompes.bloque, false);
  });
  test('à l’heure d’hiver, l’heure répétée ne renverse pas l’ordre', () => {
    const t = Date.UTC(2027, 9, 31, 0, 50);
    const a = { id: 'a', jour: '2027-10-31', heure: '02:50:00', instant: t, type: 'blocage', ex: 'pompes' };
    const b = { id: 'b', jour: '2027-10-31', heure: '02:10:00', instant: t + 1200000, type: 'deblocage', ex: 'pompes' };
    assert.equal(etat([], '2027-10-31', [a, b]).exercices.pompes.bloque, false);
  });
  test('enregistrer et avancer ne modifient pas l’état reçu', () => {
    const e = etatInitial(), copie = structuredClone(e);
    enregistrer(contenu, e, muscu(j(0), 'A'));
    avancer(contenu, e, j(30));
    assert.deepEqual(e, copie);
  });
});

describe('retour après un arrêt', () => {
  // dernière muscu : jour 3 de la dernière semaine faite
  const apres = (semaines, jours) => etat(semainesFaites(semaines), j(7 * (semaines - 1) + 3 + jours));

  test('en semaines 1 à 4 : on continue jusqu’à 14 jours, puis retour en semaine 1', () => {
    for (const n of [8, 14]) assert.deepEqual([apres(3, n).suivant, apres(3, n).reprise], [4, null]);
    for (const n of [15, 28, 29, 92]) assert.deepEqual([apres(3, n).suivant, apres(3, n).reprise, apres(3, n).semaine], [1, null, null]);
  });
  test('la semaine 4 finie suit encore la règle du début, la semaine 5 non', () => {
    assert.deepEqual([apres(4, 20).suivant, apres(4, 20).reprise], [1, null]);
    assert.deepEqual([apres(5, 20).suivant, apres(5, 20).reprise.base], [6, 5]);
  });
  test('semaine 13 interrompue par une longue absence : reprise, puis entretien', () => {
    const e = etat([...semainesFaites(12), muscu(j(84), 'A')], j(84 + 40));
    assert.deepEqual([e.mode, e.reprise], ['entretien', { base: 13, genre: 'longue', rang: 1 }]);
  });
  test('le retour en semaine 1 remet les pompes à la première étape', () => {
    const e = etat(semainesFaites(3), j(17 + 15), [{ id: 'p', jour: j(18), heure: '20:00:00', type: 'position', ex: 'pompes', position: 1 }]);
    assert.deepEqual([e.suivant, e.exercices.pompes.position], [1, 0]);
  });
  test('dès la semaine 5 : rien avant 15 jours', () => {
    for (const n of [8, 14]) assert.deepEqual([apres(6, n).suivant, apres(6, n).reprise], [7, null]);
  });
  test('dès la semaine 5, de 15 à 28 jours : deux semaines de reprise', () => {
    for (const n of [15, 28]) assert.deepEqual(apres(6, n).reprise, { base: 6, genre: 'courte', rang: 1 });
    assert.equal(apres(6, 28).suivant, 7);
  });
  test('dès la semaine 5, de 29 à 92 jours : reprise plus facile, puis début de la phase quittée', () => {
    for (const n of [29, 92]) assert.deepEqual([apres(7, n).reprise, apres(7, n).suivant], [{ base: 7, genre: 'longue', rang: 1 }, 5]);
    assert.equal(apres(10, 40).suivant, 9);
  });
  test('la longue reprise baisse les pompes de deux étapes et le reste d’un niveau', () => {
    const positions = [['pompes', 4], ['fentes', 1]].map(([ex, position]) => ({ id: ex, jour: j(38), heure: '20:00:00', type: 'position', ex, position }));
    const e = etat(semainesFaites(6), j(38 + 40), positions);
    assert.deepEqual([e.exercices.pompes.position, e.exercices.fentes.position], [2, 0]);
  });
  test('au-delà de 92 jours : retour au début, questionnaire à refaire, historique gardé', () => {
    const q = { id: 'q', jour: j(0), heure: '08:00:00', type: 'questionnaire', resultat: 'non' };
    const e = etat(semainesFaites(6), j(38 + 93), [q]);
    assert.deepEqual([e.suivant, e.reprise, e.questionnaire, e.testMuscuDu, e.historique.length], [1, null, null, 'depart', 6]);
    assert.equal(etat(semainesFaites(6), j(38 + 92), [q]).questionnaire.ouvert, true);
  });
  test('un exercice bloqué le reste, même après plus de trois mois', () => {
    const e = etat(semainesFaites(6), j(38 + 100), [{ id: 'b', jour: j(38), heure: '20:00:00', type: 'blocage', ex: 'fentes' }]);
    assert.deepEqual([e.suivant, e.exercices.fentes.bloque, e.exercices.fentes.position, e.exercices.pompes], [1, true, 0, undefined]);
  });
  test('une semaine interrompue reprend depuis son début, une semaine finie laisse place à la suivante', () => {
    const debut = 38 + 20;
    const reprise = [muscu(j(debut), 'A'), muscu(j(debut + 2), 'B'), muscu(j(debut + 7), 'A'), muscu(j(debut + 9), 'B')];
    const e = etat([...semainesFaites(6), ...reprise], j(debut + 14));
    assert.deepEqual([e.reprise, e.suivant, e.facteur], [null, 7, 1]);
    const interrompue = [...semainesFaites(6), muscu(j(42), 'A')];
    assert.deepEqual([etat(interrompue, j(42 + 20)).suivant, etat(interrompue, j(42 + 20)).semaine], [7, null]);
  });
  test('après une longue reprise, la première semaine a moins de séries, pas la deuxième', () => {
    const debut = 38 + 40;
    const reprise = [0, 2, 7, 9].map((n, i) => muscu(j(debut + n), i % 2 ? 'B' : 'A'));
    const e = etat([...semainesFaites(6), ...reprise], j(debut + 14));
    assert.deepEqual([e.reprise, e.suivant, e.facteur], [null, 5, 0.8]);
    const suite = etat([...semainesFaites(6), ...reprise, muscu(j(debut + 14), 'A'), muscu(j(debut + 16), 'B')], j(debut + 21));
    assert.deepEqual([suite.suivant, suite.facteur], [6, 1]);
  });
  test('un arrêt pendant la reprise la recommence', () => {
    const debut = 38 + 20;
    const e = etat([...semainesFaites(6), muscu(j(debut), 'A'), muscu(j(debut + 2), 'B'), muscu(j(debut + 7), 'A')], j(debut + 7 + 16));
    assert.deepEqual([e.reprise, e.semaine], [{ base: 6, genre: 'courte', rang: 1 }, null]);
  });
  test('en entretien, la reprise mène à l’entretien', () => {
    const e = etat(semainesFaites(13), j(87 + 20));
    assert.deepEqual([e.mode, e.reprise], ['entretien', { base: null, genre: 'courte', rang: 1 }]);
  });
  test('sans aucune muscu, une longue absence ne change rien', () => {
    assert.equal(etat([rameur(j(0), 'cran', 'crans')], j(60)).suivant, 1);
  });
});

describe('après la semaine 13', () => {
  const pompes = n => ({ tests: { pompes_sol: n } });
  const fini = (n, evenements = []) => etat([...semainesFaites(12), muscu(j(84), 'A', pompes(n)), muscu(j(87), 'B')], j(91), evenements);
  const suite = jour => [{ id: 'c', jour, heure: '20:00:00', type: 'suite', mode: 'cindy' }];

  test('entretien par défaut', () => assert.deepEqual([fini(12).mode, fini(12).suivant], ['entretien', 1]));
  test('Cindy si elle est choisie et que le test donne 10 pompes', () => {
    assert.equal(fini(10, suite(j(88))).mode, 'cindy');
    assert.equal(fini(9, suite(j(88))).mode, 'entretien');
    assert.equal(cindyPossible(contenu, fini(10)), true);
    assert.equal(cindyPossible(contenu, fini(9)), false);
  });
  test('Cindy choisie après coup : une nouvelle semaine peut s’ouvrir aussitôt', () => {
    const e = fini(10, suite(j(91)));
    assert.deepEqual([e.mode, peutOuvrir(e, j(91))], ['cindy', true]);
  });
  test('choisir la suite déjà en cours ne touche pas à la semaine', () => {
    const seances = [...semainesFaites(12), muscu(j(84), 'A', pompes(12)), muscu(j(87), 'B'), muscu(j(91), 'A')];
    const e = etat(seances, j(92), [{ id: 's', jour: j(92), heure: '20:00:00', type: 'suite', mode: 'entretien' }]);
    assert.deepEqual([e.mode, e.semaine?.ouverte], ['entretien', j(91)]);
  });
});

describe('questionnaire', () => {
  const avec = evt => etat([], j(1), [{ id: 'q', jour: j(0), heure: '08:00:00', type: 'questionnaire', ...evt }]);
  test('les séances sont fermées sans réponse, ou avec un « oui » sans accord médical', () => {
    assert.equal(seancesOuvertes(etatInitial(), j(1)), false);
    assert.equal(seancesOuvertes(avec({ resultat: 'oui' }), j(1)), false);
    assert.equal(seancesOuvertes(avec({ resultat: 'oui', accord: true }), j(1)), true);
    assert.equal(seancesOuvertes(avec({ resultat: 'non' }), j(1)), true);
  });
  test('il est à refaire au bout d’un an', () => {
    assert.equal(seancesOuvertes(avec({ resultat: 'non' }), j(364)), true);
    assert.equal(seancesOuvertes(avec({ resultat: 'non' }), j(365)), false);
  });
  test('un arrêt pour raison de santé ferme les séances jusqu’à l’accord', () => {
    const evenements = accord => [
      { id: 'q', jour: j(0), heure: '08:00:00', type: 'questionnaire', resultat: 'non' },
      { id: 'a', jour: j(60), heure: '08:00:00', type: 'arret', cause: 'sante', accord },
    ];
    for (const accord of [false, true]) assert.equal(seancesOuvertes(etat(semainesFaites(6), j(60), evenements(accord)), j(60)), accord);
  });
});

describe('défauts trouvés à la relecture', () => {
  const sac = (jour, modele = 'A', reste = {}) => {
    const s = muscu(jour, modele, { exercices: { rowing_un_bras: [10, 10] }, ...reste });
    for (const x of s.series) x.charge = 14;
    return s;
  };
  const charge = e => e.exercices.rowing_un_bras.charge ?? null;
  const evt = (jour, type, reste) => ({ id: type, jour, heure: '20:00:00', type, ...reste });

  test('une étape différente ne garde pas l’ancienne charge', () => {
    assert.equal(charge(etat([sac(j(0))], j(1))), 14);
    assert.equal(charge(etat([sac(j(0))], j(1), [evt(j(0), 'position', { ex: 'rowing_un_bras', position: 1 })])), null);
    const e = etat([...semainesFaites(6), sac(j(42))], j(43), [evt(j(41), 'position', { ex: 'rowing_un_bras', position: 1 })]);
    assert.equal(charge(e), 14);
    assert.equal(charge(avancer(contenu, e, j(42 + 40))), null, 'longue reprise');
    const douleur = sac(j(42), 'A', { douleurs: ['rowing_un_bras'] });
    const apres = etat([...semainesFaites(6), douleur, muscu(j(45), 'B', { reponses_douleur: { rowing_un_bras: 'absente' } })], j(45), [evt(j(41), 'position', { ex: 'rowing_un_bras', position: 1 })]);
    assert.deepEqual([apres.exercices.rowing_un_bras.position, charge(apres)], [0, null]);
  });
  test('un élastique renommé garde sa place', () => {
    const s = muscu(j(0), 'B', { exercices: { rowing_assis: [12, 12] } });
    for (const x of s.series) x.charge = 'moyen';
    assert.equal(etat([s], j(1), [evt(j(1), 'elastique', { de: 'moyen', vers: 'rouge' })]).exercices.rowing_assis.charge, 'rouge');
  });
  test('« Trouver son cran » reste à faire tant que le cran n’est pas retenu', () => {
    const faites = reste => etat([rameur(j(0), 'cran', 'crans', { premiere: 0, ...reste })], j(1)).rameur.faites;
    assert.deepEqual([faites({}), faites({ cran_retenu: 8 })], [0, 1]);
  });
  test('Cindy arrêtée à l’échauffement : la douleur compte, pas l’entraînement', () => {
    const e = etat([{ ...rameur(j(0), null, null), genre: 'cindy', place: 'cindy', prevue_s: 600, faite_s: 0, tours: 0, douleurs: ['pompes'] }], j(1));
    assert.deepEqual([e.derniereMuscu, e.groupes, e.cindy, e.exercices.pompes.douleur], [null, [], [], j(0)]);
  });
  test('en entretien, un test de pompes se redemande sans toucher aux niveaux', () => {
    const seances = [...semainesFaites(12), muscu(j(84), 'A', { tests: { pompes_sol: 8 } }), muscu(j(87), 'B')];
    const demande = evt(j(112), 'test_pompes');
    const passees = [...seances, muscu(j(91), 'A'), muscu(j(98), 'B'), muscu(j(105), 'A'), muscu(j(110), 'B')];
    const e = etat(passees, j(113), [demande]);
    assert.equal(e.testMuscuDu, 'pompes');
    const position = e.exercices.pompes.position;
    const fini = enregistrer(contenu, e, muscu(j(113), 'A', { tests: { pompes_sol: 14 } }));
    assert.deepEqual([cindyPossible(contenu, fini), fini.testMuscuDu, fini.exercices.pompes.position], [true, null, position]);
  });
  test('un niveau choisi à la main avant la première fois est gardé', () => {
    const e = etat([], j(1), [evt(j(0), 'position', { ex: 'pompes_pieds_sureleves', position: 2 })]);
    assert.equal(positionsDe(contenu.programme, e).pompes_pieds_sureleves, 2);
  });
});

test('un événement de cran remet le compte à zéro', () => {
  const e = etat([rameur(j(0), vieux.modele, vieux.famille)], j(1), [{ id: 'c', jour: j(1), heure: '08:00:00', type: 'cran', valeur: 9 }]);
  assert.deepEqual([e.rameur.cran, e.rameur.cranFixe], [9, 1]);
  assert.equal(appliquer(contenu, etatInitial(), { jour: j(0), type: 'inconnu' }).suivant, 1);
});
