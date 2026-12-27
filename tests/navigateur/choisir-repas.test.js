// Les repas en tuiles : choisir un jour d'avance, voir l'avis, corriger, retrouver son choix. CAPTURES=dossier : des images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromePresent } from './pilote.mjs';
import { neuf, ouvrirCarnet } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { contenuRepas } from '../exemples/repas.js';
import { ajouterJours } from '../../moteur/dates.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const repas = contenuRepas(), LUNDI = '2027-01-04', JEUDI = ajouterJours(LUNDI, 3);
const complet = { ...paquet, profil: { ...repas.profil, ...paquet.profil }, aliments: repas.aliments, recettes: repas.recettes, sport: repas.sport, annee: repas.annee };

test('choisir ses repas en tuiles', options, async t => {
  const o = await ouvrirCarnet(complet, neuf());
  t.after(() => o.nav.fermer());
  await o.avancer(Math.round((new Date(`${LUNDI}T08:00:00`) - Date.now()) / 1000));
  await o.rouvrir();
  const journee = async jour => (await o.table('journees')).find(x => x.id === jour);
  const choisi = m => o.nav.evaluer(x => document.querySelector(`[data-rangee="${x}"] [aria-pressed="true"]`)?.dataset.recette, m);
  const attendreChoix = (m, id) => o.nav.attendre(`document.querySelector('[data-rangee="${m}"] [aria-pressed="true"]')?.dataset.recette === ${JSON.stringify(id)}`);
  let plat;

  await t.test('jeudi : un autre dîner, l’avis suit', async () => {
    await o.aller('repas');
    await o.toucher(`[data-jour-repas="${JEUDI}"]`);
    await o.visible(`.choisir[data-jour="${JEUDI}"] [data-avis="bon"]`);
    plat = await o.nav.evaluer(() => document.querySelector('[data-rangee="diner"] [aria-pressed="false"][data-niveau="bon"]').dataset.recette);
    await o.toucher(`[data-rangee="diner"] [data-recette="${plat}"]`);
    await attendreChoix('diner', plat);
    await o.visible('[data-avis="bon"]');
    assert.equal((await journee(JEUDI)).choix.diner, plat);
    if (process.env.CAPTURES) await o.nav.capturer(join(process.env.CAPTURES, 'choisir.png'), { entier: true });
  });

  await t.test('un plat qui ne va pas : la raison, puis « Corriger »', async () => {
    const mauvais = await o.nav.evaluer(() => document.querySelector('[data-rangee="diner"] [aria-pressed="false"]:not([data-niveau="bon"])')?.dataset.recette ?? null);
    if (!mauvais) await o.toucher('[data-tout="diner"]');
    const ou = mauvais ? '[data-rangee="diner"] ' : '.feuille ';
    const id = mauvais ?? await o.nav.attendre(() => document.querySelector('.feuille [data-recette]:not([data-niveau="bon"])')?.dataset.recette);
    await o.toucher(`${ou}[data-recette="${id}"]`);
    await attendreChoix('diner', id);
    await o.visible('.avis:not(.bon) .raisons li');
    await o.action('corriger');
    await o.visible('[data-avis="bon"]');
  });

  await t.test('le choix tient quand l’app se rouvre et quand le jour change de genre', async () => {
    await o.toucher('[data-tout="diner"]');
    await o.toucher(`.feuille [data-recette="${plat}"]`);
    await attendreChoix('diner', plat);
    await o.toucher('[aria-label="Journée"] [data-valeur="libre"]');
    await o.nav.attendre(() => document.querySelector('[aria-label="Journée"] [data-valeur="libre"]').getAttribute('aria-pressed') === 'true');
    assert.equal(await choisi('diner'), plat);
    await o.rouvrir();
    await o.aller(`repas/${JEUDI}`);
    await o.visible(`.choisir[data-jour="${JEUDI}"]`);
    assert.equal(await choisi('diner'), plat);
    const j = await journee(JEUDI);
    assert.deepEqual([j.type, j.type_prevu], [undefined, 'libre']);
  });

  await t.test('laisser l’app composer efface les choix', async () => {
    await o.action('recomposer');
    await o.nav.attendre(() => !document.querySelector('[data-action="recomposer"]'));
    assert.equal((await journee(JEUDI)).choix, null);
    assert.deepEqual(await o.erreurs(), []);
  });
});
