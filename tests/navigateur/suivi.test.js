// L'onglet « Suivi » avec 0, 3 et 60 mesures, en clair et en sombre. CAPTURES=dossier : des images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, neuf, ouvrirCarnet, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { contenuRepas } from '../exemples/repas.js';
import { ajouterJours } from '../../moteur/dates.js';

const options = { skip: !chromePresent() && 'Chrome absent', timeout: 180000 };
const repas = contenuRepas();
const complet = { ...paquet, profil: { ...repas.profil, ...paquet.profil }, aliments: repas.aliments, recettes: repas.recettes, sport: repas.sport, annee: repas.annee };

const capture = async (o, nom) => {
  if (!process.env.CAPTURES) return;
  for (const [theme, suffixe] of [['light', 'clair'], ['dark', 'sombre']]) {
    await o.nav.theme(theme);
    await o.nav.capturer(join(process.env.CAPTURES, `${nom}-${suffixe}.png`), { entier: true });
  }
  await o.nav.theme('light');
};
const compte = (o, s) => o.nav.evaluer(x => document.querySelectorAll(x).length, s);
const ouvrirSuivi = async (o, chemin = '') => {
  await o.aller(chemin ? `suivi/${chemin}` : 'suivi');
  await o.visible(`.ecran-suivi[data-vue="${chemin || 'accueil'}"]`);
};
const semer = (o, table, lignes) => o.nav.evaluer(async (t, l) => { const base = await import('/modules/base.js'); for (const x of l) await base.ecrire(t, x); }, table, lignes);

/** n mesures de chaque sorte, sans variation : un poids tous les `pas` jours, deux tours de taille par semaine. */
const mesures = (n, pas) => Array.from({ length: n }, (_, i) => {
  const jour = ajouterJours(AUJOURDHUI, -(n - 1 - i) * pas);
  return [
    { id: `poids-${jour}`, jour, type: 'poids', valeur: 60 + [0.2, -0.1, 0, -0.2, 0.1][i % 5] },
    { id: `taille-${jour}`, jour, type: 'taille', valeur: 80 + [0.3, -0.3, 0][i % 3] },
  ];
}).flat();

test('sans aucune mesure : chaque vue le dit et ne trace rien', options, async t => {
  const o = await ouvrirCarnet(complet, neuf());
  t.after(() => o.nav.fermer());
  await ouvrirSuivi(o);
  await o.visible('[data-point]');
  await capture(o, 'vide-accueil');
  for (const vue of ['poids', 'taille', 'muscu', 'rameur', 'apports']) {
    await ouvrirSuivi(o, vue);
    assert.equal(await compte(o, 'svg.graphe'), 0, vue);
    if (vue !== 'apports') assert.ok(await compte(o, '.graphe-vide') > 0, vue);
    await capture(o, `vide-${vue}`);
  }
  assert.deepEqual(await o.erreurs(), []);
});

test('saisir un poids et un tour de taille, puis trois mesures : les courbes paraissent', options, async t => {
  const o = await ouvrirCarnet(complet, neuf());
  t.after(() => o.nav.fermer());
  await ouvrirSuivi(o, 'poids');
  await o.nav.saisir('[name="poids"]', '60.4');
  await o.action('noter-poids');
  await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('mesures')).length === 1);
  await o.visible('[data-mesure]');
  await o.nav.saisir('[name="poids"]', '60.2');
  await o.action('noter-poids');
  await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('mesures'))[0].valeur === 60.2);
  assert.equal((await o.table('mesures')).length, 1, 'une pesée par jour : la seconde corrige la première');

  await ouvrirSuivi(o, 'taille');
  await o.nav.saisir('[name="lecture-1"]', '80');
  await o.nav.saisir('[name="lecture-2"]', '82');
  await o.visible('[name="lecture-3"]');
  await o.nav.saisir('[name="lecture-3"]', '80.5');
  await o.action('noter-taille');
  await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('mesures')).some(x => x.type === 'taille'));
  assert.equal((await o.table('mesures')).find(x => x.type === 'taille').valeur, 80.5);

  await semer(o, 'mesures', mesures(3, 3));
  for (const vue of ['poids', 'taille']) {
    await ouvrirSuivi(o);
    await ouvrirSuivi(o, vue);
    await o.visible('svg.graphe');
    assert.equal(await compte(o, 'svg.graphe circle.point'), 3, vue);
    await capture(o, `trois-${vue}`);
  }
  await ouvrirSuivi(o);
  await capture(o, 'trois-accueil');
  assert.deepEqual(await o.erreurs(), []);
});

test('soixante mesures, des séances et des repas : les courbes, le point, « d’accord »', options, async t => {
  const journal = passe(complet, 80);
  const avecConsole = journal.seances.filter(s => s.genre === 'rameur');
  avecConsole.forEach((s, i) => Object.assign(s, { distance_m: 5000 + 40 * i, watts: 80 + i }, i % 6 === 0 ? { test_m: 1800 + 10 * i } : {}));
  const o = await ouvrirCarnet(complet, journal);
  t.after(() => o.nav.fermer());
  await semer(o, 'mesures', mesures(60, 2));
  const entree = { nom: 'Repas', estimee: false, valeurs: { kcal: 500, proteines: 30, glucides: 50, lipides: 15, fibres: 8, omega3: 0.4, calcium: 250, fer: 3, iode: 30, zinc: 3, b12: 0.5, vit_d: 0, sel: 1, au_moins: ['iode'] } };
  await semer(o, 'journees', Array.from({ length: 7 }, (_, i) => {
    const jour = ajouterJours(AUJOURDHUI, -(i + 1));
    return { id: jour, jour, mange: { petit_dejeuner: entree, dejeuner: entree, collation: entree, diner: entree } };
  }));

  for (const vue of ['poids', 'taille', 'muscu', 'rameur', 'apports']) {
    await ouvrirSuivi(o, vue);
    if (vue !== 'apports') await o.visible('svg.graphe');
    await capture(o, `soixante-${vue}`);
  }
  assert.match(await o.texte(), /au moins/);
  await o.action('b12-compris');
  await o.nav.attendre(() => !document.querySelector('[data-action="b12-compris"]'));

  await ouvrirSuivi(o, 'poids');
  await o.toucher('svg.graphe [data-jour]:last-of-type');
  assert.match(await o.nav.evaluer(() => document.querySelector('.lecture').textContent), /kg/);

  await ouvrirSuivi(o);
  await o.visible('[data-action="accord-objectif"]');
  assert.equal(await compte(o, '[data-proposition]'), 1);
  await capture(o, 'soixante-accueil');
  await o.action('accord-objectif');
  await o.nav.attendre(() => !document.querySelector('[data-proposition]'));
  const objectifs = (await o.table('mesures')).filter(x => x.type === 'objectif');
  assert.deepEqual(objectifs.map(x => x.ecart), [-0.05]);
  await o.visible('[data-signes]');

  await o.aller('reglages');
  await o.visible('.ecran-reglages');
  assert.match(await o.texte(), /5 % de moins/);
  assert.deepEqual(await o.erreurs(), []);
});
