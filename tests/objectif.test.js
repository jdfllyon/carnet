import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { accepter, besoinsSuivis, depart, garder, limiter, objectifDe, plafonner, plancher, pointSemaine, profilMesure, repetitions, seuilsTaille } from '../moteur/objectif.js';
import { besoins } from '../moteur/energie.js';
import { depenseReelle, tendancePoids } from '../moteur/tendances.js';
import { ajouterJours, ecartJours } from '../moteur/dates.js';
import { muscu, rameur } from './exemples/journal.js';

const proche = (a, b, ecart = 0.01) => assert.ok(Math.abs(a - b) <= ecart, `${a} au lieu de ${b}`);
const PROFIL = { sexe: 'homme', age: 35, taille_cm: 180, poids_kg: 72, activite: 1.5 }, SPORT = 50;
const FORMULE = besoins(PROFIL, SPORT).maintien;      // 2 562,5 kcal ; repos 1 675 ; seuils 81 et 90 cm
const JOUR = '2027-06-28', le = n => ajouterJours(JOUR, n);   // n négatif : dans le passé

const pesees = (f = () => 72, semaines = 9) => Array.from({ length: semaines }, (_, i) => ({ jour: le(-7 * i), type: 'poids', valeur: f(-i) }));
const tailles = (f = () => 85, semaines = 9) => Array.from({ length: semaines * 2 }, (_, i) => ({ jour: le(-Math.ceil(3.5 * i)), type: 'taille', valeur: f(-i / 2) }));
const objectif = (n, ecart, correction = 0, plus = {}) => ({ jour: le(n), type: 'objectif', ecart, correction, ...plus });
const signes = (n, ...liste) => ({ jour: le(n), type: 'signes', signes: liste });
const journees = (kcal, jours = 63) => Array.from({ length: jours }, (_, i) => ({
  id: le(-i), jour: le(-i), mange: Object.fromEntries(['petit_dejeuner', 'dejeuner', 'collation', 'diner'].map(m => [m, { valeurs: { kcal: kcal / 4, proteines: 30 } }])),
}));
const muscus = (n = 18, faits = () => [8, 8], reste = {}) => Array.from({ length: n }, (_, i) => muscu(le(-3 * i - 1), 'A', { exercices: { pompes: faits(i), fentes: faits(i) }, ...reste }));
const point = ({ mesures = [], seances = muscus(), notes = [], profil = PROFIL, jour = JOUR } = {}) => pointSemaine({ profil, sport: SPORT, etat: { semaine: null }, seances, journees: notes, mesures, jour });
const STABLE = [...pesees(), ...tailles()];

describe('départ', () => {
  test('seuils arrondis au centimètre', () => {
    assert.deepEqual(seuilsTaille(PROFIL), { deficit: 81, sante: 90 });
  });
  test('selon le tour de taille', () => {
    const cas = (t, o) => { const d = depart(PROFIL, t, o); return [d.cas, d.ecart, d.deficit_possible]; };
    assert.deepEqual(cas(null), ['non_mesure', 0, false]);
    assert.deepEqual(cas(80.9), ['sans_deficit', 0, false]);
    assert.deepEqual(cas(81), ['maintien', 0, true]);
    assert.deepEqual(cas(89.9), ['maintien', 0, true]);
    assert.deepEqual(cas(90), ['refaire', 0, false]);
    assert.deepEqual(cas(90, { confirmee: true }), ['confirme', -0.1, true]);
  });
  test('un indice sous 20 ferme le déficit, même avec un grand tour de taille', () => {
    const d = depart({ ...PROFIL, poids_kg: 64 }, 92, { confirmee: true });
    assert.deepEqual([d.ecart, d.deficit_possible, d.bilan], [0, false, true]);
  });
  test('chaque cas a sa raison', () => {
    for (const t of [null, 70, 85, 95]) assert.ok(depart(PROFIL, t).raison.length > 10);
  });
});

