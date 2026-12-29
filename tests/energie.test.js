import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { additionner, besoins, partage, quantites, regler, sportDuJour, sportMoyen, trouver, valeurs } from '../moteur/energie.js';
import { contenuRepas } from './exemples/repas.js';

const contenu = contenuRepas(), { profil } = contenu;
const proche = (a, b, ecart = 0.01) => assert.ok(Math.abs(a - b) <= ecart, `${a} au lieu de ${b}`);
const JOUR = [['petit_dejeuner', 'bol'], ['dejeuner', 'bol_pois'], ['collation', 'gouter'], ['diner', 'tofu_saute']].map(([moment, recette]) => ({ moment, recette }));
const vise = (cible, proteines_min = 100) => ({ cible, proteines: proteines_min + 5, proteines_min });

describe('besoins', () => {
  test('repos, femme et homme', () => {
    assert.equal(besoins(profil, 0).repos, 1351.5);
    assert.equal(besoins({ ...profil, sexe: 'homme' }, 0).repos, 1517.5);
  });
  test('maintien : activité hors sport, plus le sport une seule fois', () => {
    const b = besoins(profil, 50);
    proche(b.maintien, 1351.5 * 1.5 + 50);
    assert.equal(b.cible, b.maintien);
  });
  test('un déficit baisse la cible et monte les protéines', () => {
    const a = besoins(profil, 0), b = besoins(profil, 0, -0.1);
    proche(b.cible, a.maintien * 0.9);
    assert.deepEqual([a.proteines, a.proteines_min, b.proteines, b.proteines_min], [110, 105, 120, 115]);
  });
  test('le contenu peut fixer un minimum de protéines plus bas, sauf en déficit', () => {
    const p = { ...profil, proteines_min_par_kg: 1.5 };
    assert.deepEqual([besoins(p, 0).proteines, besoins(p, 0).proteines_min], [110, 90]);
    assert.equal(besoins(p, 0, -0.1).proteines_min, 115);
    assert.equal(besoins({ ...p, proteines_min_par_kg: 3 }, 0).proteines_min, 105);
  });
  test('la quantité de laitage ajoutée vient du contenu', () => {
    const c = contenuRepas(), manque = { cible: 2000, proteines: 140, proteines_min: 135 };
    const skyr = x => regler(x, JOUR, manque, 1).repas.flatMap(r => r.ajouts).filter(a => a.role === 'laitage').map(a => a.g);
    assert.ok(skyr(c).length > 0 && skyr(c).every(g => g === 185));
    const avec = par_kg => skyr({ ...c, profil: { ...c.profil, laitage_g: 125, proteines_min_par_kg: par_kg } });
    assert.ok(avec(2.3).length > 0 && avec(2.3).every(g => g === 125));
    assert.ok(avec(1.6).every(g => g === 185));
  });
  test('lipides : 0,8 g par kilo au moins, un quart des calories sinon', () => {
    assert.equal(besoins({ ...profil, activite: 0.9 }, 0).lipides, 48);
    proche(besoins(profil, 0).lipides, 1351.5 * 1.5 / 36);
  });
  test('sport : moyenne de la phase, sans l’activité déjà comptée', () => {
    proche(sportMoyen(contenu, profil), (2 * 1 + 3.5 * 1) * 1351.5 / 24 / 7);
    proche(sportMoyen(contenu, profil, { mode: 'programme', numero: 6 }), (2 * 2 + 3.5 * 1 + 5.8 / 6) * 1351.5 / 168);
    assert.equal(sportMoyen(contenu, profil, { mode: 'entretien', numero: 2 }), sportMoyen(contenu, profil, { mode: 'programme', numero: 12 }));
  });
  test('sport du jour le plus chargé : une muscu et le rameur le plus dur, toujours au-dessus de la moyenne', () => {
    proche(sportDuJour(contenu, profil), (2 * 0.5 + 3.5 * 0.5) * 1351.5 / 24);
    proche(sportDuJour(contenu, profil, { mode: 'programme', numero: 6 }), (2 * 1 + 3.5 * 25 / 60 + 5.8 / 6) * 1351.5 / 24);
    for (let numero = 1; numero <= 13; numero++) assert.ok(sportDuJour(contenu, profil, { mode: 'programme', numero }) > sportMoyen(contenu, profil, { mode: 'programme', numero }));
  });
});

