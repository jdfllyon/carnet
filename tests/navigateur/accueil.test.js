import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, neuf, ouvrirCarnet, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';

const contient = texte => `document.querySelector('#ecran').innerText.includes(${JSON.stringify(texte)})`;

test('l’écran du jour', { skip: !chromePresent() && 'Chrome absent' }, async t => {
  const o = await ouvrirCarnet(paquet, { seances: [], evenements: [] });
  t.after(() => o.nav.fermer());

  await t.test('sans questionnaire, les séances restent fermées', async () => {
    assert.match(await o.texte(), /questionnaire/);
    assert.equal(await o.nav.evaluer(() => document.querySelector('[data-action="commencer"]')), null);
  });
  await t.test('un « oui » au questionnaire attend l’accord d’un médecin', async () => {
    await o.remplir(paquet, { seances: [], evenements: [{ id: 'q', jour: AUJOURDHUI, heure: '00:00:01', type: 'questionnaire', resultat: 'oui' }] });
    await o.action('accord');
    await o.visible('[data-action="commencer"]');
  });
  await t.test('« Terminer ici » sans rien de fait ne laisse pas de trace', async () => {
    await o.remplir(paquet, neuf());
    await o.action('commencer');
    await o.action('partir');
    await o.visible('[data-action="echauffement-fini"]');
    await o.rouvrir();
    await o.nav.evaluer(() => { location.hash = '#/aujourdhui'; });
    await o.action('terminer-ici');
    await o.visible('[data-action="commencer"]');
    assert.deepEqual(await o.table('seances'), []);
  });
  await t.test('changer : le temps et la séance du jour', async () => {
    await o.action('changer');
    await o.toucher('.autre[data-place="endurance"]');
    await o.nav.attendre(contient('Rameur'));
    await o.action('changer');
    await o.toucher('.feuille [data-valeur="0"]');
    await o.nav.attendre(contient('Repos'));
    assert.equal((await o.table('journees'))[0].minutes, 0);
  });
  await t.test('après un long arrêt, la cause est demandée une seule fois', async () => {
    await o.remplir(paquet, passe(paquet, 60, { jusqua: 20 }));
    await o.action('arret-sante');
    await o.nav.attendre(contient('accord d’un médecin'));
    await o.rouvrir();
    await o.action('pause-simple');
    await o.visible('[data-action="commencer"]');
    assert.match(await o.texte(), /reprise/);
    await o.rouvrir();
    await o.visible('[data-action="commencer"]');
  });
  await t.test('onglet Séances', async () => {
    await o.toucher('#onglets a[href="#/seances"]');
    await o.nav.attendre(contient('Dernières séances'));
    assert.deepEqual(await o.erreurs(), []);
  });
});
