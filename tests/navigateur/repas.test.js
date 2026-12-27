// Une semaine de repas : de la liste de courses au dernier repas. CAPTURES=dossier : des images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromePresent } from './pilote.mjs';
import { neuf, ouvrirCarnet } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { contenuRepas } from '../exemples/repas.js';
import { ajouterJours } from '../../moteur/dates.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const contient = texte => `document.querySelector('#ecran').innerText.includes(${JSON.stringify(texte)})`;
const capture = async (o, nom) => { if (process.env.CAPTURES) await o.nav.capturer(join(process.env.CAPTURES, `${nom}.png`), { entier: true }); };

const repas = contenuRepas();
const complet = { ...paquet, profil: { ...repas.profil, ...paquet.profil }, aliments: repas.aliments, recettes: repas.recettes, sport: repas.sport, annee: repas.annee };
const LUNDI = '2027-01-04';

test('une semaine de repas', options, async t => {
  const o = await ouvrirCarnet(complet, neuf());
  t.after(() => o.nav.fermer());
  await o.avancer(Math.round((new Date(`${LUNDI}T08:00:00`) - Date.now()) / 1000));
  await o.rouvrir();

  const journee = async jour => (await o.table('journees')).find(x => x.id === jour);
  const toutMange = async jour => {
    await o.action('tout-mange');
    await o.nav.attendre(`(async () => Object.keys((await (await import('/modules/base.js')).lire('journees', '${jour}'))?.mange ?? {}).length === 4)()`);
    await o.visible('[data-total]');
  };
  const lendemain = async () => { await o.avancer(86400); await o.rouvrir(); await o.aller('aujourdhui'); await o.visible('[data-repas="diner"]'); };

  await t.test('les courses, à cocher', async () => {
    await o.aller('courses/cette');
    await o.visible('[data-article]');
    await o.toucher('[data-article]');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('courses')).some(x => x.coche));
    await capture(o, 'courses');
    await o.rouvrir();
    await o.aller('courses/cette');
    await o.visible('[data-article]:checked');
  });

  await t.test('lundi : quatre repas, puis « tout mangé comme prévu »', async () => {
    await o.aller('aujourdhui');
    await o.visible('[data-repas="diner"]');
    assert.equal(await o.nav.evaluer(() => document.querySelectorAll('[data-repas]').length), 4);
    await capture(o, 'aujourdhui');
    await toutMange(LUNDI);
    const stock = await o.table('stock');
    assert.ok(stock.length > 0, 'les parts des cuissons sont au stock');
  });

  await t.test('la veille : journée libre, un repas changé, les repas enregistrés', async () => {
    await o.action('libre');
    await o.toucher('[aria-label="Temps pour bouger"] button:last-child');
    await o.visible('[data-changer="diner"]');
    const avant = await o.nav.evaluer(() => document.querySelector('[data-moment="diner"] strong').textContent);
    await o.toucher('[data-changer="diner"]');
    const choisie = await o.nav.attendre(() => document.querySelector('.feuille .autre')?.dataset.recette);
    await o.toucher('.feuille .autre');
    await o.nav.attendre(`document.querySelector('[data-moment="diner"] strong')?.textContent !== ${JSON.stringify(avant)}`);
    await capture(o, 'demain');
    await o.action('valider');
    await o.visible('.ecran-aujourdhui');
    const d = await journee(ajouterJours(LUNDI, 1));
    assert.equal(d.type, 'libre');
    assert.equal(d.menu.repas.find(r => r.moment === 'diner').recette, choisie);
  });

  await t.test('mardi : un dîner dehors, la journée est « estimée »', async () => {
    await lendemain();
    await o.toucher('[data-repas="diner"]');
    await o.action('dehors');
    await o.action('dehors-copieux');
    await o.nav.attendre(contient('journée estimée'));
    await toutMange(ajouterJours(LUNDI, 1));
    const d = await journee(ajouterJours(LUNDI, 1));
    assert.equal(d.mange.diner.valeurs.kcal, 1000);
  });

  await t.test('une saisie annulée rend la part', async () => {
    const avant = (await o.table('stock')).map(p => p.id).sort();
    await o.toucher('[data-repas="dejeuner"]');
    await o.action('annuler-saisie');
    await o.visible('[data-action="tout-mange"]');
    await o.toucher('[data-action="tout-mange"]');
    await o.nav.attendre(`(async () => Object.keys((await (await import('/modules/base.js')).lire('journees', '${ajouterJours(LUNDI, 1)}')).mange).length === 4)()`);
    assert.deepEqual((await o.table('stock')).map(p => p.id).sort(), avant);
  });

  await t.test('autre quantité et aliment cherché', async () => {
    await o.toucher('[data-repas="collation"]');
    await o.action('autre-aliment');
    await o.nav.saisir('[aria-label="Chercher un aliment"]', 'pomme');
    await o.nav.evaluer(() => document.querySelector('[aria-label="Chercher un aliment"]').dispatchEvent(new Event('input')));
    await o.toucher('[data-aliment="pomme"]');
    await o.action('noter-aliment');
    await o.nav.attendre(contient('Pomme, 150 g'));
    await o.toucher('[data-repas="collation"]');
    await o.action('annuler-saisie');
    await o.visible('[data-action="tout-mange"]');
    await toutMange(ajouterJours(LUNDI, 1));
  });

  await t.test('après la réponse du soir, ce qu’il faut préparer est dans « Demain »', async () => {
    await o.action('travail');
    await o.toucher('[aria-label="Temps pour bouger"] button:last-child');
    await o.visible('[data-changer="diner"]');
    await o.action('valider');
    await o.visible('.ecran-aujourdhui [data-demain] .preparer');
    assert.match(await o.nav.evaluer(() => document.querySelector('[data-demain]').innerText), /Préparer la boîte/);
    assert.equal(await o.nav.evaluer(() => !!document.querySelector('.carte.repas .preparer')), false);
  });

  await t.test('mercredi oublié, puis jusqu’au dimanche', async () => {
    await lendemain();                       // mercredi : rien n'est noté
    for (let n = 3; n < 7; n++) { await lendemain(); await toutMange(ajouterJours(LUNDI, n)); }
    const oublie = await journee(ajouterJours(LUNDI, 2));
    assert.ok(!Object.keys(oublie?.mange ?? {}).length);
    await o.aller('repas');
    await o.visible('[data-jour]');
    const ligne = await o.nav.evaluer(j => document.querySelector(`[data-jour="${j}"]`).innerText, ajouterJours(LUNDI, 2));
    assert.match(ligne, /rien de noté/);
    assert.doesNotMatch(ligne, /kcal/);
    await capture(o, 'semaine');
  });

  await t.test('stock, placard, recette, année', async () => {
    await o.aller('stock');
    await o.nav.attendre(contient('Stock cuisiné'));
    await capture(o, 'stock');
    await o.aller('placard');
    await o.toucher('[data-aliment="riz"] [data-valeur="oui"]');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).lire('placard', 'riz'))?.en_stock);
    await o.aller('courses/prochaine');
    await o.visible('[data-article]');
    assert.equal(await o.nav.evaluer(() => !!document.querySelector('[data-article="riz"]')), false);
    await o.aller('recette/mijote');
    await o.nav.attendre(contient('Pour le lot de 4 parts'));
    await capture(o, 'recette');
    const n = (await o.table('stock')).length;
    await o.action('cuisine');
    await o.nav.attendre(contient('Stock cuisiné'));
    assert.equal((await o.table('stock')).length, n + 4);
    await o.aller('annee');
    await o.visible('[data-lundi]');
    assert.equal(await o.nav.evaluer(() => document.querySelectorAll('[data-lundi]').length), 52);
    await capture(o, 'annee');
    assert.deepEqual(await o.erreurs().then(e => e.filter(x => !/parts ajoutées|Liste copiée|Enregistré sur le téléphone/.test(x))), []);
  });

  await t.test('une recette corrigée après coup ne change pas l’historique', async () => {
    await o.aller('repas');
    await o.visible('[data-jour]');
    const lire = () => o.nav.evaluer(j => document.querySelector(`[data-jour="${j}"] small`).textContent, LUNDI);
    const [avant, mange] = [await lire(), (await journee(LUNDI)).mange];
    const corrige = structuredClone(complet);
    corrige.version = 'corrigée';
    for (const r of corrige.recettes) { r.nom = `${r.nom} corrigé`; for (const i of r.ingredients) i.g *= 2; }
    await o.nav.evaluer(async c => (await import('/modules/contenu.js')).importerContenu(c), corrige);
    await o.rouvrir();
    await o.aller('repas');
    await o.visible('[data-jour]');
    assert.equal(await lire(), avant);
    assert.deepEqual((await journee(LUNDI)).mange, mange);
    await o.toucher(`[data-jour="${LUNDI}"] button`);
    await o.nav.attendre(() => document.querySelector('.feuille')?.innerText.length > 0);
    assert.ok(!await o.nav.evaluer(() => document.querySelector('.feuille').innerText.includes('corrigé')));
    await o.toucher('.tete-feuille button');
  });

  await t.test('réglages des repas', async () => {
    await o.aller('reglages');
    await o.toucher('[aria-label="Sans chiffres"] [data-valeur="true"]');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).reglage('repas'))?.sans_chiffres === true);
    await capture(o, 'reglages-repas');
    await o.aller('aujourdhui');
    await o.visible('[data-repas="diner"]');
    assert.doesNotMatch(await o.nav.evaluer(() => document.querySelector('.carte.repas').innerText), /kcal/);
  });
});
