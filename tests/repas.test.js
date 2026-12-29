import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ajouterJours } from '../moteur/dates.js';
import { PRINCIPAUX, trouver } from '../moteur/energie.js';
import { apports, apresJournee, convient, feteDu, recettesDe, semainePermise, noter, paques, prevoirJournee, reglagesRepas, semaineRepas } from '../moteur/repas.js';
import { cuisiner } from '../moteur/stock.js';
import { contenuRepas, simulerRepas } from './exemples/repas.js';

const contenu = contenuRepas(), LUNDI = '2027-01-11';
const de = (j, moment) => j.repas.find(x => x.moment === moment);
const base = x => trouver(contenu, x.recette).base;

describe('calendrier', () => {
  const place = jour => { const s = semaineRepas(contenu, jour); return `${s.saison} ${s.numero}${s.tampon ? ' tampon' : ''}, mois ${s.mois}`; };
  test('avant le début : semaine tampon d’hiver', () => {
    assert.equal(place('2026-12-27'), 'hiver 13 tampon, mois 12');
    assert.equal(place('2027-01-03'), 'hiver 13 tampon, mois 12');
  });
  test('quatre saisons de treize semaines en 2027', () => {
    assert.equal(place('2027-01-04'), 'hiver 1, mois 1');
    assert.equal(place('2027-04-04'), 'hiver 13 tampon, mois 4');
    assert.equal(place('2027-04-05'), 'printemps 1, mois 4');
    assert.equal(place('2027-07-05'), 'ete 1, mois 7');
    assert.equal(place('2027-10-04'), 'automne 1, mois 10');
    assert.equal(place('2028-01-02'), 'automne 13 tampon, mois 12');
  });
  test('le plan vaut les années suivantes, 53e semaine comprise', () => {
    assert.equal(place('2028-01-03'), 'hiver 1, mois 1');
    assert.equal(place('2032-12-30'), 'hiver 13 tampon, mois 12');
    for (let d = '2027-01-04'; d < '2041-01-01'; d = ajouterJours(d, 7)) {
      const s = semaineRepas(contenu, d);
      assert.ok(s.paquet && s.numero >= 1 && s.numero <= 13);
      assert.deepEqual(semaineRepas(contenu, ajouterJours(d, 6)), s);
    }
  });
  test('le cycle de quatre semaines revient', () => {
    assert.equal(semaineRepas(contenu, '2027-02-01').paquet, semaineRepas(contenu, '2027-01-04').paquet);
    assert.notEqual(semaineRepas(contenu, '2027-01-11').paquet, semaineRepas(contenu, '2027-01-04').paquet);
  });
  test('Pâques et les fêtes', () => {
    assert.deepEqual([2027, 2028, 2030, 2038].map(paques), ['2027-03-28', '2028-04-16', '2030-04-21', '2038-04-25']);
    assert.equal(feteDu(contenu, '2027-01-06'), 'galette_des_rois');
    assert.equal(feteDu(contenu, '2027-02-09'), 'galette_des_rois');
    assert.equal(feteDu(contenu, '2027-02-10'), null);
  });
});

describe('ce qu’une recette compte', () => {
  test('œufs, soja, fromage, légumes secs', () => {
    assert.deepEqual(apports(contenu, trouver(contenu, 'omelette')), { legumes_secs: 0, oeufs: 2, soja: 0, fromage: 0 });
    assert.equal(apports(contenu, trouver(contenu, 'soupe')).fromage, 20 / 30);
    assert.equal(apports(contenu, trouver(contenu, 'soupe'), ['tomme']).fromage, 0);
  });
  test('réglages : œufs, soja, légumes doux, matériel, aliment refusé, mois', () => {
    const va = (id, reglages, mois = 1) => convient(contenu, trouver(contenu, id), mois, reglagesRepas(contenu, reglages));
    assert.equal(va('omelette', {}), true);
    assert.equal(va('omelette', { oeufs_max: 0 }), false);
    assert.equal(va('braise', { soja_max: 0 }), false);
    assert.equal(va('galette_pois', { legumes_doux: false }), false);
    assert.equal(va('gratin', { cuisine: { four: false } }), false);
    assert.equal(va('omelette', { sans: ['salade'] }), false);
    assert.equal(va('galette_des_rois', {}, 5), false);
  });
});

