import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contenu } from './exemples/contenu.js';
import { rameur } from './exemples/journal.js';
import { etatInitial } from '../moteur/etat.js';
import { apresRameur, choisirRameur, imposerRameur, proposerCran, segments } from '../moteur/rameur.js';

const JOUR = '2027-03-10';
const semaine = (numero, reste = {}) => ({ mode: 'programme', numero, ouverte: '2027-03-08', places: [], ...reste });

/** État après des rameurs : [jour, modele, famille, reste]. Les quatre premières séances sont faites, sauf avis contraire. */
function etatAvec(rameurs = [], { faites = 4, sem = semaine(6), testDu = false, avis = {}, ...reste } = {}) {
  const e = { ...etatInitial(), semaine: sem, ...reste };
  Object.assign(e.rameur, { cran: 8, testDu, avis });
  for (const [jour, modele, famille, r = {}] of rameurs) apresRameur(e, rameur(jour, modele, famille, r), r.valide ?? true);
  e.rameur.faites = faites;
  return e;
}
const choisir = (e, options = {}) => choisirRameur(contenu, e, { place: 'endurance', semaine: e.semaine, minutes: null, jour: JOUR, ...options });
const total = s => s.filter(x => x.type !== 'pause').reduce((t, x) => t + x.duree_s, 0);
const recent = (modele = 'E4', famille = 'technique', reste = {}) => ['2027-03-08', modele, famille, reste];

describe('après un rameur', () => {
  test('la première séance fixe le cran personnel et avance dans les quatre premières', () => {
    const e = etatInitial();
    apresRameur(e, rameur(JOUR, 'cran', 'crans', { premiere: 0, cran_retenu: 7 }), true);
    assert.equal(e.rameur.cran, 7);
    assert.equal(e.rameur.faites, 1);
  });
  test('une séance trop courte ne fait pas avancer', () => {
    const e = etatInitial();
    apresRameur(e, rameur(JOUR, 'cran', 'crans', { premiere: 0, faite_s: 300 }), false);
    assert.equal(e.rameur.faites, 0);
  });
  test('la distance du test est gardée et le test n’est plus dû', () => {
    const e = etatAvec([], { testDu: true });
    apresRameur(e, rameur(JOUR, 'test', 'test', { test_m: 2100 }), true);
    assert.deepEqual(e.tests, [{ jour: JOUR, type: 'rameur_10min_m', valeur: 2100 }]);
    assert.equal(e.rameur.testDu, false);
  });
  test('un test refusé n’est plus dû et ne laisse aucun résultat', () => {
    const e = etatAvec([], { testDu: true });
    apresRameur(e, rameur(JOUR, 'test', 'test', { test_refuse: true }), true);
    assert.deepEqual(e.tests, []);
    assert.equal(e.rameur.testDu, false);
  });
  test('la deuxième séance interrompue avant la mesure reste à faire', () => {
    const e = etatInitial();
    e.rameur.faites = 1;
    apresRameur(e, rameur(JOUR, 'test', 'test', { premiere: 1 }), true);
    assert.equal(e.rameur.faites, 1);
    apresRameur(e, rameur(JOUR, 'test', 'test', { premiere: 1, test_refuse: true }), true);
    assert.equal(e.rameur.faites, 2);
  });
  test('l’avis donné remplace le précédent, une absence d’avis le garde', () => {
    const e = etatAvec([recent('E2', 'cadence', { avis: 'refaire' }), recent('E2', 'cadence', { avis: null })]);
    assert.equal(e.rameur.avis.E2, 'refaire');
  });
});

