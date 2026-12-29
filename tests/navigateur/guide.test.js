// Le guide de la première ouverture, les courses du vrai menu, et aucun « null » à l'écran. CAPTURES=dossier : des images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromePresent } from './pilote.mjs';
import { neuf, ouvrirCarnet, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { contenuRepas } from '../exemples/repas.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const repas = contenuRepas();
const complet = { ...paquet, profil: { ...repas.profil, ...paquet.profil }, aliments: repas.aliments, recettes: repas.recettes, sport: repas.sport, annee: repas.annee };
const capture = async (o, nom) => { if (process.env.CAPTURES) await o.nav.capturer(join(process.env.CAPTURES, `${nom}.png`), { entier: true }); };
const lire = (o, f) => o.nav.evaluer(f);

test('le guide', options, async t => {
  const o = await ouvrirCarnet(complet, neuf(), { reglages: { guide_vu: false } });
  t.after(() => o.nav.fermer());

  await t.test('à la première ouverture, page après page, jusqu’à l’écran du jour', async () => {
    await o.visible('.ecran-guide [data-page="0"]');
    const titres = [];
    for (let n = 0; n < 7; n++) {
      await o.visible(`[data-page="${n}"]`);
      titres.push(await lire(o, () => document.querySelector('#ecran h1').textContent));
      assert.ok(await lire(o, () => !!document.querySelector('.apercu .montre')) || n === 6, titres.at(-1));
      await capture(o, `guide-${n + 1}`);
      await o.action('suite-guide');
    }
    assert.equal(new Set(titres).size, 7);
    await o.visible('.ecran-aujourdhui');
  });
  await t.test('il ne revient pas, sauf à la demande', async () => {
    await o.rouvrir();
    await o.visible('.ecran-aujourdhui');
    await o.toucher('a[href="#/guide"]');
    await o.visible('.ecran-guide');
    await o.action('passer-guide');
    await o.visible('.ecran-aujourdhui');
    await o.aller('reglages');
    await o.action('guide');
    await o.visible('.ecran-guide');
    assert.deepEqual(await o.erreurs(), []);
  });
  await t.test('sans repas dans le contenu, il reste quatre pages', async () => {
    await o.remplir(paquet, neuf(), { guide_vu: false });
    await o.visible('.ecran-guide');
    assert.match(await o.texte(), /1 sur 4/);
    await o.action('passer-guide');
    await o.visible('.ecran-aujourdhui');
  });
  await t.test('jamais par-dessus une séance en cours', async () => {
    await o.remplir(paquet, neuf());
    await o.action('commencer');
    await o.action('partir');
    await o.visible('[data-action="echauffement-fini"]');
    await o.nav.evaluer(async () => (await import('/modules/base.js')).regler('guide_vu', false));
    await o.aller('aujourdhui');
    await o.visible('[data-action="reprendre"]');
  });
});

test('les courses suivent le vrai menu', options, async t => {
  const o = await ouvrirCarnet(complet, neuf());
  t.after(() => o.nav.fermer());
  await o.avancer(Math.round((new Date('2027-01-05T08:00:00') - Date.now()) / 1000));
  await o.rouvrir();
  const articles = () => lire(o, () => Object.fromEntries([...document.querySelectorAll('[data-article]')].map(x => [x.dataset.article, x.checked])));
  const recharger = async () => { await o.aller('repas'); await o.visible('.ecran-repas'); await o.aller('courses/cette'); await o.visible('[data-article]'); };

  await t.test('de mardi à dimanche, les plats en images et tous leurs aliments', async () => {
    await o.aller('courses/cette');
    await o.visible('[data-article]');
    assert.match(await o.texte(), /du 5 janvier.* au 10 janvier/);
    const { plats, aliments } = await o.nav.evaluer(async () => {
      const t = await import('/modules/table.js'), s = await t.situationRepas();
      const r = (await t.repasPrevus(s, ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'])).flatMap(j => j.repas);
      return { plats: [...new Set(r.map(x => x.recette))].sort(), aliments: [...new Set(r.flatMap(x => x.valeurs.ingredients.map(l => l.aliment)))].sort() };
    });
    assert.deepEqual(await lire(o, () => [...document.querySelectorAll('[data-plat]')].map(x => x.dataset.plat).sort()), plats);
    assert.deepEqual(Object.keys(await articles()).filter(x => !x.startsWith('epice_')).sort(), aliments);
    await capture(o, 'courses-menu');
  });
  await t.test('un article coché revient si un plat en demande plus', async () => {
    await o.toucher('[data-article="pois"]');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('courses')).some(x => x.coche && x.g > 0));
    await recharger();
    assert.equal((await articles()).pois, true);
    await o.nav.evaluer(async () => { const b = await import('/modules/base.js'), x = (await b.tout('courses'))[0]; await b.ecrire('courses', { ...x, g: 1 }); });
    await recharger();
    assert.equal((await articles()).pois, false);
  });
  await t.test('un repas noté sort de la liste', async () => {
    const poids = () => lire(o, () => document.querySelector('[data-article="skyr"]').closest('label').innerText);
    const avant = await poids();
    await o.aller('aujourdhui');
    await o.action('tout-mange');
    await o.visible('[data-total]');
    await recharger();
    assert.notEqual(await poids(), avant);
    assert.deepEqual(await o.erreurs(), []);
  });
});

test('aucun écran n’affiche « null », « false » ni « undefined »', options, async t => {
  const o = await ouvrirCarnet({ ...complet, securite: { ...paquet.securite, questionnaire: { introduction: 'Une question.', precision: 'Rien n’est gardé.', questions: ['Question d’essai ?'] } } }, passe(paquet, 12), { reglages: { materiel: { elastiques: false } } });
  t.after(() => o.nav.fermer());
  const vides = [];
  const regarder = async ou => {
    const trouve = await lire(o, () => {
      const l = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) if (/^\s*(null|undefined|false|true|NaN|\[object .*\])\s*$/.test(w.currentNode.data) && !w.currentNode.parentElement.closest('script, style')) l.push(w.currentNode.data);
      return l;
    });
    if (trouve.length) vides.push(`${ou} : ${trouve}`);
  };
  for (const [chemin, classe] of [['aujourdhui'], ['seances'], ['repas'], ['recette/bol_pois', 'recette'], ['recette/mijote', 'recette'], ['recettes'], ['annee'], ['stock'], ['courses/cette', 'courses'], ['courses/prochaine', 'courses'], ['placard'], ['suivi'],
    ['suivi/poids', 'suivi'], ['suivi/taille', 'suivi'], ['suivi/muscu', 'suivi'], ['suivi/rameur', 'suivi'], ['suivi/apports', 'suivi'], ['demain'], ['demain/travail', 'demain'], ['demain/libre', 'demain'], ['reglages'], ['securite'], ['questionnaire'], ['historique'],
    ['exercices'], ['exercices/pompes', 'exercices'], ['explication/rameur', 'explication'], ['bibliotheque'], ['libre'], ['skiff'], ['guide']]) {
    await o.aller(chemin);
    await o.nav.attendre(`location.hash === '#/${chemin}' && !!document.querySelector('.ecran-${classe ?? chemin}')`);
    await regarder(chemin);
  }
  await o.remplir(paquet, neuf());
  await o.action('commencer');
  await o.visible('.ecran-avant');
  await regarder('avant');
  for (const chemin of ['demain', 'repas', 'reglages']) {
    await o.aller(chemin);
    await o.visible(`.ecran-${chemin}`);
    await regarder(`${chemin}, sans repas`);
  }
  assert.deepEqual(vides, []);
});
