// La livraison « Séances » de bout en bout : premier lancement, hors ligne, copie, historique, mise à jour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromePresent } from './pilote.mjs';
import { jouerMuscu, ouvrirCarnet, neuf, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';
import { ecrireVersion } from '../version.mjs';

const options = { skip: !chromePresent() && 'Chrome absent' };
const APP = fileURLToPath(new URL('../../', import.meta.url));
const avecQuestions = { ...paquet, securite: { ...paquet.securite, questionnaire: {
  introduction: 'Sept questions.', precision: 'Seul le résultat est gardé.', si_oui: 'Vois un médecin.',
  questions: Array.from({ length: 7 }, (_, i) => `Question d’essai ${i + 1} ?`),
} } };

const contient = texte => `document.querySelector('#ecran').innerText.includes(${JSON.stringify(texte)})`;
const horsLignePret = o => o.nav.attendre(async () => !!navigator.serviceWorker.controller && !!await (await import('/modules/maj.js')).versionServie(), { delai: 15000 });
const sauvegarde = o => o.nav.evaluer(async () => (await (await import('/modules/base.js')).exporter()).tables);
const viderTout = o => o.nav.evaluer(async () => {
  const base = await import('/modules/base.js');
  for (const t of base.TABLES_EXPORTEES) for (const x of await base.tout(t)) await base.supprimer(t, x.id);
});

test('premier lancement : contenu, sécurité, questionnaire, matériel', options, async t => {
  const o = await ouvrirCarnet(avecQuestions, { seances: [], evenements: [] });
  t.after(() => o.nav.fermer());
  await o.nav.evaluer(async () => { const base = await import('/modules/base.js'); await base.supprimer('contenu', 'actuel'); });
  await o.rouvrir();

  await o.fournir('input[name=contenu]', JSON.stringify(avecQuestions));
  await o.action('neuf');
  for (let page = 0; page < 3; page++) await o.toucher(`[data-action="lu"][data-page="${page}"]`);
  assert.equal(await o.nav.evaluer(() => document.querySelector('[data-action="valider-questionnaire"]')), null, 'rien à valider avant la dernière réponse');
  for (let i = 1; i <= 7; i++) await o.toucher(`[aria-label="Question ${i}"] [data-valeur="non"]`);
  await o.action('valider-questionnaire');
  await o.toucher('[data-objet="barre"] [data-valeur="true"]');
  await o.action('terminer-premier');
  await o.visible('[data-action="commencer"]');

  const evenements = await o.table('evenements');
  assert.deepEqual(evenements.map(e => [e.type, e.resultat]), [['questionnaire', 'non']]);
  assert.deepEqual(Object.keys(evenements[0]).sort(), ['heure', 'id', 'instant', 'jour', 'modifie', 'resultat', 'type'], 'aucune réponse gardée');
  assert.equal((await o.table('reglages')).find(r => r.id === 'materiel').valeur.barre, true);
  assert.deepEqual(await o.erreurs(), []);
});

test('muscu complète sans réseau, app tuée au milieu', options, async t => {
  const o = await ouvrirCarnet(paquet);
  t.after(() => o.nav.fermer());
  await horsLignePret(o);
  o.nav.couper();
  await o.nav.horsLigne(true);
  await o.tuer();

  await o.action('commencer');
  await o.action('partir');
  await jouerMuscu(o, { jusqua: v => v.at(-1) === 'serie-faite' });
  await o.action('serie-faite');
  await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('seances'))[0]?.series.length === 1);
  await o.tuer();
  await o.action('reprendre');
  await jouerMuscu(o);
  await o.action('fini');
  const [s] = await o.table('seances');
  assert.ok(s.fin, 'la séance est close');
  assert.equal(s.series.filter(x => x.fait != null).length, s.prevues);
  assert.deepEqual(await o.erreurs(), []);
});