describe('les quatre premières séances', () => {
  const attendues = [['cran', 1440], ['test', 1380], ['E7', 1800], ['E7', 1800]];
  for (const numero of [1, 7]) {
    test(`même ordre et mêmes durées en semaine ${numero}`, () => {
      const obtenues = attendues.map((_, faites) => choisir(etatAvec(faites ? [recent()] : [], { faites, sem: semaine(numero) })));
      assert.deepEqual(obtenues.map(c => [c.modele, c.duree_s]), attendues);
      assert.deepEqual(obtenues.map(c => c.premiere), [0, 1, 2, 3]);
    });
  }
  test('elles prennent la place d’un fractionné', () => {
    const c = choisir(etatAvec([], { faites: 0 }), { place: 'fractionne' });
    assert.equal(c.modele, 'cran');
    assert.equal(c.place, 'fractionne');
  });
  test('elles ne se raccourcissent jamais', () => {
    assert.equal(choisir(etatAvec([], { faites: 0 }), { minutes: 20 }), null);
    assert.equal(choisir(etatAvec([recent()], { faites: 2 }), { minutes: 20 }), null);
    assert.equal(choisir(etatAvec([], { faites: 0 }), { minutes: 24 }).modele, 'cran');
  });
});

describe('durée de l’endurance', () => {
  const duree = (derniere_s, options, reste) => choisir(etatAvec([recent('E4', 'technique', { duree_s: derniere_s })], reste), options)?.duree_s;
  test('celle de la semaine quand rien ne la limite', () => {
    assert.equal(duree(2100), 2100);
    assert.equal(duree(2400, {}, { sem: semaine(9) }), 2700);
  });
  test('jamais plus de 10 min au-dessus de la plus longue des 28 derniers jours, par tranche de 5 min', () => {
    assert.equal(duree(1440, {}, { sem: semaine(9) }), 1800);
    assert.equal(duree(300), 1200);
  });
  test('la plus longue séance compte 27 jours, plus au 28e', () => {
    const apres = jour => choisir(etatAvec([[jour, 'E4', 'technique', { duree_s: 2100 }], recent('E2', 'cadence', { duree_s: 1200 })], { sem: semaine(9) })).duree_s;
    assert.equal(apres('2027-02-11'), 2700);
    assert.equal(apres('2027-02-10'), 1800);
  });
  test('dès la semaine 5, le manque de temps donne 30 puis 20 min', () => {
    assert.equal(duree(2100, { minutes: 30 }), 1800);
    assert.equal(duree(2100, { minutes: 25 }), 1200);
    assert.equal(duree(2100, { minutes: 19 }), undefined);
  });
  test('en semaines 1 à 4, elle ne se raccourcit pas', () => {
    assert.equal(duree(1800, { minutes: 20 }, { sem: semaine(3) }), undefined);
    assert.equal(duree(1800, { minutes: 30 }, { sem: semaine(3) }), 1800);
  });
  test('25 min en entretien et avec Cindy, même la première semaine', () => {
    for (const mode of ['entretien', 'cindy']) {
      assert.equal(duree(2100, {}, { sem: semaine(1, { mode }) }), 1500);
      assert.equal(duree(2100, { minutes: 20 }, { sem: semaine(1, { mode }) }), 1200);
    }
  });
});

