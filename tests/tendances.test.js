import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { apportMoyen, apportsDe, courbePoids, depenseReelle, tendancePoids, tourDeTaille } from '../moteur/tendances.js';
import { ajouterJours } from '../moteur/dates.js';

const proche = (a, b, ecart = 0.01) => assert.ok(Math.abs(a - b) <= ecart, `${a} au lieu de ${b}`);
const DEBUT = '2027-01-04', le = n => ajouterJours(DEBUT, n);
const poids = (n, valeur) => ({ jour: le(n), type: 'poids', valeur });
const taille = (n, valeur) => ({ jour: le(n), type: 'taille', valeur });
/** Une pesée tous les 7 jours, sur une droite. */
const droite = (n, depart, parSemaine) => Array.from({ length: n }, (_, i) => poids(7 * i, depart + parSemaine * i));
const apports = (de, a, kcal, complet = true) => Array.from({ length: a - de + 1 }, (_, i) => ({ jour: le(de + i), kcal, complet }));

// Jeux d'essai de la note « nutrition », sections 4 et 7.
const MATINS = [65.2, 65.5, 64.6, 65.2, 64.7, 64.8, 65.6, 65.0, 64.9, 65.0, 65.1, 64.7, 64.9, 64.5,
  64.7, 64.6, 64.2, 64.1, 64.0, 64.5, 64.6, 64.6, 64.7, 64.1, 64.4, 64.5, 64.7, 64.3].map((v, i) => poids(i, v));
const TAILLES = [81.1, 81.2, 80.2, 79.8, 80.1, 79.9, 78.8, 80.8, 80.5, 79.5, 80.0, 80.2, 79.8, 79.5, 78.8, 77.7, 79.8].map((v, i) => taille(Math.ceil(3.5 * i), v));

describe('tendance du poids', () => {
  test('jeu d’essai : −0,23 kg par semaine, −0,36 %', () => {
    const t = tendancePoids(MATINS, le(27), 28);
    proche(t.kg_par_semaine, -0.23, 0.001);
    proche(t.pct_par_semaine, -0.36, 0.005);
    proche(t.erreur * 7700 / 7, 53, 0.5);
    proche(t.valeur, 64.3, 0.2);
  });
  test('une pesée par semaine suffit : 4 sur 28 jours, 6 sur 56', () => {
    proche(tendancePoids(droite(4, 65, -0.1), le(21), 28).kg_par_semaine, -0.1, 1e-9);
    assert.equal(tendancePoids([0, 12, 25].map(n => poids(n, 65)), le(25), 28), null);
    assert.equal(tendancePoids(droite(5, 65, -0.1), le(28), 56), null);
    proche(tendancePoids(droite(8, 65, -0.1), le(49), 56).kg_par_semaine, -0.1, 1e-9);
  });
  test('des pesées serrées ne donnent pas de pente', () => {
    assert.equal(tendancePoids([0, 1, 2, 3, 4, 5].map(n => poids(n, 65 - n / 10)), le(5), 28), null);
  });
  test('deux pesées du même jour comptent pour une', () => {
    assert.equal(tendancePoids([...droite(3, 65, 0), poids(14, 65)], le(14), 28), null);
  });
  test('ni le futur, ni le tour de taille, ni l’ancien, ni une faute de frappe ne comptent', () => {
    const faux = [poids(20, 6.5), poids(13, 46), poids(6, 'x'), poids(5, null), poids(4, NaN), poids(60, 70), poids(-40, 90), taille(3, 80)];
    const t = tendancePoids([...droite(4, 65, -0.1), ...faux], le(21), 28);
    proche(t.kg_par_semaine, -0.1, 1e-9);
    assert.equal(t.ecartees, 1);        // 46 au lieu de 64 : plausible, mais trop loin des autres
  });
  test('une mesure sans date ne casse rien', () => {
    proche(tendancePoids([...droite(4, 65, -0.1), { type: 'poids', valeur: 60 }, { type: 'poids', valeur: 60, jour: 'hier' }], le(21), 28).kg_par_semaine, -0.1, 1e-9);
  });
  test('rien : null', () => {
    assert.equal(tendancePoids([], le(0), 28), null);
    assert.equal(tendancePoids(undefined, le(0), 28), null);
  });
});

