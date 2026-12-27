// Les écrans autour des séances. CAPTURES=dossier : une image de chacun.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromePresent } from './pilote.mjs';
import { ouvrirCarnet, neuf, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const contient = texte => `document.querySelector('#ecran').innerText.includes(${JSON.stringify(texte)})`;
const capture = async (o, nom) => { if (process.env.CAPTURES) await o.nav.capturer(join(process.env.CAPTURES, `${nom}.png`), { entier: true }); };

test('réglages, fiches, bibliothèque, activité libre', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 40));
  t.after(() => o.nav.fermer());

  await t.test('roue dentée, matériel et élastiques', async () => {
    await o.toucher('.roue');
    await o.toucher('[data-objet="roue"] [data-valeur="true"]');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).reglage('materiel'))?.roue === true);
    await o.nav.saisir('[aria-label="Élastique 1"]', 'jaune');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).reglage('elastiques'))?.[0] === 'jaune');
    await capture(o, 'reglages');
    await o.action('securite');
    await o.nav.attendre(contient('Poitrine'));
    await capture(o, 'securite');
  });

  await t.test('fiche d’exercice : niveau à la main, blocage et déblocage', async () => {
    await o.aller('seances');
    await o.visible('[data-action="exercices"]');
    await capture(o, 'seances');
    await o.action('exercices');
    await o.visible('[data-ex="pompes"]');
    await capture(o, 'exercices');
    await o.toucher('[data-ex="pompes"]');
    await o.visible('.scene video[data-geste]');
    const niveau = () => o.nav.evaluer(() => document.querySelector('#ecran .titre').textContent);
    const avant = await niveau();
    await o.action('plus-dur');
    await o.nav.attendre(`document.querySelector('#ecran .titre').textContent !== ${JSON.stringify(avant)}`);
    await o.action('bloquer');
    await o.nav.attendre(contient('Exercice bloqué'));
    await capture(o, 'fiche');
    await o.action('debloquer');
    await o.nav.attendre(contient('Aucun blocage'));
  });

  await t.test('bibliothèque : avis, puis une séance à la place de la prévue', async () => {
    await o.aller('bibliotheque');
    await o.toucher('[data-modele="E7"] [data-valeur="refaire"]');
    await o.nav.attendre(() => document.querySelector('[data-modele="E7"] [data-valeur="refaire"]').getAttribute('aria-pressed') === 'true');
    await capture(o, 'bibliotheque');
    await o.toucher('[data-modele="E7"] [data-action="faire"]');
    await o.toucher('[aria-label="Cran"] button:last-child');
    await o.visible('[data-action="partir"], [data-action="intense"]');
    await capture(o, 'avant-choisie');
    await o.action('partir');
    await o.visible('[data-action="relancer"]');
    const s = (await o.table('seances')).find(x => !x.fin);
    assert.equal(s.modele, 'E7');
    await o.action('terminer');
    await o.action('enregistrer');
    await o.visible('.ecran-aujourdhui');
  });

  await t.test('course : la limite puis l’enregistrement', async () => {
    await o.aller('libre');
    await o.toucher('[data-valeur="course"]');
    await o.nav.attendre(contient('8 fois 2 min'));
    await o.nav.saisir('input[name=distance_m]', 3000);
    await o.nav.evaluer(() => document.querySelector('input[name=distance_m]').dispatchEvent(new Event('input')));
    await o.toucher('[data-valeur="true"]');
    await capture(o, 'libre');
    await o.action('enregistrer');
    await o.visible('.ecran-aujourdhui');
    const s = (await o.table('seances')).find(x => x.genre === 'libre');
    assert.deepEqual([s.activite, s.distance_m, s.duree_s, s.remplace_endurance], ['course', 3000, 1800, true]);
    await o.aller('libre');
    await o.toucher('[data-valeur="course"]');
    await o.nav.attendre(contient('3,3 km'));
  });

  await t.test('historique et correction', async () => {
    await o.aller('historique');
    await o.visible('[data-seance]');
    await capture(o, 'historique');
    const muscu = (await o.table('seances')).find(x => x.genre === 'muscu');
    await o.aller(`historique/${muscu.id}`);
    await o.toucher('.compteur .plus');
    await o.nav.attendre(`(async () => (await (await import('/modules/base.js')).lire('seances', ${JSON.stringify(muscu.id)})).series[0].fait === ${muscu.series[0].fait + 1})()`);
    await capture(o, 'detail');
    assert.deepEqual(await o.erreurs(), []);
  });
});

test('premier lancement, en images', options, async t => {
  const o = await ouvrirCarnet(paquet, { seances: [], evenements: [] });
  t.after(() => o.nav.fermer());
  await o.visible('[data-action="neuf"]');
  await capture(o, 'premier-restauration');
  await o.action('neuf');
  await o.visible('[data-action="lu"]');
  await capture(o, 'premier-securite');
  await o.nav.evaluer(async () => (await import('/modules/base.js')).supprimer('contenu', 'actuel'));
  await o.rouvrir();
  await o.visible('input[name=contenu]');
  await capture(o, 'premier-contenu');
  await o.nav.theme('dark');
  await capture(o, 'premier-contenu-sombre');
  await o.nav.theme('light');
  assert.deepEqual(await o.erreurs(), []);
});