test('sauvegarder, tout effacer, restaurer à l’identique ; supprimer une séance recalcule la file', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 12), { reglages: { materiel: { barre: true }, elastiques: ['jaune', 'rouge'] } });
  t.after(() => o.nav.fermer());

  await t.test('fichier de sauvegarde puis restauration', async () => {
    await o.aller('reglages');
    await o.visible('[data-action="sauvegarder"]');
    await o.nav.evaluer(() => {
      const creer = URL.createObjectURL;
      URL.createObjectURL = b => { b.text().then(x => { window.fichier = x; }); return creer(b); };
    });
    await o.action('sauvegarder');
    const fichier = await o.nav.attendre(() => window.fichier);
    const avant = await sauvegarde(o);
    assert.deepEqual(JSON.parse(fichier).tables, avant);
    // téléphone neuf : le premier lancement propose la restauration
    await viderTout(o);
    await o.rouvrir();
    await o.fournir('input[name=sauvegarde]', fichier);
    await o.visible('.ecran-aujourdhui');
    assert.deepEqual(await sauvegarde(o), avant);

    // depuis les réglages, après avoir tout changé
    await o.nav.evaluer(async () => (await import('/modules/base.js')).regler('elastiques', ['autre']));
    await o.aller('reglages');
    await o.fournir('input[name=sauvegarde]', fichier);
    await o.action('confirmer');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).reglage('elastiques')).length === 2);
    assert.deepEqual(await sauvegarde(o), avant);
    assert.deepEqual((await o.erreurs()).filter(e => !/^Données restaurées\.\s+Compris$/.test(e)), []);
  });

  await t.test('historique : supprimer la dernière muscu', async () => {
    await o.remplir(paquet, passe(paquet, 12));
    const muscus = (await o.table('seances')).filter(s => s.genre === 'muscu').sort((a, b) => b.jour.localeCompare(a.jour));
    await o.aller('seances');
    await o.toucher('[data-action="historique"]');
    const avant = await o.nav.evaluer(async () => (await import('/modules/carnet.js')).situation().then(s => s.etat.modele));
    await o.toucher(`[data-seance="${muscus[0].id}"]`);
    await o.action('supprimer');
    await o.action('confirmer');
    await o.visible('[data-seance]');
    assert.equal((await o.table('seances')).some(s => s.id === muscus[0].id), false);
    const apres = await o.nav.evaluer(async () => (await import('/modules/carnet.js')).situation().then(s => s.etat.modele));
    assert.notEqual(apres, avant);
    assert.equal(apres, muscus[0].modele, 'le modèle supprimé redevient le prochain');
    assert.deepEqual(await o.erreurs(), []);
  });
});

test('une mise à jour ne s’installe pas pendant une séance', options, async t => {
  const dossier = await mkdtemp(join(tmpdir(), 'carnet-maj-'));
  await cp(APP, dossier, { recursive: true });
  const o = await ouvrirCarnet(paquet, neuf(), { racine: dossier });
  t.after(async () => { await o.nav.fermer(); await rm(dossier, { recursive: true, force: true }); });
  await horsLignePret(o);
  const version = () => o.nav.evaluer(async () => (await import('/modules/maj.js')).versionServie());
  const premiere = await version();

  await o.action('commencer');
  await o.action('partir');
  await o.visible('[data-action="echauffement-fini"]');
  const sw = join(dossier, 'sw.js'), index = join(dossier, 'index.html');
  await writeFile(index, (await readFile(index, 'utf8')).replace('<title>Carnet</title>', '<title>Carnet neuf</title>'));
  await writeFile(sw, ecrireVersion(await readFile(sw, 'utf8'), 'essai-2'));
  await o.nav.evaluer(async () => (await navigator.serviceWorker.ready).update());
  await o.nav.attendre(async () => (await caches.keys()).includes('carnet-essai-2'), { delai: 15000 });
  await new Promise(r => setTimeout(r, 1500));
  assert.equal(await version(), premiere);
  await o.tuer();
  assert.equal(await o.nav.evaluer(() => document.title), 'Carnet', 'toujours l’ancienne, même après l’arrêt de l’app');
  assert.equal(await version(), premiere);

  // d'autres sites peuvent partager l'adresse et ses caches : on n'y touche pas
  await o.nav.evaluer(async () => { await caches.open('autre-site'); });
  await o.action('terminer-ici');
  await o.aller('seances');
  await o.nav.attendre(() => document.title === 'Carnet neuf', { delai: 15000 });
  assert.equal(await version(), 'essai-2');
  assert.deepEqual((await o.nav.evaluer(() => caches.keys())).sort(), ['autre-site', 'carnet-demos', 'carnet-essai-2', 'carnet-meta']);
});

test('une mise à jour s’installe à l’ouverture, sans rien toucher', options, async t => {
  const dossier = await mkdtemp(join(tmpdir(), 'carnet-maj-'));
  await cp(APP, dossier, { recursive: true });
  const o = await ouvrirCarnet(paquet, passe(paquet, 12), { racine: dossier });
  t.after(async () => { await o.nav.fermer(); await rm(dossier, { recursive: true, force: true }); });
  await horsLignePret(o);
  const avant = await sauvegarde(o), sw = join(dossier, 'sw.js'), index = join(dossier, 'index.html');
  await writeFile(index, (await readFile(index, 'utf8')).replace('<title>Carnet</title>', '<title>Carnet neuf</title>'));
  await writeFile(sw, ecrireVersion(await readFile(sw, 'utf8'), 'essai-2'));
  await o.rouvrir();
  const neuve = () => o.nav.attendre(() => document.title === 'Carnet neuf', { delai: 10000 });
  try { await neuve(); } catch (e) {
    // Chrome très chargé garde parfois la nouvelle version en attente : elle passe alors au lancement suivant.
    // Déjà active et pourtant pas adoptée, ce serait un défaut de l'app.
    const attend = await o.nav.evaluer(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
    if (!attend) throw e;
    t.diagnostic('nouvelle version gardée en attente par Chrome : second lancement');
    await o.rouvrir();
    await neuve();
  }
  await o.visible('.ecran-aujourdhui');
  assert.deepEqual(await sauvegarde(o), avant, 'rien de perdu');
});