describe('courbe affichée', () => {
  test('jeu d’essai : 64,56 le 28e jour', () => {
    const c = courbePoids(MATINS);
    assert.equal(c.length, 28);
    proche(c.at(-1).valeur, 64.56, 0.005);
  });
  test('une pesée par semaine : le lissage tient compte des jours écoulés', () => {
    const c = courbePoids([poids(0, 64), poids(7, 65)]);
    proche(c[1].valeur, 64 + (1 - 0.9 ** 7), 1e-9);
  });
  test('aucune pesée : aucun point', () => assert.deepEqual(courbePoids([]), []));
});

describe('dépense réelle', () => {
  const essai = { fenetre: 28, minimum: 27, pesees_min: 15 };
  test('jeu d’essai : 2 524 observé, 2 485 retenu', () => {
    const d = depenseReelle({ apports: apports(0, 27, 2270), pesees: MATINS, depart: 2266, jour: le(27) }, essai);
    proche(d.observee, 2524, 1);
    proche(d.kcal, 2485, 1);
    assert.ok(d.erreur > 53 && d.erreur < 113);
  });
  const huit = { apports: apports(0, 55, 2250), pesees: droite(8, 64, 0), depart: 2250, jour: le(49) };
  test('huit semaines, une pesée par semaine', () => {
    const d = depenseReelle(huit);
    proche(d.kcal, 2250, 1);
    assert.equal(d.manque, undefined);
  });
  test('jamais avant 42 jours, ni avec moins de 6 pesées', () => {
    const tot = depenseReelle({ ...huit, pesees: [0, 7, 14, 21, 28, 35, 41].map(n => poids(n, 64)), jour: le(41) });
    assert.match(tot.manque, /42 jours/);
    assert.equal(tot.kcal, undefined);
    assert.match(depenseReelle({ ...huit, pesees: [0, 10, 20, 35, 49].map(n => poids(n, 64)) }).manque, /5 pesées/);
    assert.match(depenseReelle({ ...huit, pesees: [] }).manque, /0 pesée/);
  });
  test('jamais avec moins de 80 % de journées complètes', () => {
    const trous = huit.apports.map((a, i) => ({ ...a, complet: i % 4 !== 0 }));
    assert.match(depenseReelle({ ...huit, apports: trous }).manque, /journées complètes/);
    assert.match(depenseReelle({ ...huit, apports: [] }).manque, /journées complètes/);
    const presque = huit.apports.map((a, i) => ({ ...a, complet: i % 6 !== 0 }));
    proche(depenseReelle({ ...huit, apports: presque }).kcal, 2250, 1);
  });
  test('une journée vide ou absurde n’est pas une journée complète', () => {
    for (const kcal of [0, null, NaN, 90, 40000]) {
      assert.match(depenseReelle({ ...huit, apports: apports(0, 55, kcal) }).manque, /journées complètes/);
    }
  });
  test('la même journée donnée deux fois compte une fois', () => {
    const moitie = apports(0, 24, 2250);
    assert.match(depenseReelle({ ...huit, apports: [...moitie, ...moitie] }).manque, /journées complètes/);
  });
  test('un résultat invraisemblable est écarté, pas affiché', () => {
    const d = depenseReelle({ ...huit, apports: apports(0, 55, 900) });
    assert.match(d.manque, /trop loin/);
    assert.equal(d.kcal, undefined);
  });
  test('sans estimation de départ, pas de calcul', () => {
    assert.ok(depenseReelle({ ...huit, depart: NaN }).manque);
  });
});