describe('la semaine selon les réglages', () => {
  const semaine = semaineRepas(contenu, '2027-01-04');
  test('réglages du profil : rien ne change', () => assert.deepEqual(semainePermise(contenu, semaine, {}), semaine));
  test('une recette refusée est remplacée, sans doublon, toujours de la même façon', () => {
    for (const reglages of [{ oeufs_max: 0 }, { soja_max: 0 }, { sans: ['tomme'] }, { cuisine: { four: false } }]) {
      const s = semainePermise(contenu, semaine, reglages), ids = recettesDe(s.paquet);
      for (const id of ids) assert.ok(convient(contenu, trouver(contenu, id), s.mois, reglagesRepas(contenu, reglages)), `${JSON.stringify(reglages)} : ${id}`);
      assert.equal(new Set(ids).size, ids.length);
      assert.deepEqual(semainePermise(contenu, semaine, reglages), s);
    }
  });
  test('ce qui se cuisine sans être sur la liste est à acheter', () => {
    const j = prevoirJournee(contenu, { jour: '2027-01-05', type: 'libre', reglages: { oeufs_max: 0 } });
    const prevues = new Set(recettesDe(semainePermise(contenu, semaine, { oeufs_max: 0 }).paquet));
    for (const x of j.a_preparer.filter(p => p.quoi === 'acheter')) assert.ok(!prevues.has(x.recette));
  });
  test('une part avec un aliment refusé reste au congélateur', () => {
    const stock = cuisiner([], trouver(contenu, 'gratin'), '2027-01-04', { parts: 2 });
    const j = prevoirJournee(contenu, { jour: '2027-01-05', type: 'libre', stock, reglages: { sans: ['tomme'] } });
    assert.ok(j.repas.every(x => !x.portion));
  });
});