describe('valeurs', () => {
  test('ingrédients, féculent par cran, dessert', () => {
    const v = valeurs(contenu, trouver(contenu, 'omelette'), { crans: 3 });
    proche(v.kcal, 140 + 20 + 57 * 1.5 + 350 * 0.9);
    assert.deepEqual(v.ingredients.map(l => [l.aliment, l.g, l.role]), [['oeuf', 100, 'ingredient'], ['salade', 100, 'ingredient'], ['riz', 90, 'feculent'], ['skyr', 150, 'dessert']]);
    proche(v.ingredients[0].proteines, 12);
  });
  test('une valeur inconnue est signalée, jamais inventée', () => {
    const v = valeurs(contenu, trouver(contenu, 'omelette'));
    assert.deepEqual(v.au_moins, ['iode']);
    assert.equal(v.ingredients[0].iode, null);
  });
  test('le légume change avec le mois', () => {
    const r = trouver(contenu, 'salade_pois');
    assert.equal(quantites(r, { mois: 6 })[1].aliment, 'salade');
    assert.equal(quantites(r, { mois: 1 })[1].aliment, 'chou');
  });
  test('une demi-part, un ajout, un aliment retiré', () => {
    const l = quantites(trouver(contenu, 'bol'), { crans: 2, part: 0.5, sans: ['noix'], ajouts: [{ aliment: 'skyr', g: 100, role: 'laitage' }] });
    assert.deepEqual(l.map(x => [x.aliment, x.g]), [['skyr', 125], ['pomme', 75], ['riz', 30], ['skyr', 100]]);
  });
  test('aliment absent de la table : erreur claire', () => {
    assert.throws(() => valeurs(contenu, { ingredients: [{ aliment: 'licorne', g: 10 }] }), /licorne/);
  });
  test('une somme avec un repas inconnu dit « au moins »', () => {
    const v = valeurs(contenu, trouver(contenu, 'bol'));
    assert.deepEqual(additionner([v, v]).au_moins, ['iode']);
    assert.ok(additionner([v, null]).au_moins.includes('kcal'));
    proche(additionner([v, null]).kcal, v.kcal);
  });
});

describe('regler', () => {
  test('partage des crans : égal, le reste au déjeuner puis au dîner', () => {
    assert.deepEqual([5, 6, 7, 8].map(n => Object.values(partage(n)).join('-')), ['1-2-2', '2-2-2', '2-3-2', '2-3-3']);
  });
  test('à 60 kcal près sur une large plage, 1 à 4 crans par repas', () => {
    for (let cible = 1700; cible <= 2700; cible += 50) {
      const r = regler(contenu, JOUR, vise(cible), 1);
      assert.ok(r.atteint && Math.abs(r.ecart_kcal) <= 60 && r.total.proteines >= 100, `${cible} : ${r.ecart_kcal}, ${r.total.proteines}`);
      for (const x of r.repas) if (x.crans !== null) assert.ok(x.crans >= 1 && x.crans <= 4);
      assert.equal(r.repas[2].crans, null);
    }
  });
  test('seul le féculent change entre deux cibles proches', () => {
    const [a, b] = [2000, 2105].map(c => regler(contenu, JOUR, vise(c), 1).repas);
    assert.deepEqual(a.map(x => [x.ajouts, x.sans]), b.map(x => [x.ajouts, x.sans]));
    assert.equal(b.reduce((t, x) => t + (x.crans ?? 0), 0) - a.reduce((t, x) => t + (x.crans ?? 0), 0), 1);
  });
  test('protéines trop basses : un cran contre un laitage, deux au plus', () => {
    const sans = regler(contenu, JOUR, vise(2100, 90), 1), avec = regler(contenu, JOUR, vise(2100, 140), 1);
    const laitages = r => r.repas.flatMap(x => x.ajouts).filter(a => a.role === 'laitage').length;
    assert.equal(laitages(sans), 0);
    assert.ok(laitages(avec) >= 1 && laitages(avec) <= 2 && avec.atteint);
    assert.equal(laitages(regler(contenu, JOUR, vise(2100, 400), 1)), 2);
    assert.equal(regler(contenu, JOUR, vise(2100, 400), 1).atteint, false);
  });
  test('l’huile qui complète va au déjeuner, jamais au dîner', () => {
    const r = regler(contenu, JOUR, vise(3300), 1).repas;
    assert.ok(r.find(x => x.moment === 'dejeuner').ajouts.some(a => a.aliment === 'huile_olive'));
    assert.ok(!r.find(x => x.moment === 'diner').ajouts.some(a => a.aliment === 'huile_olive'));
  });
  test('au-delà de 4 crans partout, des noix ou de l’huile', () => {
    const r = regler(contenu, JOUR, vise(3150), 1);
    assert.ok(r.repas.every(x => x.crans === null || x.crans === 4));
    assert.ok(r.repas.flatMap(x => x.ajouts).some(a => a.role === 'gras'));
  });
  test('féculent cuit dans le plat : il ne bouge pas, le pain fait le reste', () => {
    for (const cible of [1800, 2200, 2600]) {
      const x = regler(contenu, JOUR.map(j => (j.moment === 'diner' ? { ...j, recette: 'tarte' } : j)), vise(cible), 1).repas[3];
      assert.equal(x.crans, 2);
      assert.ok(x.ajouts.every(a => a.role !== 'feculent' || a.aliment === 'pain_complet'));
    }
  });
  test('un aliment déjà retiré le reste ; une part garde le mois de sa cuisson', () => {
    const r = regler(contenu, JOUR.map(j => (j.moment === 'dejeuner' ? { ...j, recette: 'salade_pois', mois: 6, sans: ['huile_olive'] } : j)), vise(2100), 1).repas[1];
    assert.deepEqual(r.valeurs.ingredients.filter(l => l.role === 'ingredient').map(l => l.aliment), ['pois', 'salade']);
    assert.deepEqual(r.sans, ['huile_olive']);
  });
});