describe('retours et dos', () => {
  test('sans rameur depuis 28 jours : 20 min faciles, cran plus bas', () => {
    const c = choisir(etatAvec([['2027-02-10', 'E4', 'technique', { duree_s: 2700 }]]));
    assert.deepEqual([c.duree_s, c.facile, c.ecart_cran], [1200, true, -2]);
    assert.equal(choisir(etatAvec([['2027-02-11', 'E4', 'technique', { duree_s: 2700 }]])).facile, false);
  });
  test('semaine de reprise : facile, trois quarts de la durée, même pour quatre premières séances inachevées', () => {
    const sem = semaine(9, { mode: 'reprise', rang: 1, genre: 'courte' });
    const c = choisir(etatAvec([recent('E4', 'technique', { duree_s: 2700 })], { sem }));
    assert.deepEqual([c.duree_s, c.facile, c.ecart_cran], [2100, true, -2]);
    assert.equal(choisir(etatAvec([recent()], { sem, faites: 2 })).facile, true);
  });
  test('reprise en entretien : la semaine n’a pas de numéro', () => {
    const sem = semaine(null, { mode: 'reprise', rang: 1, genre: 'courte' });
    assert.equal(choisir(etatAvec([recent()], { sem })).duree_s, 1200);
  });
  test('gêne au dos de 3 deux fois de suite : séance technique courte, cran B − 2, à la place du fractionné', () => {
    const e = etatAvec([['2027-03-05', 'E2', 'cadence', { dos: 3 }], recent('E1', 'cadence', { dos: 4 })]);
    for (const place of ['endurance', 'fractionne']) {
      const c = choisir(e, { place });
      assert.deepEqual([c.modele, c.duree_s, c.ecart_cran, c.place], ['E4', 1200, -2, place]);
    }
    assert.equal(choisir(e, { minutes: 15 }), null);
  });
  test('une seule gêne, ou une gêne passée, ne change rien', () => {
    assert.equal(choisir(etatAvec([['2027-03-05', 'E2', 'cadence', { dos: 1 }], recent('E1', 'cadence', { dos: 4 })])).ecart_cran, 0);
    assert.equal(choisir(etatAvec([['2027-03-04', 'E2', 'cadence', { dos: 5 }], ['2027-03-05', 'E2', 'cadence', { dos: 4 }], recent('E1', 'cadence', { dos: 2 })])).ecart_cran, 0);
  });
  test('une séance sans note ne casse pas la suite des gênes', () => {
    const e = etatAvec([['2027-03-04', 'E2', 'cadence', { dos: 3 }], ['2027-03-05', 'E2', 'cadence', { dos: 3 }], recent('E1', 'cadence')]);
    assert.equal(choisir(e).modele, 'E4');
  });
});

describe('test de rameur', () => {
  const du = (reste = {}) => etatAvec([recent('E4', 'technique', { duree_s: 1800 })], { sem: semaine(5), testDu: true, ...reste });
  test('dû : 10 min faciles, 10 min de test, le reste facile', () => {
    const c = choisir(du());
    assert.deepEqual([c.modele, c.duree_s, c.test, c.premiere], ['test', 2100, true, null]);
    assert.deepEqual(segments(contenu, du(), c).map(s => [s.type, s.duree_s]), [['facile', 600], ['test', 600], ['facile', 900]]);
  });
  test('il prend aussi la place du fractionné', () => {
    assert.equal(choisir(du(), { place: 'fractionne' }).test, true);
  });
  test('il attend si la durée est réduite par le temps ou par le plafond', () => {
    assert.equal(choisir(du(), { minutes: 30 }).test, false);
    const court = etatAvec([recent('E4', 'technique', { duree_s: 1200 })], { sem: semaine(5), testDu: true });
    assert.equal(choisir(court).test, false);
  });
  test('semaine pas encore ouverte : le test est dû si le dernier a 21 jours', () => {
    const essai = jour => {
      const e = du({ testDu: false, tests: [{ jour, type: 'rameur_10min_m', valeur: 2000 }] });
      e.semaine = null;
      return choisir(e, { semaine: semaine(5) }).test;
    };
    assert.equal(essai('2027-02-17'), true);
    assert.equal(essai('2027-02-18'), false);
  });
  test('reprise longue, seconde semaine : seulement si un rameur y est déjà fait', () => {
    const sem = seance => semaine(9, { mode: 'reprise', rang: 2, genre: 'longue', places: [{ genre: 'endurance', seance }, { genre: 'endurance', seance: null }] });
    const essai = (seance, faites = 4) => choisir(etatAvec([recent('E4', 'technique', { duree_s: 1800 })], { sem: sem(seance), testDu: true, faites }));
    assert.equal(essai(null).test, false);
    assert.deepEqual([essai('x').test, essai('x').duree_s, essai('x').ecart_cran], [true, 2100, 0]);
    assert.equal(essai('x', 2).facile, true);
  });
});

