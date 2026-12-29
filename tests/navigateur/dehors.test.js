// Manger dehors : noter le jour même, retrouver ce qu'on a nommé, l'annoncer d'avance. CAPTURES=dossier : des images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromePresent } from './pilote.mjs';
import { neuf, ouvrirCarnet } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { contenuRepas } from '../exemples/repas.js';
import { ajouterJours } from '../../moteur/dates.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const repas = contenuRepas(), LUNDI = '2027-01-04', MARDI = ajouterJours(LUNDI, 1);
const complet = { ...paquet, profil: { ...repas.profil, ...paquet.profil }, aliments: repas.aliments, recettes: repas.recettes, sport: repas.sport, annee: repas.annee };

test('manger dehors', options, async t => {
  const o = await ouvrirCarnet(complet, neuf());
  t.after(() => o.nav.fermer());
  await o.avancer(Math.round((new Date(`${LUNDI}T20:00:00`) - Date.now()) / 1000));
  await o.rouvrir();
  // l'écran a pu se dessiner avant l'avance de l'horloge : le redessiner à la bonne date
  await o.aller('repas');
  await o.visible(`[data-jour-repas="${LUNDI}"][aria-pressed="true"]`);
  await o.aller('aujourdhui');
  await o.nav.attendre(() => document.querySelector('.ecran-aujourdhui h1')?.textContent.includes('4 janvier'));
  const mange = async jour => (await o.table('journees')).find(x => x.id === jour)?.mange ?? {};
  const noteLe = async (jour, moment, f = e => e) => { for (let i = 0; i < 200; i++) { const e = (await mange(jour))[moment]; if (f(e)) return e; await new Promise(r => setTimeout(r, 50)); } throw new Error(`rien de noté : ${jour} ${moment}`); };
  const texte = s => o.nav.evaluer(x => document.querySelector(x)?.innerText, s);
  const capture = async nom => {
    if (!process.env.CAPTURES) return;
    await o.nav.attendre(() => [...document.querySelectorAll('dialog img')].slice(0, 6).every(i => i.complete && i.naturalWidth));
    await o.nav.capturer(join(process.env.CAPTURES, `${nom}.png`), { entier: false });
  };

  await t.test('le soir même : le dîner est proposé, une pizza, un dessert, un nom', async () => {
    await o.action('mange-dehors');
    await o.visible('[data-dehors="pizza"]');
    assert.equal(await o.nav.evaluer(() => document.querySelector('[aria-label="Quel repas"] [aria-pressed="true"]').dataset.valeur), 'diner');
    assert.equal(await o.nav.evaluer(() => document.querySelectorAll('[data-dehors]').length), 14);
    await capture('dehors-plats');
    await o.toucher('[data-dehors="pizza"]');
    await o.visible('[data-extra="dessert"]');
    assert.match(await texte('[data-total-dehors]'), /900 kcal/);
    await o.toucher('[data-extra="dessert"]');
    await o.nav.attendre(() => document.querySelector('[data-total-dehors]').innerText.includes('190 kcal'));
    await o.toucher('[data-extra="vin"]');
    await o.toucher('[data-extra="vin"]');
    assert.match(await texte('[data-extra="vin"]'), /× 2/);
    await o.toucher('[data-extra="vin"]');
    assert.equal(await o.nav.evaluer(() => document.querySelector('[data-extra="vin"]').getAttribute('aria-pressed')), 'false');
    await o.nav.saisir('[aria-label="Nom à garder"]', 'Chez Léa');
    await capture('dehors-regler');
    await o.action('noter-dehors');
    const e = await noteLe(LUNDI, 'diner');
    assert.deepEqual([e.nom, e.valeurs.kcal], ['Pizza (Chez Léa), dessert', 1190]);
    await o.nav.attendre(() => document.querySelector('#ecran').innerText.includes('Pizza (Chez Léa)'));
    assert.ok(await o.nav.evaluer(() => document.querySelector('[data-moment="diner"] img')?.src.endsWith('plats/pizza.webp')));
  });

  await t.test('un repas nommé revient en haut, pour un autre moment', async () => {
    await o.action('mange-dehors');
    await o.toucher('[aria-label="Quel repas"] [data-valeur="dejeuner"]');
    await o.toucher('[data-deja="0"]');
    await o.visible('[data-action="noter-dehors"]');
    assert.equal(await o.nav.evaluer(() => document.querySelector('[aria-label="Nom à garder"]').value), 'Chez Léa');
    await o.action('noter-dehors');
    assert.equal((await noteLe(LUNDI, 'dejeuner')).nom, 'Pizza (Chez Léa), dessert');
  });

  await t.test('annoncé la veille : hors des courses, puis annulé', async () => {
    const articles = async () => { await o.aller('courses/cette'); await o.visible('[data-article]'); return o.nav.evaluer(() => document.querySelector('.ecran-courses').innerText); };
    const avant = await articles();
    await o.aller(`repas/${MARDI}`);
    await o.toucher(`.choisir[data-jour="${MARDI}"] [data-manger-dehors="diner"]`);
    await o.toucher('[data-dehors="autre"]');
    await o.nav.saisir('[aria-label="Ce que tu as mangé"]', 'Chez des amis');
    await o.action('noter-dehors');
    await noteLe(MARDI, 'diner');
    await o.visible('[data-dehors-note="diner"]');
    assert.match(await texte('[data-dehors-note="diner"]'), /Chez des amis[\s\S]*Prévu dehors/);
    assert.notEqual(await o.nav.evaluer(() => document.querySelector('[data-avis]').dataset.avis), 'non');
    assert.match(await texte('[data-avis]'), /Journée estimée[\s\S]*au moins \d+ g/);
    assert.equal(await o.nav.evaluer(() => !!document.querySelector('[data-action="corriger"]')), false);
    if (process.env.CAPTURES) await o.nav.capturer(join(process.env.CAPTURES, 'dehors-prevu.png'), { entier: true });
    assert.notEqual(await articles(), avant);
    await o.aller('demain/travail');
    await o.nav.attendre(() => document.querySelector('[data-moment="diner"]')?.innerText.includes('Chez des amis'));
    await o.aller(`repas/${MARDI}`);
    await o.toucher(`.choisir[data-jour="${MARDI}"] [data-dehors-note="diner"]`);
    await o.action('annuler-dehors');
    await o.visible('[data-manger-dehors="diner"]');
    assert.deepEqual(await mange(MARDI), {});
    assert.equal(await articles(), avant);
  });

  await t.test('en mode sans chiffres, aucune calorie', async () => {
    await o.nav.evaluer(async () => { const b = await import('/modules/base.js'); await b.regler('repas', { ...await b.reglage('repas'), sans_chiffres: true }); });
    await o.aller('aujourdhui');
    await o.action('mange-dehors');
    await o.toucher('[data-dehors="sushis"]');
    await o.visible('[data-action="noter-dehors"]');
    assert.doesNotMatch(await texte('dialog'), /kcal/);
    assert.deepEqual(await o.erreurs(), []);
  });
});