describe('tour de taille', () => {
  test('jeu d’essai : −1,73 cm, baisse confirmée', () => {
    const t = tourDeTaille(TAILLES, le(56));
    proche(t.delta_cm, -1.73, 0.005);
    proche(t.erreur, 0.56, 0.01);
    assert.equal(t.verdict, 'baisse_confirmee');
  });
  const serie = f => Array.from({ length: 16 }, (_, i) => taille(Math.ceil(3.5 * i), f(i)));
  test('stable : pas de baisse visible', () => assert.equal(tourDeTaille(serie(i => 80 + (i % 2) * 0.4), le(53)).verdict, 'pas_de_baisse'));
  test('très dispersé : mesure trop variable', () => assert.equal(tourDeTaille(serie(i => 80 + (i % 2) * 5), le(53)).verdict, 'trop_variable'));
  test('un peu dispersé : baisse probable', () => {
    const t = tourDeTaille(serie(i => 81 - i * 0.09 + (i % 2 ? 0.9 : -0.9)), le(53));
    assert.equal(t.verdict, 'baisse_probable');
    assert.ok(t.erreur <= 1 && t.delta_cm <= -1);
  });
  test('hausse seulement si le poids monte aussi', () => {
    const monte = serie(i => 80 + i * 0.12);
    assert.equal(tourDeTaille(monte, le(53)).verdict, 'pas_de_baisse');
    assert.equal(tourDeTaille(monte, le(53), { pct_par_semaine: 0.2 }).verdict, 'pas_de_baisse');
    assert.equal(tourDeTaille(monte, le(53), { pct_par_semaine: 0.3 }).verdict, 'hausse');
  });
  test('moins de 12 mesures ou de 6 semaines : la raison, aucun chiffre', () => {
    const peu = tourDeTaille(TAILLES.slice(0, 11), le(56));
    assert.match(peu.manque, /11 mesures/);
    assert.equal(peu.delta_cm, undefined);
    assert.match(tourDeTaille(Array.from({ length: 14 }, (_, i) => taille(i, 80)), le(14)).manque, /42 jours/);
    assert.match(tourDeTaille([], le(0)).manque, /0 mesure/);
  });
});

describe('apports notés', () => {
  const entree = (kcal, plus = {}) => ({ valeurs: { kcal, proteines: 30, fer: 2, au_moins: ['iode'] }, ...plus });
  const quatre = { petit_dejeuner: entree(500), dejeuner: entree(700), collation: entree(300), diner: entree(700) };
  const { collation: _, ...trois } = quatre;
  test('complète avec ses quatre repas ; sans réponse, absente et non à zéro', () => {
    const a = apportsDe([{ id: le(0), jour: le(0), mange: quatre }, { id: le(1), jour: le(1), mange: trois }, { id: le(2), jour: le(2) }]);
    assert.deepEqual(a.map(x => [x.jour, x.kcal, x.complet]), [[le(0), 2200, true], [le(1), 1900, false]]);
  });
  const jours = (n, mange = quatre) => Array.from({ length: n }, (_, i) => ({ id: le(i), jour: le(i), mange }));
  test('moyenne des 7 derniers jours finis, sur les journées complètes', () => {
    const m = apportMoyen([...jours(6), { id: le(6), jour: le(6), mange: trois }, { id: le(7), jour: le(7), mange: { ...quatre, diner: entree(5000) } }], le(7));
    assert.equal(m.kcal, 2200);
    assert.equal(m.proteines, 120);
    assert.equal(m.fer, 8);
    assert.deepEqual([m.jours, m.estimes], [6, 0]);
    assert.ok(m.au_moins.includes('iode'));
  });
  test('les journées avec un repas dehors sont dites estimées', () => {
    assert.equal(apportMoyen([...jours(6), { id: le(6), jour: le(6), mange: { ...quatre, diner: entree(750, { dehors: 'normal' }) } }], le(7)).estimes, 1);
  });
  test('moins de 4 journées complètes : pas de moyenne', () => {
    const m = apportMoyen(jours(3), le(7));
    assert.match(m.manque, /3 jours complets sur 7/);
    assert.equal(m.kcal, undefined);
  });
});