describe('fractionné', () => {
  const choisirF = (options = {}, reste = {}, derniere_s = 2100) =>
    choisir(etatAvec([recent('E4', 'technique', { duree_s: derniere_s })], reste), { place: 'fractionne', ...options });
  test('court en semaines 5 à 8, long en semaines 9 à 12', () => {
    assert.deepEqual([choisirF().modele, choisirF().duree_s], ['C1', 1740]);
    const long = choisirF({}, { sem: semaine(9) });
    assert.deepEqual([long.modele, long.duree_s], ['L3', 2460]);
  });
  test('en entretien : court et réduit, 23 min', () => {
    const e = etatAvec([recent()], { sem: semaine(1, { mode: 'entretien' }) });
    const c = choisir(e, { place: 'fractionne' });
    assert.deepEqual([c.modele, c.duree_s], ['C1', 1380]);
    const s = segments(contenu, e, c);
    assert.equal(total(s), 1380);
    const debut = s.findIndex(x => x.type === 'vite'), fin = s.findLastIndex(x => x.type === 'lent');
    assert.equal(total(s.slice(0, debut)), 240);
    assert.equal(total(s.slice(fin + 1)), 180);
  });
  test('sans assez de temps : 20 min d’endurance qui remplissent sa place', () => {
    const c = choisirF({ minutes: 30 }, { sem: semaine(9) });
    assert.deepEqual([c.duree_s, c.place], [1200, 'fractionne']);
    assert.match(c.modele, /^E/);
    assert.equal(choisirF({ minutes: 15 }), null);
  });
  test('au-dessus du plafond : endurance', () => {
    const c = choisirF({}, { sem: semaine(9) }, 1800);
    assert.deepEqual([c.modele[0], c.duree_s, c.place], ['E', 2400, 'fractionne']);
  });
  test('dernière muscu il y a 8 à 14 jours : endurance', () => {
    const apres = jour => choisirF({}, { derniereMuscu: jour }).modele[0];
    assert.deepEqual(['2027-03-03', '2027-03-02', '2027-02-24'].map(apres), ['C', 'E', 'E']);
  });
});

describe('choix de la séance', () => {
  test('d’abord celles jamais faites, dans l’ordre, sans répéter la famille', () => {
    assert.equal(choisir(etatAvec([recent('E7', 'coupures')])).modele, 'E4');
    assert.equal(choisir(etatAvec([recent('E4', 'technique')])).modele, 'E2');
    assert.equal(choisir(etatAvec([['2027-03-01', 'E4', 'technique'], recent('E2', 'cadence')])).modele, 'E11');
  });
  test('une séance inachevée reste à découvrir', () => {
    assert.equal(choisir(etatAvec([recent('E4', 'technique', { valide: false })])).modele, 'E4');
  });
  test('une séance prévue plus tard dans le programme attend sa semaine', () => {
    const faites = [['2027-02-20', 'E4', 'technique'], ['2027-02-21', 'E2', 'cadence'], ['2027-02-22', 'E1', 'cadence'], recent('E11', 'crans')];
    assert.equal(choisir(etatAvec(faites, { sem: semaine(4) })).modele, 'E8');
    assert.equal(choisir(etatAvec(faites, { sem: semaine(5) })).modele, 'E13');
    assert.equal(choisir(etatAvec(faites, { sem: semaine(1, { mode: 'entretien' }) })).modele, 'E13');
  });
  test('« Étapes en mètres » seulement après un test', () => {
    const faites = [['2027-03-01', 'E4', 'technique'], recent('E2', 'cadence')];
    const tests = [{ jour: '2027-01-10', type: 'rameur_10min_m', valeur: 2000 }];
    assert.equal(choisir(etatAvec(faites, { tests })).modele, 'E12');
  });
  test('« à éviter » n’est jamais proposé', () => {
    assert.equal(choisir(etatAvec([recent('E7', 'coupures')], { avis: { E4: 'eviter' } })).modele, 'E2');
  });
  const toutes = [['2027-02-12', 'E4', 'technique'], ['2027-02-13', 'E2', 'cadence'], ['2027-02-14', 'E1', 'cadence'], ['2027-02-15', 'E11', 'crans'],
    ['2027-02-16', 'E13', 'comptage'], ['2027-02-17', 'E8', 'pyramide'], ['2027-03-08', 'E7', 'coupures']];
  test('toutes faites : la plus ancienne, « à refaire » valant 21 jours de plus', () => {
    assert.equal(choisir(etatAvec(toutes)).modele, 'E4');
    assert.equal(choisir(etatAvec(toutes, { avis: { E8: 'refaire' } })).modele, 'E8');
  });
  test('plus rien de possible : la séance en blocs', () => {
    const avis = Object.fromEntries(contenu.rameur.seances.map(s => [s.id, 'eviter']));
    const e = etatAvec([recent()], { avis });
    assert.equal(choisir(e).modele, 'E7');
    const f = choisir(e, { place: 'fractionne' });
    assert.deepEqual([f.modele, f.duree_s], ['E7', 2100]);
  });
});

