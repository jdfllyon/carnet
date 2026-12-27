// Les cas limites trouvés à la relecture : temps court, arrêt, minuit, élastiques, corrections, copie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, jouerMuscu, neuf, ouvrirCarnet, passe } from './carnet.mjs';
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

test('écrans : conseils, bilan, charges, réglages', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 8, { jusqua: 8 }));
  t.after(() => o.nav.fermer());

  await t.test('courbatures partout après 7 jours : le conseil de consulter est là', async () => {
    await o.action('commencer');
    await o.toucher('[data-valeur="encore"]');
    await o.nav.attendre(contient('Vois un médecin ou un kiné'));
  });

  await t.test('questionnaire qui expire demain : le bilan s’affiche', async () => {
    await o.remplir(paquet, { seances: [], evenements: [{ id: 'q', jour: ajouterJours(AUJOURDHUI, -364), heure: '07:00:00', type: 'questionnaire', resultat: 'non' }] });
    await o.action('commencer');
    await o.action('partir');
    await jouerMuscu(o);
    await o.nav.attendre(contient('questionnaire de santé'));
  });

  await t.test('la charge acceptée au départ survit aux tests remis', async () => {
    await o.remplir(paquet, passe(paquet, 28));
    await o.action('commencer');
    await o.toucher('[data-valeur="legeres"]');
    await o.toucher('[data-valeur="true"]');
    await o.action('partir');
    await o.visible('[data-action="echauffement-fini"]');
    await o.nav.evaluer(async () => {
      const base = await import('/modules/base.js'), s = (await base.tout('seances')).find(x => !x.fin);
      s.en_cours.charges = { rowing_assis: 'fort' };
      await base.ecrire('seances', s);
    });
    await o.rouvrir();
    await o.action('reprendre');
    await o.action('echauffement-fini');
    await o.action('tests-plus-tard');
    await o.visible('[data-action="serie-faite"]');
    const enCours = (await o.table('seances')).find(x => !x.fin).en_cours;
    assert.equal(enCours.charges.rowing_assis, 'fort');
  });

  await t.test('deux appuis sur « Enregistrer » : une seule activité', async () => {
    await o.remplir(paquet, neuf());
    await o.aller('libre');
    await o.visible('[data-action="enregistrer"]');
    await o.nav.evaluer(() => { const b = document.querySelector('[data-action="enregistrer"]'); b.click(); b.click(); });
    await o.visible('.ecran-aujourdhui');
    assert.equal((await o.table('seances')).length, 1);
  });

  await t.test('remplacer la copie du dépôt : la phrase dit ce qui est remplacé', async () => {
    await o.nav.evaluer(async () => (await import('/modules/base.js')).garderSecret('copie', { etat: 'copie_existante', date: null, en_attente: true }));
    await o.aller('reglages');
    await o.action('remplacer-copie');
    await o.nav.attendre(contient('La copie du dépôt sera remplacée'));
  });

  await t.test('en entretien, le test de pompes se redemande', async () => {
    const j = passe(paquet, 125);
    for (const s of j.seances) if (s.tests?.pompes_sol) s.tests.pompes_sol = 8;
    await o.remplir(paquet, j);
    await o.aller('reglages');
    await o.action('test-pompes');
    await o.nav.attendre(contient('Le test viendra'));
  });
  assert.deepEqual(await o.erreurs(), []);
});

test('dos sensible : la note du dos est demandée avant d’enregistrer', options, async t => {
  const j = passe(paquet, 40);
  for (const s of j.seances.filter(x => x.genre === 'rameur').slice(-2)) s.dos = 4;
  const o = await ouvrirCarnet(paquet, j);
  t.after(() => o.nav.fermer());
  await o.aller('bibliotheque');
  await o.visible('[data-modele="C1"]');
  assert.match(await o.nav.evaluer(() => document.querySelector('[data-modele="C1"]').innerText), /dos sensible/);
  await o.toucher('[data-modele="E7"] [data-action="faire"]');
  await o.action('partir');
  await o.action('relancer');
  await o.visible('[data-action="pause"]');
  await o.avancer(300);
  await o.action('pause');
  await o.action('terminer');
  await o.nav.attendre(() => document.querySelector('[data-action="enregistrer"]')?.disabled === true);
  await o.toucher('[aria-label="Gêne au dos"] [data-valeur="1"]');
  await o.action('enregistrer');
  await o.visible('.ecran-aujourdhui');
  assert.deepEqual(await o.erreurs(), []);
});