describe('limites', () => {
  test('le point de la semaine compte le sport du jour dans le minimum', () => {
    const mesures = [...STABLE, objectif(-7, -0.1, -900)];
    const de = sport_du_jour => pointSemaine({ profil: PROFIL, sport: SPORT, sport_du_jour, etat: { semaine: null }, mesures, jour: JOUR }).cible;
    proche(de(300).plancher - de(0).plancher, 300);
    assert.equal(de(300).kcal, Math.ceil(de(300).plancher / 10) * 10);
  });
  const mesure = { ...PROFIL, tour_de_taille_cm: 85 };
  test('plancher : le plus grand des trois', () => {
    proche(plancher(mesure, 200), 30 * 72 * (1 - (64 - 20 * 180 / 85) / 100) + 200);
    assert.equal(plancher({ ...mesure, poids_kg: 120, taille_cm: 190, tour_de_taille_cm: 160 }, 0), 10 * 120 + 6.25 * 190 - 175 + 5);
    assert.equal(plancher({ sexe: 'femme', age: 60, taille_cm: 150, poids_kg: 45, tour_de_taille_cm: 75 }, 0), 1500);
  });
  test('sans tour de taille, la masse maigre est comptée haute', () => {
    assert.ok(plancher(PROFIL, 200) > plancher(mesure, 200));
  });
  test('10 % et 300 kcal au plus', () => {
    const l = limiter(1000, mesure, 0, 2500);
    assert.equal(l.cible, 2250);
    assert.match(l.raison, /10 %/);
    assert.equal(limiter(1000, mesure, 0, 3500).cible, 3200);
  });
  test('sans déficit permis : le maintien', () => {
    for (const p of [PROFIL, { ...mesure, tour_de_taille_cm: 80 }, { ...mesure, poids_kg: 64 }]) {
      const l = limiter(2300, p, 0, 2500);
      assert.equal(l.cible, 2500);
      assert.ok(l.raison);
    }
  });
  test('le plancher passe avant tout, avec sa raison', () => {
    const l = limiter(1500, mesure, 600, 1600);
    assert.equal(l.cible, l.plancher);
    assert.ok(l.cible > 1600);
    assert.match(l.raison, /minimum/);
  });
  test('une cible permise ne bouge pas', () => {
    const { cible, raison } = limiter(2400, mesure, 0, 2500);
    assert.deepEqual([cible, raison], [2400, null]);
  });
  test('une cible ou un maintien absurde ne passe pas', () => {
    assert.equal(limiter(NaN, mesure, 0, 2500).cible, 2500);
    assert.ok(limiter(-500, mesure, NaN, NaN).cible >= 1675);
  });
});