describe('cran personnel', () => {
  const dos = (...notes) => notes.map((n, i) => [`2027-03-0${i + 1}`, 'E4', 'technique', { dos: n }]);
  const proposer = (e, sem = e.semaine) => proposerCran(contenu, e, sem);
  test('un de plus après deux séances sans gêne, dès la semaine 5', () => {
    assert.equal(proposer(etatAvec(dos(0, 1))), 9);
    assert.equal(proposer(etatAvec(dos(0, 1), { sem: semaine(4) })), null);
    assert.equal(proposer(etatAvec(dos(0, 1), { sem: semaine(1, { mode: 'entretien' }) })), 9);
  });
  test('rien après une gêne, une note absente ou une seule séance', () => {
    assert.equal(proposer(etatAvec(dos(0, 2))), null);
    assert.equal(proposer(etatAvec(dos(0, null))), null);
    assert.equal(proposer(etatAvec(dos(0))), null);
  });
  test('rien au dernier cran de la machine, sans cran connu, ou en reprise', () => {
    const e = etatAvec(dos(0, 0));
    e.rameur.cran = contenu.rameur.cran_max;
    assert.equal(proposer(e), null);
    e.rameur.cran = null;
    assert.equal(proposer(e), null);
    assert.equal(proposer(etatAvec(dos(0, 0), { sem: semaine(6, { mode: 'reprise', rang: 1 }) })), null);
  });
  test('un réglage remet le compte à zéro', () => {
    const e = etatAvec(dos(0, 0));
    e.rameur.cranFixe = 2;
    assert.equal(proposer(e), null);
    for (const jour of ['2027-03-08', '2027-03-09']) apresRameur(e, rameur(jour, 'E4', 'technique', { dos: 0 }), true);
    assert.equal(proposer(e), 9);
  });
});

