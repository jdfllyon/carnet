// Les cas limites trouvés à la relecture : temps court, arrêt, minuit, élastiques, corrections, copie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, neuf, ouvrirCarnet, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { ajouterJours } from '../../moteur/dates.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const contient = texte => `document.querySelector('#ecran').innerText.includes(${JSON.stringify(texte)})`;

test('départs', options, async t => {
  const o = await ouvrirCarnet(paquet);
  t.after(() => o.nav.fermer());

  await t.test('depuis l’onglet Séances, le temps prévu la veille ne bloque pas', async () => {
    await o.nav.evaluer(async jour => (await import('/modules/base.js')).ecrire('journees', { id: jour, jour, type: 'travail', minutes: 0, place: null }), AUJOURDHUI);
    await o.aller('seances');
    await o.toucher('.places .bouton');
    await o.visible('[data-action="partir"]');
  });

  await t.test('un écran de départ laissé ouvert jusqu’au lendemain repose ses questions', async () => {
    await o.nav.evaluer(() => { document.querySelector('.ecran').dataset.marque = 'hier'; });
    await o.avancer(86400);
    await o.nav.cliquer('[data-action="partir"]');
    await o.nav.attendre(() => document.querySelector('.ecran') && !document.querySelector('.ecran').dataset.marque);
    assert.deepEqual(await o.table('seances'), []);
    await o.avancer(-86400);
  });

  await t.test('après un long arrêt, aucun départ avant la réponse sur la cause', async () => {
    await o.remplir(paquet, passe(paquet, 60, { jusqua: 20 }));
    await o.aller('avant/muscu');
    await o.nav.attendre(() => location.hash === '#/aujourdhui');
    await o.visible('[data-action="arret-sante"]');
  });

  await t.test('tous les élastiques retirés : l’app revient aux trois noms de départ', async () => {
    await o.remplir(paquet, passe(paquet, 40), { elastiques: [] });
    const noms = await o.nav.evaluer(async () => (await (await import('/modules/carnet.js')).situation()).elastiques);
    assert.deepEqual(noms, ['léger', 'moyen', 'fort']);
  });
  assert.deepEqual(await o.erreurs(), []);
});

test('activité libre notée juste après minuit : au jour où elle a commencé', options, async t => {
  const o = await ouvrirCarnet(paquet, neuf());
  t.after(() => o.nav.fermer());
  await o.aller('libre');
  await o.visible('[data-action="enregistrer"]');
  await o.avancer(await o.nav.evaluer(() => { const d = new Date(Date.now()); return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 10) - d) / 1000); }));
  await o.action('enregistrer');
  await o.visible('.ecran-aujourdhui');
  const [s] = await o.table('seances');
  assert.deepEqual([s.jour, s.heure.slice(0, 2), s.fin.slice(0, 10)], [AUJOURDHUI, '23', ajouterJours(AUJOURDHUI, 1)]);
});

test('corriger un test après coup change les niveaux ; une rafale de corrections, une seule copie', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 40));
  t.after(() => o.nav.fermer());
  const avecTest = (await o.table('seances')).find(s => s.tests?.pompes_sol != null);
  assert.ok(avecTest);
  await o.aller(`historique/${avecTest.id}`);
  await o.visible('[aria-label="Test, pompes au sol"]');
  await o.nav.evaluer(async () => {
    const { copie } = await import('/modules/carnet.js');
    window.copies = 0;
    copie.envoyer = async () => { window.copies++; return { etat: 'ok' }; };
  });
  for (let i = 0; i < 4; i++) await o.toucher('[aria-label="Test, pompes au sol"] .moins');
  await o.nav.attendre(`(async () => (await (await import('/modules/base.js')).lire('seances', ${JSON.stringify(avecTest.id)})).tests.pompes_sol === 8)()`);
  await o.aller('historique');
  await o.visible('[data-seance]');
  await o.nav.attendre(() => window.copies > 0);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await o.nav.evaluer(() => window.copies), 1);

  const rameur = (await o.table('seances')).find(s => s.test_m != null);
  await o.aller(`historique/${rameur.id}`);
  await o.nav.saisir('input[name=test_m]', 2100);
  await o.nav.attendre(`(async () => (await (await import('/modules/base.js')).lire('seances', ${JSON.stringify(rameur.id)})).test_m === 2100)()`);
  assert.deepEqual(await o.erreurs(), []);
});

test('une copie étrangère dans le dépôt : l’app le dit après la séance', options, async t => {
  const o = await ouvrirCarnet(paquet);
  t.after(() => o.nav.fermer());
  const message = await o.nav.evaluer(async () => {
    const { copie, copier } = await import('/modules/carnet.js');
    copie.envoyer = async () => ({ etat: 'copie_existante' });
    let vu = null;
    await copier(m => { vu = m; });
    return vu;
  });
  assert.match(message ?? '', /Réglages/);
});