describe('objectif accepté', () => {
  test('rien : maintien, sans correction', () => {
    assert.deepEqual(objectifDe([], JOUR), { ecart: 0, correction: 0, derniere: null, garde: false, deficit_depuis: null, palier_depuis: null, fin_deficit: null });
  });
  test('durées du palier, du déficit et du maintien', () => {
    const m = [objectif(-90, -0.05), objectif(-60, -0.05, 100), objectif(-34, -0.1, 100), objectif(-6, 0, 100), objectif(5, -0.1)];
    const o = objectifDe(m, JOUR);
    assert.deepEqual([o.ecart, o.correction, o.derniere, o.fin_deficit], [0, 100, le(-6), le(-6)]);
    const avant = objectifDe(m, le(-10));
    assert.deepEqual([avant.ecart, avant.palier_depuis, avant.deficit_depuis], [-0.1, le(-34), le(-90)]);
  });
  test('« garder » ne change rien, sauf la date', () => {
    const m = [objectif(-60, -0.05, 100)], o = objectifDe([...m, garder(objectifDe(m, JOUR), JOUR)], JOUR);
    assert.deepEqual([o.ecart, o.correction, o.palier_depuis, o.derniere, o.garde], [-0.05, 100, le(-60), JOUR, true]);
  });
  test('deux objectifs le même jour : le dernier écrit gagne, dans n’importe quel ordre', () => {
    const m = [objectif(0, 0, 100, { modifie: '2027-06-28T18:05:00.000Z' }), objectif(0, 0, 50, { modifie: '2027-06-28T18:00:00.000Z' })];
    assert.equal(objectifDe(m, JOUR).correction, 100);
    assert.equal(objectifDe(m.reverse(), JOUR).correction, 100);
  });
  test('un enregistrement abîmé est ignoré', () => {
    const m = [{ type: 'objectif', ecart: -0.1, correction: 0 }, { type: 'signes', signes: ['faim'] }, { type: 'signes', jour: JOUR }, { type: 'poids' }];
    assert.equal(objectifDe(m, JOUR).ecart, 0);
    assert.equal(point({ mesures: m }).proposition, null);
  });
  test('les besoins suivent l’objectif, dans les limites', () => {
    const m = [...STABLE, objectif(-7, -0.05, 100)], b = besoinsSuivis(PROFIL, SPORT, { mesures: m, jour: JOUR });
    proche(b.maintien, FORMULE + 100);
    proche(b.cible, (FORMULE + 100) * 0.95);
    assert.equal(b.proteines, besoins(PROFIL, SPORT, -0.05).proteines);
    proche(b.lipides, b.cible * 0.25 / 9);
    assert.equal(b.raison, null);
  });
  test('sans mesure récente du poids ou de la taille, le déficit ne s’applique plus', () => {
    for (const reste of [pesees(), tailles()]) {
      const b = besoinsSuivis(PROFIL, SPORT, { mesures: [...reste, objectif(-7, -0.1)], jour: JOUR });
      proche(b.cible, FORMULE);
      assert.ok(b.raison);
    }
  });
  test('le profil prend les valeurs mesurées, pas les vieilles', () => {
    const p = profilMesure(PROFIL, STABLE.map(m => ({ ...m, valeur: m.type === 'poids' ? 70 : 84 })), JOUR);
    assert.deepEqual([p.poids_kg, p.tour_de_taille_cm, p.poids_mesure], [70, 84, true]);
    const vieux = profilMesure(PROFIL, STABLE.map(m => ({ ...m, jour: ajouterJours(m.jour, -29) })), JOUR);
    assert.deepEqual([vieux.poids_kg, vieux.tour_de_taille_cm, vieux.poids_mesure], [72, null, false]);
  });
});

describe('répétitions', () => {
  test('en baisse deux semaines de suite', () => {
    const r = repetitions(muscus(7, i => (i < 2 ? [6, 6] : i < 4 ? [7, 7] : [8, 8])), JOUR);
    assert.equal(r.baisse, true);
    assert.deepEqual(r.exercices.sort(), ['fentes', 'pompes']);
  });
  test('stables, ou une seule semaine en baisse : non', () => {
    assert.equal(repetitions(muscus(7), JOUR).baisse, false);
    assert.equal(repetitions(muscus(7, i => (i < 2 ? [6, 6] : [8, 8])), JOUR).baisse, false);
  });
  test('une étape plus dure ou une séance allégée ne se comparent pas', () => {
    const s = muscus(7, i => (i < 2 ? [5, 5] : i < 4 ? [7, 7] : [9, 9]));
    for (const x of s.slice(0, 2)) for (const e of x.series) e.position = 1;
    assert.equal(repetitions(s, JOUR), null);
    assert.equal(repetitions(muscus(7, i => [9 - i, 9 - i], { reduite: true }), JOUR), null);
  });
  test('trois semaines sans muscu : rien à dire', () => assert.equal(repetitions([], JOUR), null));
});