describe('la veille', () => {
  const lot = cuisiner([], trouver(contenu, 'mijote'), ajouterJours(LUNDI, -1));
  test('quatre repas, jamais deux fois la même base', () => {
    const j = prevoirJournee(contenu, { jour: LUNDI, type: 'libre' });
    assert.equal(j.repas.length, 4);
    assert.notEqual(base(de(j, 'dejeuner')), base(de(j, 'diner')));
    assert.ok(j.atteint && Math.abs(j.ecart_kcal) <= 60 && j.total.proteines >= j.besoins.proteines_min);
  });
  test('sans réponse : journée travaillée', () => {
    assert.deepEqual(prevoirJournee(contenu, { jour: LUNDI }), prevoirJournee(contenu, { jour: LUNDI, type: 'travail' }));
  });
  test('travail sans part cuite : repas de placard ; avec une part : elle part', () => {
    assert.equal(de(prevoirJournee(contenu, { jour: LUNDI }), 'dejeuner').recette, 'conserve');
    const j = prevoirJournee(contenu, { jour: LUNDI, stock: lot });
    assert.equal(de(j, 'dejeuner').recette, 'mijote');
    assert.ok(j.a_preparer.some(p => p.quoi === 'boite' && p.feculent.aliment === 'riz' && p.feculent.g === 30 * de(j, 'dejeuner').crans));
  });
  test('sans micro-ondes, un plat chaud reste à la maison', () => {
    const j = prevoirJournee(contenu, { jour: LUNDI, stock: lot, reglages: { cuisine: { micro_ondes_au_travail: false } } });
    assert.notEqual(de(j, 'dejeuner').recette, 'mijote');
  });
  test('la part proche de sa limite passe devant', () => {
    const vieille = cuisiner([], trouver(contenu, 'bol_pois'), ajouterJours(LUNDI, -3), { parts: 1 });
    assert.ok(prevoirJournee(contenu, { jour: LUNDI, stock: [...lot, ...vieille] }).repas.some(x => x.portion === vieille[0].id));
  });
  test('de deux plats prêts un jour libre, le plus gras se mange à midi', () => {
    for (const [gras, leger] of [['mijote', 'braise'], ['braise', 'mijote']]) for (const ordre of [[gras, leger], [leger, gras]]) {
      const c = contenuRepas();
      trouver(c, gras).ingredients.push({ aliment: 'noix', g: 25 });
      const stock = ordre.reduce((s, id) => cuisiner(s, trouver(c, id), ajouterJours(LUNDI, -3), { congeler: 0 }), []);
      const j = prevoirJournee(c, { jour: LUNDI, type: 'libre', stock });
      assert.deepEqual([de(j, 'dejeuner').recette, de(j, 'diner').recette], [gras, leger], ordre.join());
    }
  });
  test('une part périmée n’est jamais proposée', () => {
    const perimee = cuisiner([], trouver(contenu, 'bol_pois'), ajouterJours(LUNDI, -4));
    assert.ok(prevoirJournee(contenu, { jour: LUNDI, stock: perimee }).repas.every(x => !x.portion));
  });
  test('une part du congélateur est à sortir ce soir', () => {
    const gelee = lot.filter(p => p.lieu === 'congelateur').slice(0, 1);
    const j = prevoirJournee(contenu, { jour: LUNDI, stock: gelee });
    assert.deepEqual(j.a_sortir, [{ moment: 'dejeuner', portion: gelee[0].id, recette: 'mijote' }]);
  });
  test('les étapes de la veille sont annoncées quand le plat se cuisine demain', () => {
    const c = contenuRepas();
    for (const r of c.recettes) r.etapes = ['La veille, préparer.'];
    const j = prevoirJournee(c, { jour: LUNDI, type: 'libre' });
    assert.equal(j.a_preparer.filter(p => p.quoi === 'veille').length, 4);
  });
  test('plafonds de la semaine : ce qui est déjà mangé compte', () => {
    const mange = [0, 1].map(n => ({ jour: ajouterJours(LUNDI, n), moment: 'diner', recette: 'omelette' }));
    const j = prevoirJournee(contenu, { jour: ajouterJours(LUNDI, 2), type: 'libre', mange });
    assert.ok(j.repas.every(x => base(x) !== 'oeuf'));
  });
  test('un repas dehors ou une journée oubliée ne bloque rien', () => {
    assert.equal(prevoirJournee(contenu, { jour: ajouterJours(LUNDI, 3), mange: [{ jour: LUNDI, moment: 'diner', recette: null }] }).repas.length, 4);
  });
  test('aucune recette possible : une erreur claire', () => {
    assert.throws(() => prevoirJournee(contenu, { jour: LUNDI, reglages: { sans: ['pois', 'tofu', 'oeuf', 'tomme'] } }), /aucun repas possible/);
  });
});

describe('noter', () => {
  const plat = { moment: 'diner', recette: 'mijote', mois: 1, portion: null, cuisson: { parts: 4, congeler: 2 } };
  test('un lot cuisiné laisse une part au réfrigérateur et deux au congélateur', () => {
    const s = noter(contenu, { stock: [], mange: [] }, LUNDI, plat);
    assert.deepEqual(s.stock.map(p => p.lieu), ['frigo', 'congelateur', 'congelateur']);
    assert.deepEqual(s.mange, [{ jour: LUNDI, ...plat }]);
  });
  test('la cuisson déjà enregistrée n’est pas comptée deux fois', () => {
    const stock = cuisiner([], trouver(contenu, 'mijote'), LUNDI);
    assert.equal(noter(contenu, { stock, mange: [] }, LUNDI, plat).stock.length, 3);
  });
  test('noter deux fois le même repas ne le mange pas deux fois', () => {
    const j = prevoirJournee(contenu, { jour: LUNDI, type: 'libre' });
    const s = apresJournee(contenu, { stock: [], mange: [] }, j);
    assert.deepEqual(apresJournee(contenu, s, j), s);
    assert.equal(s.mange.length, 4);
  });
});

test('trois semaines jouées, congélateur vide au départ : 14 repas par semaine, plafonds tenus', () => {
  for (const k of [0, 4, 6]) {
    const r = simulerRepas(contenu, { travaille: n => n % 7 < k, semaines: 3 });
    for (const s of r.semaines) {
      assert.equal(s.repas, 14);
      assert.ok(s.oeufs <= 4 && s.soja <= 3 && s.fromage <= 5.01 && s.legumes_secs >= 5 && s.legumes_secs <= 8, JSON.stringify(s));
    }
    assert.ok(r.journees.every(j => j.atteint));
  }
});