describe('segments', () => {
  const e = etatAvec([], { tests: [{ jour: '2027-01-10', type: 'rameur_10min_m', valeur: 2050 }] });
  const choix = (modele, duree_s, reste = {}) => ({ modele, duree_s, place: 'endurance', premiere: null, test: false, facile: false, ecart_cran: 0, ...reste });
  const seg = (modele, T, reste) => segments(contenu, e, choix(modele, T, reste));
  const resume = s => s.map(x => [x.duree_s, x.cadence]);

  for (const { id, genre } of contenu.rameur.seances.filter(s => s.genre === 'endurance')) {
    test(`${id} (${genre}) dure exactement le temps prévu`, () => {
      for (const T of [1200, 1500, 1800, 2100, 2400, 2700]) assert.equal(total(seg(id, T)), T, `${T} s`);
    });
  }
  test('un tour : le début à 18, les tours entiers, le reste à 18', () => {
    assert.deepEqual(resume(seg('E2', 1000)), [[300, 18], [120, 18], [60, 22], [120, 18], [60, 22], [120, 18], [60, 22], [160, 18]]);
  });
  test('deux blocs en trois tiers, trois blocs dès 45 min, 2 min debout entre eux', () => {
    assert.deepEqual(resume(seg('E7', 1800)), [[300, 18], [300, 20], [300, 22], [120, null], [300, 18], [300, 20], [300, 22]]);
    assert.equal(seg('E7', 2400).filter(s => s.type === 'pause').length, 1);
    assert.equal(seg('E7', 2700).filter(s => s.type === 'pause').length, 2);
  });
  test('la colline : la plus grande pyramide possible, 5 min de départ au plus', () => {
    assert.deepEqual(resume(seg('E8', 1200)), [[240, 18], [240, 22], [480, 20], [240, 22]]);
    assert.deepEqual(resume(seg('E8', 1800)), [[300, 18], [300, 22], [900, 18], [300, 22]]);
    assert.deepEqual(resume(seg('E8', 1500)), [[300, 18], [240, 22], [480, 20], [240, 22], [240, 18]]);
  });
  test('l’escalier de crans suit sa table', () => {
    assert.deepEqual(seg('E11', 1500).map(s => [s.duree_s, s.cran.ecart]), [[300, -1], [300, 0], [300, 0], [300, 0], [300, -1]]);
  });
  test('les étapes en mètres finissent au geste, avec une cible cumulée', () => {
    const s = seg('E12', 1500);
    assert.deepEqual(s.map(x => [x.duree_s, x.cadence, x.distance_m, !!x.geste]),
      [[300, 18, 1025, true], [300, 20, 2050, true], [300, 22, 3075, true], [300, 20, 4100, true], [300, 18, undefined, false]]);
  });
  test('l’échelle de coups monte d’un coup par barreau', () => {
    const s = seg('E13', 1200);
    assert.deepEqual(s.slice(0, 3).map(x => [x.duree_s, x.coups]), [[300, undefined], [6, 1], [12, 2]]);
    assert.deepEqual([s.at(-2).duree_s, s.at(-2).coups, s.at(-1).duree_s], [96, 16, 84]);
  });
  test('dès 35 min, une pause debout refusable à la jonction la plus proche du milieu', () => {
    assert.equal(seg('E4', 1800).some(s => s.type === 'pause'), false);
    const s = seg('E1', 2100), i = s.findIndex(x => x.type === 'pause');
    assert.deepEqual([s[i].duree_s, s[i].refusable, total(s.slice(0, i))], [120, true, 900]);
  });
  test('les valeurs par défaut complètent chaque segment', () => {
    const [debut, tour] = seg('E4', 1200);
    assert.deepEqual([debut.nom, debut.effort, debut.cran], ['Facile', [2, 3], { ecart: -2 }]);
    assert.deepEqual([tour.nom, tour.effort, tour.cran], ['Régulier', [3, 4], { ecart: 0 }]);
  });
  test('une séance facile baisse l’effort et le cran, sans baisser deux fois ce qui l’est déjà', () => {
    const [debut, tour] = seg('E4', 1200, { facile: true, ecart_cran: -2 });
    assert.deepEqual([tour.effort, tour.cran.ecart, debut.cran.ecart], [[2, 3], -2, -2]);
    assert.deepEqual(seg('E11', 1200, { facile: true, ecart_cran: -2 }).map(s => s.cran.ecart), [-3, -2, -2, -3]);
  });
  test('la première séance donne les crans affichés par la console', () => {
    const s = segments(contenu, etatInitial(), choix('cran', 1440, { premiere: 0 }));
    assert.deepEqual(s.map(x => x.cran), [{ absolu: 4 }, null, { absolu: 6 }, null, { absolu: 10 }]);
  });
  test('fractionné : échauffement, bloc, retour, durées exactes', () => {
    assert.equal(total(seg('C1', 1740)), 1740);
    assert.equal(total(seg('L1', 2460)), 2460);
    assert.equal(seg('C1', 1740).filter(s => s.type === 'vite').length, 8);
    assert.equal(seg('L1', 2460).some(s => s.type === 'pause'), false);
  });
  test('les échauffements du fractionné tournent', () => {
    const f = n => segments(contenu, etatAvec(Array.from({ length: n }, (_, i) => [`2027-03-0${i + 1}`, 'C1', 'regulier'])), choix('C1', 1740));
    assert.equal(f(0)[0].duree_s, 300);
    assert.equal(f(1)[0].duree_s, 120);
    assert.equal(f(2)[0].duree_s, 300);
  });
  test('marches de cadence : une cadence par répétition', () => {
    assert.deepEqual(seg('C4', 1740).filter(s => s.type === 'vite').map(s => s.cadence), [26, 26, 28, 28, 30, 30, 28, 26]);
  });
});