describe('point de la semaine : ce qu’il montre', () => {
  test('tout est vide : des raisons, aucun chiffre, aucune proposition', () => {
    const p = point({ seances: [] });
    assert.equal(p.proposition, null);
    for (const x of [p.apport, p.poids, p.taille, p.depense]) {
      assert.ok(x.manque);
      assert.ok(Object.entries(x).every(([k, v]) => k === 'jours' || typeof v !== 'number'));
    }
    proche(p.cible.kcal, 2560);
    assert.equal(p.depart.cas, 'non_mesure');
  });
  test('les séances des 7 derniers jours', () => {
    const p = point({ seances: [muscu(le(-1), 'A'), muscu(le(-3), 'B'), rameur(le(0), 'vagues', 'endurance'), muscu(le(-7), 'A'), { ...muscu(le(-2), 'A'), fin: undefined }] });
    assert.deepEqual(p.seances, { total: 3, muscu: 2, rameur: 1 });
  });
  test('stable au maintien, tour de taille en baisse : rien à proposer', () => {
    const p = point({ mesures: [...pesees(), ...tailles(s => 85 - s * 0.25)], notes: journees(2560) });
    assert.equal(p.taille.verdict, 'baisse_confirmee');
    assert.equal(p.proposition, null);
  });
  test('mesure à refaire, marche, bilan : des conseils', () => {
    const conseils = m => point({ mesures: m }).conseils.map(c => c.id);
    assert.deepEqual(conseils([{ jour: JOUR, type: 'taille', valeur: 92 }]), ['refaire_taille']);
    assert.deepEqual(conseils([{ jour: JOUR, type: 'taille', valeur: 85 }]), ['marche']);
    assert.ok(conseils([...pesees(), { jour: le(-1), type: 'taille', valeur: 92 }, { jour: JOUR, type: 'taille', valeur: 91 }]).includes('bilan_medical'));
    assert.ok(conseils([...pesees(() => 58)]).includes('maigreur'));
    assert.ok(conseils([...STABLE, signes(0, 'vertiges')]).includes('vertiges'));
  });
});

describe('proposition : la cible suit la dépense réelle', () => {
  test('jeu d’essai : +215 demandés, 150 accordés, 2 420 kcal', () => {
    const v = [65.2, 65.5, 64.6, 65.2, 64.7, 64.8, 65.6, 65.0, 64.9, 65.0, 65.1, 64.7, 64.9, 64.5, 64.7, 64.6, 64.2, 64.1, 64.0, 64.5, 64.6, 64.6, 64.7, 64.1, 64.4, 64.5, 64.7, 64.3];
    const essai = v.map((valeur, i) => ({ jour: le(i - 27), type: 'poids', valeur }));
    const d = depenseReelle({ apports: v.map((_, i) => ({ jour: le(i - 27), kcal: 2270, complet: true })), pesees: essai, depart: 2266, jour: JOUR }, { fenetre: 28, minimum: 27, pesees_min: 15 });
    assert.equal(plafonner(d.kcal - 2270), 150);
    assert.equal(2270 + plafonner(d.kcal - 2270), 2420);
  });
  test('il maigrit sans le vouloir : la cible monte, 150 au plus', () => {
    const p = point({ mesures: [...pesees(s => 72 - 0.25 * (s + 8)), ...tailles()], notes: journees(2560) });
    assert.equal(p.proposition.type, 'hausse');
    assert.equal(p.proposition.correction, 150);
    assert.equal(p.proposition.ecart, 0);
    proche(p.proposition.cible, 2710, 10);
    assert.ok(p.proposition.raison);
  });
  test('perte de plus de 0,5 % par semaine sans repas notés : la cible monte aussi, puis s’arrête', () => {
    const base = [...pesees(s => 72 - 0.5 * (s + 8)), ...tailles()];
    assert.equal(point({ mesures: base }).proposition.type, 'hausse');
    // 0,5 kg par semaine : 550 kcal par jour. Déjà relevé de 540 en 4 semaines : rien de plus.
    assert.equal(point({ mesures: [...base, objectif(-20, 0, 270), objectif(-8, 0, 540)] }).proposition, null);
  });
  test('au maintien, une seule semaine de perte rapide ne suffit pas', () => {
    const m = [...pesees(s => (s === 0 ? 70 : 72)), ...tailles(s => 85 - s * 0.25)];
    const p = point({ mesures: m });
    assert.ok(tendancePoids(m, JOUR, 28).pct_par_semaine < -0.5);
    assert.equal(p.proposition, null);
  });
  test('une hausse par semaine', () => {
    const m = [...pesees(s => 72 - 0.25 * (s + 8)), ...tailles()];
    assert.equal(point({ mesures: [...m, objectif(-6, 0, 150)], notes: journees(2560) }).proposition, null);
  });
  test('poids stable et repas peu notés : la cible ne descend pas', () => {
    assert.equal(point({ mesures: [...pesees(), ...tailles(s => 85 - s * 0.25)], notes: journees(2100) }).proposition, null);
  });
  test('poids et tour de taille en hausse : elle descend de 150 au plus', () => {
    const p = point({ mesures: [...pesees(s => 72 + 0.25 * s), ...tailles(s => 85 + 0.25 * s)], notes: journees(2560) });
    assert.equal(p.taille.verdict, 'hausse');
    assert.equal(p.proposition.type, 'baisse');
    assert.ok(p.proposition.correction < 0 && p.proposition.correction >= -150);
  });
  test('poids en hausse, taille stable (muscle, eau) : rien', () => {
    assert.equal(point({ mesures: [...pesees(s => 72 + 0.25 * s), ...tailles()], notes: journees(2560) }).proposition, null);
  });
  test('une hausse passée peut s’annuler, sans descendre sous le calcul de départ', () => {
    const p = point({ mesures: [...pesees(s => 72 + 0.05 * s), ...tailles(s => 85 - s * 0.25), objectif(-60, 0, 100)], notes: journees(2400) });
    assert.equal(p.proposition.type, 'baisse');
    assert.equal(p.proposition.correction, 0);
  });
});

describe('proposition : ouvrir un déficit', () => {
  const type = o => point(o).proposition?.type ?? null;
  test('8 semaines sans baisse, poids stable, 13 muscus : −5 %', () => {
    const p = point({ mesures: STABLE }).proposition;
    assert.deepEqual([p.type, p.ecart, p.correction], ['deficit', -0.05, 0]);
    proche(p.cible, FORMULE * 0.95, 5);
  });
  test('il manque une condition : rien', () => {
    assert.equal(type({ mesures: STABLE, seances: muscus(12) }), null);
    assert.equal(type({ mesures: [...pesees(undefined, 7), ...tailles(undefined, 7)] }), null, 'moins de 8 semaines');
    assert.equal(type({ mesures: tailles() }), null, 'poids inconnu');
    assert.equal(type({ mesures: pesees() }), null, 'taille inconnue');
    assert.equal(type({ mesures: [...pesees(s => 72 - 0.2 * s), ...tailles()] }), null, 'poids en hausse');
    assert.equal(type({ mesures: [...pesees(), ...tailles(() => 80)] }), null, 'sous 81 cm');
    assert.equal(type({ mesures: [...pesees(() => 64), ...tailles()], profil: { ...PROFIL, poids_kg: 64 } }), null, 'indice sous 20');
    assert.equal(type({ mesures: [...STABLE, signes(-7, 'sommeil'), signes(0, 'fatigue')] }), null, 'fatigue');
    assert.equal(type({ mesures: STABLE, seances: muscus(18, i => (i < 2 ? [6, 6] : i < 4 ? [7, 7] : [8, 8])) }), null, 'répétitions en baisse');
    assert.equal(type({ mesures: [...STABLE, objectif(-90, -0.05), objectif(-40, 0)] }), null, 'maintien trop court');
  });
  test('mesure trop variable : 4 semaines de plus, une seule fois', () => {
    const bruit = n => [...pesees(undefined, n), ...tailles(s => 85 + (Number.isInteger(s) ? 3 : -3), n)];
    const p = point({ mesures: bruit(9) });
    assert.equal(p.taille.verdict, 'trop_variable');
    assert.equal(p.proposition, null);
    assert.ok(p.conseils.some(c => c.id === 'geste'));
    assert.equal(type({ mesures: bruit(13) }), 'deficit');
  });
  test('grand tour de taille confirmé : −10 % d’emblée, avec le conseil médical', () => {
    const m = [...pesees(), { jour: le(-2), type: 'taille', valeur: 92 }, { jour: JOUR, type: 'taille', valeur: 91 }];
    const p = point({ mesures: m });
    assert.deepEqual([p.proposition.type, p.proposition.ecart], ['deficit', -0.1]);
    assert.ok(p.cible.kcal - p.proposition.cible <= 260);
    assert.equal(type({ mesures: [...pesees(), { jour: JOUR, type: 'taille', valeur: 91 }] }), null);
    assert.equal(type({ mesures: [...m, objectif(-50, -0.1), objectif(-20, 0)] }), null, 'moins de 4 semaines au maintien');
  });
});