describe('séance choisie dans la bibliothèque', () => {
  const imposer = (e, modele, options = {}) => imposerRameur(contenu, e, { modele, semaine: e.semaine, minutes: null, jour: JOUR, ...options });
  const etat = () => etatAvec([recent('E7', 'coupures', { duree_s: 1800 })]);

  test('toutes les séances possibles donnent un déroulé de la durée annoncée', () => {
    const e = etat();
    e.tests.push({ jour: JOUR, type: 'rameur_10min_m', valeur: 2000 });
    for (const s of contenu.rameur.seances) {
      for (const minutes of [null, 20, 30, 45]) {
        const c = imposer(e, s.id, { minutes });
        if (c.impossible) continue;
        assert.equal(c.modele, s.id);
        assert.equal(total(segments(contenu, e, c)), c.duree_s, `${s.id} en ${minutes} min`);
        assert.ok(minutes == null || c.duree_s <= minutes * 60);
      }
    }
  });
  test('un fractionné remplit la place du fractionné, une endurance celle de l’endurance', () => {
    const e = etat();
    const fraction = contenu.rameur.seances.find(s => s.genre !== 'endurance');
    assert.equal(imposer(e, fraction.id).place, 'fractionne');
    assert.equal(imposer(e, 'E7').place, 'endurance');
  });
  test('sans test de 10 minutes, la séance en mètres n’est pas proposée', () => {
    const avecTest = contenu.rameur.seances.find(s => s.avec_test);
    if (avecTest) assert.match(imposer(etat(), avecTest.id).impossible, /test/);
  });
  test('aucun fractionné quand le programme n’en veut pas', () => {
    const refus = (e, options) => imposer(e, 'C1', options).impossible;
    const longue = (jour, reste = {}) => [jour, 'E7', 'coupures', { duree_s: 2700, ...reste }];
    assert.equal(refus(etatAvec([longue('2027-03-08')])), undefined);
    assert.match(refus(etatAvec([longue('2027-03-08')], { sem: semaine(3) })), /semaine 5/);
    assert.match(refus(etatAvec([longue('2027-03-08')], { faites: 2 })), /premières/);
    assert.match(refus(etatAvec([longue('2027-03-06', { dos: 4 }), longue('2027-03-08', { dos: 3 })])), /dos/);
    assert.match(refus(etatAvec([longue('2027-03-08')], { sem: semaine(6, { mode: 'reprise', rang: 1, genre: 'courte' }) })), /reprise/);
    assert.match(refus(etatAvec([longue('2027-03-08')], { derniereMuscu: '2027-02-28' })), /muscu/);
    assert.match(imposer(etatAvec([longue('2027-03-08')], { sem: semaine(3) }), 'E13').impossible, /semaine 5/);
  });
  test('endurance choisie : facile pendant une reprise ou après 28 jours, cran plus bas si le dos est sensible', () => {
    const reprise = imposer(etatAvec([recent()], { sem: semaine(6, { mode: 'reprise', rang: 1, genre: 'courte' }) }), 'E7');
    assert.deepEqual([reprise.facile, reprise.ecart_cran], [true, -2]);
    const absent = imposer(etatAvec([['2027-02-01', 'E4', 'technique']]), 'E7');
    assert.deepEqual([absent.facile, absent.duree_s], [true, 1200]);
    const dos = imposer(etatAvec([recent('E4', 'technique', { dos: 4 }), recent('E1', 'cadence', { dos: 4 })]), 'E7');
    assert.equal(dos.ecart_cran, -2);
  });
  test('un seul rameur par jour', () => {
    assert.match(imposer(etatAvec([[JOUR, 'E4', 'technique']]), 'E7').impossible, /aujourd’hui/);
  });
  test('temps trop court', () => assert.ok(imposer(etat(), 'E7', { minutes: 10 }).impossible));
});