describe('proposition : pendant un déficit', () => {
  const prop = (o, ...plus) => point({ ...o, mesures: [...(o.mesures ?? STABLE), ...plus] }).proposition;
  const retour = (p, motif) => { assert.deepEqual([p?.type, p?.ecart], ['maintien', 0]); assert.match(p.raison, motif); };
  test('tout va bien : on garde', () => assert.equal(prop({}, objectif(-30, -0.05)), null));
  test('retour au maintien : perte trop rapide', () => {
    retour(prop({ mesures: [...pesees(s => 72 - 0.4 * (s + 8)), ...tailles()] }, objectif(-30, -0.05)), /0,5 %/);
  });
  test('trois pesées ne suffisent pas à juger la perte', () => {
    const m = [{ jour: le(-20), type: 'poids', valeur: 73 }, { jour: le(-10), type: 'poids', valeur: 72 }, { jour: JOUR, type: 'poids', valeur: 71 }, ...tailles()];
    assert.equal(prop({ mesures: m }, objectif(-20, -0.05)), null);
  });
  test('retour au maintien : répétitions, fatigue', () => {
    retour(prop({ seances: muscus(18, i => (i < 2 ? [6, 6] : i < 4 ? [7, 7] : [8, 8])) }, objectif(-30, -0.05)), /répétitions/);
    retour(prop({}, objectif(-30, -0.05), signes(-7, 'faim'), signes(0, 'fatigue')), /deux semaines/);
  });
  test('un signe une seule semaine, ou parti depuis : on garde', () => {
    assert.equal(prop({}, objectif(-30, -0.05), signes(0, 'faim')), null);
    assert.equal(prop({}, objectif(-30, -0.05), signes(-7, 'faim'), signes(0)), null);
    assert.equal(prop({}, objectif(-30, -0.05), signes(-27, 'faim'), signes(-20, 'faim')), null);
  });
  test('retour au maintien : déficit plus permis, mesures absentes', () => {
    retour(prop({ mesures: [...pesees(), ...tailles(() => 80)] }, objectif(-30, -0.05)), /81 cm/);
    retour(prop({ mesures: tailles() }, objectif(-30, -0.05)), /pesée/);
    retour(prop({ mesures: pesees() }, objectif(-30, -0.05)), /tour de taille/);
  });
  test('la sécurité passe même après un accord de la veille, pas après « garder »', () => {
    const faim = [signes(-7, 'faim'), signes(0, 'faim')];
    retour(prop({}, objectif(-30, -0.05), objectif(-1, -0.05, 100), ...faim), /deux semaines/);
    assert.equal(prop({}, objectif(-30, -0.05), objectif(-1, -0.05, 0, { garde: true }), ...faim), null);
  });
  test('8 semaines à −5 % sans effet : −10 %', () => {
    const p = prop({}, objectif(-56, -0.05));
    assert.deepEqual([p.type, p.ecart], ['deficit', -0.1]);
  });
  test('8 semaines à −5 % avec effet : on garde, 12 semaines au plus', () => {
    const mesures = [...pesees(s => 72 - 0.12 * s, 13), ...tailles(s => 85 - 0.2 * s, 13)];
    const baisse = [...pesees(s => 70 - 0.12 * s, 13), ...tailles(s => 83 - 0.2 * s, 13)];
    for (const m of [mesures, baisse]) assert.equal(prop({ mesures: m }, objectif(-60, -0.05)), null);
    retour(prop({ mesures: baisse }, objectif(-84, -0.05)), /12 semaines/);
  });
  test('à −5 %, le poids seul ou le tour de taille seul suffit pour garder', () => {
    assert.equal(prop({ mesures: [...pesees(s => 72 - 0.12 * s), ...tailles()] }, objectif(-60, -0.05)), null);
    assert.equal(prop({ mesures: [...pesees(), ...tailles(s => 85 - 0.2 * s)] }, objectif(-60, -0.05)), null);
  });
  test('−10 % : 4 semaines au plus', () => {
    assert.equal(prop({}, objectif(-27, -0.1)), null);
    retour(prop({}, objectif(-28, -0.1)), /4 semaines/);
  });
  test('sans assez de mesures au bout de 8 semaines : maintien', () => {
    const m = [{ jour: le(-1), type: 'poids', valeur: 72 }, { jour: le(-1), type: 'taille', valeur: 85 }];
    retour(prop({ mesures: m }, objectif(-56, -0.05)), /mesures/);
  });
});

describe('une proposition n’est qu’une proposition', () => {
  test('rien ne change sans accord ; accepter() donne ce qu’il faut enregistrer', () => {
    const copie = structuredClone(STABLE), p = point({ mesures: STABLE });
    assert.deepEqual(STABLE, copie);
    proche(besoinsSuivis(PROFIL, SPORT, { mesures: STABLE, jour: JOUR }).cible, FORMULE);
    const suite = [...STABLE, accepter(p.proposition, JOUR)];
    const b = besoinsSuivis(PROFIL, SPORT, { mesures: suite, jour: JOUR });
    assert.equal(Math.round(b.cible / 10) * 10, p.proposition.cible);
  });
  test('« garder » : pas de nouvelle proposition pendant 7 jours', () => {
    const p = point({ mesures: STABLE }), m = [...STABLE, garder(p.objectif, le(-6))];
    assert.equal(point({ mesures: m }).proposition, null);
    assert.equal(point({ mesures: [...STABLE, garder(p.objectif, le(-7))] }).proposition.type, 'deficit');
  });
});

describe('au hasard : jamais sous les planchers', () => {
  // Générateur fixe : un échec se rejoue.
  const hasard = graine => () => { graine = (graine + 0x6D2B79F5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const FAUX = [NaN, null, undefined, 0, -5, 650, 'x', Infinity];

  /** Les règles de la section 8 de la conception, écrites une seconde fois, sans le moteur. */
  function verifier(b, { profil, poids, taille, sport_du_jour, contexte }) {
    const repos = 10 * poids + 6.25 * profil.taille_cm - 5 * profil.age + (profil.sexe === 'femme' ? -161 : 5);
    const dit = `${b.cible} — ${contexte}`;
    assert.ok(Number.isFinite(b.cible), dit);
    assert.ok(b.cible >= 1500 - 1e-6 && b.cible >= repos - 1e-6, dit);
    assert.ok(b.cible >= b.maintien - Math.min(300, b.maintien * 0.1) - 1e-6, dit);
    if (taille) {
      const gras = (profil.sexe === 'femme' ? 76 : 64) - 20 * profil.taille_cm / taille;
      assert.ok(b.cible >= 30 * poids * (1 - gras / 100) + sport_du_jour - 1e-6, dit);
    }
    const imc = poids / (profil.taille_cm / 100) ** 2;
    if (!taille || taille < Math.round(0.45 * profil.taille_cm) || imc < 20) assert.ok(b.cible >= b.maintien - 1e-6, dit);
  }

  test('des objectifs quelconques, des mesures quelconques', () => {
    const r = hasard(1), entre = (a, b) => a + (b - a) * r();
    for (let n = 0; n < 4000; n++) {
      const profil = { sexe: r() < 0.5 ? 'femme' : 'homme', age: Math.round(entre(18, 80)), taille_cm: Math.round(entre(150, 200)), poids_kg: Math.round(entre(45, 120)), activite: entre(1.3, 1.7) };
      const poids = r() < 0.8 ? entre(40, 130) : null, taille = r() < 0.8 ? entre(60, 130) : null;
      const mesures = [...(poids ? [{ jour: JOUR, type: 'poids', valeur: poids }] : []), ...(taille ? [{ jour: JOUR, type: 'taille', valeur: taille }] : []),
        ...Array.from({ length: 5 }, () => ({ jour: le(-Math.round(entre(0, 90))), type: r() < 0.5 ? 'poids' : 'taille', valeur: FAUX[Math.floor(r() * FAUX.length)] })),
        ...Array.from({ length: 3 }, () => objectif(-Math.round(entre(0, 90)), r() < 0.1 ? NaN : entre(-0.6, 0.1), r() < 0.1 ? undefined : entre(-1500, 300)))];
      const sport_du_jour = entre(0, 600);
      verifier(besoinsSuivis(profil, entre(0, 200), { mesures, jour: JOUR, sport_du_jour }), { profil, poids: poids ?? profil.poids_kg, taille, sport_du_jour, contexte: `tirage ${n}` });
    }
  });

  test('deux ans de points de la semaine, chaque réponse au hasard', () => {
    let deficits = 0, hausses = 0, baisses = 0, retours = 0;
    for (let n = 0; n < 150; n++) {
      const r = hasard(1000 + n), entre = (a, b) => a + (b - a) * r();
      const profil = { sexe: r() < 0.5 ? 'femme' : 'homme', age: Math.round(entre(20, 65)), taille_cm: Math.round(entre(155, 190)), activite: 1.5 };
      profil.poids_kg = Math.round(entre(18, 28) * (profil.taille_cm / 100) ** 2);
      let poids = profil.poids_kg, taille = entre(0.42, 0.52) * profil.taille_cm, mesures = [], notes = [], seances = [];
      const derive = entre(-0.004, 0.004), bruit = entre(0.2, 1), assidu = r() < 0.7;
      for (let s = 0; s < 104; s++) {
        const jour = le(7 * s);
        poids *= 1 + derive * (r() < 0.9 ? 1 : -2); taille += entre(-0.15, 0.13);
        if (r() < 0.95) mesures.push({ jour, type: 'poids', valeur: r() < 0.02 ? FAUX[Math.floor(r() * FAUX.length)] : poids + entre(-bruit, bruit) });
        for (const d of [0, 3]) if (r() < 0.95) mesures.push({ jour: ajouterJours(jour, d - 6), type: 'taille', valeur: taille + entre(-bruit, bruit) });
        if (r() < 0.5) mesures.push({ jour, type: 'signes', signes: r() < 0.15 ? ['fatigue'] : [] });
        for (let d = 0; d < 7; d++) if (r() < (assidu ? 0.95 : 0.5)) notes.push({ ...journees(entre(1400, 2900), 1)[0], id: ajouterJours(jour, -d), jour: ajouterJours(jour, -d) });
        seances.push(muscu(ajouterJours(jour, -1), 'A'), muscu(ajouterJours(jour, -4), 'B'));
        mesures = mesures.filter(m => m.type === 'objectif' || ecartJours(m.jour, jour) < 100);
        notes = notes.filter(j => ecartJours(j.jour, jour) < 70);
        seances = seances.slice(-20);

        const p = pointSemaine({ profil, sport: 60, etat: { semaine: null }, seances, journees: notes, mesures, jour });
        const avant = objectifDe(mesures, jour), q = p.proposition;
        if (q) {
          assert.ok([0, -0.05, -0.1].includes(q.ecart));
          assert.ok(Math.abs(q.correction - avant.correction) <= 150, `correction de ${avant.correction} à ${q.correction}`);
          assert.ok(q.raison && Number.isFinite(q.cible));
          deficits += q.type === 'deficit'; hausses += q.type === 'hausse'; baisses += q.type === 'baisse'; retours += q.type === 'maintien';
          if (r() < 0.8) mesures.push(accepter(q, jour)); else mesures.push(garder(p.objectif, jour));
        }
        const m = profilMesure(profil, mesures, jour), sport_du_jour = entre(0, 500);
        verifier(besoinsSuivis(profil, 60, { mesures, jour, sport_du_jour }), { profil, poids: m.poids_kg, taille: m.tour_de_taille_cm, sport_du_jour, contexte: `personne ${n}, semaine ${s}` });
      }
    }
    assert.ok(deficits > 20 && hausses > 20 && baisses > 5 && retours > 20, `tout a été essayé : ${[deficits, hausses, baisses, retours]}`);
  });
});
