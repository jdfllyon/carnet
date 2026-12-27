import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { lancer, chromePresent } from './pilote.mjs';

const racine = fileURLToPath(new URL('../../', import.meta.url));
const TABLES = ['seances', 'evenements', 'journees', 'mesures', 'stock', 'courses', 'placard', 'reglages'];

// Exécutées dans la page.
const charger = async () => { window.base = await import('/modules/base.js'); };
const toutLire = async tables => Object.fromEntries(await Promise.all(tables.map(async t => [t, await base.tout(t)])));
const effacerBase = () => new Promise((ok, non) => {
  const d = indexedDB.deleteDatabase('carnet');
  d.onsuccess = () => ok(true);
  d.onerror = () => non(d.error);
  d.onblocked = () => non(new Error('base encore ouverte'));
});
const remplir = async () => {
  await base.ecrire('seances', {
    id: 's1', jour: '2027-01-04', heure: '18:00:00', genre: 'muscu', place: 'muscu', modele: 'A', version: 'complete',
    fin: '2027-01-04T18:40:00',
    series: [
      { ex: 'pompes', serie: 1, sur: 2, min: 8, max: 10, tenue: false, cible: 8, fait: 9, charge: null, position: 0, heure: '18:10:00' },
      { ex: 'gainage', serie: 1, sur: 1, min: 20, max: 40, tenue: true, cible: 20, fait: 30, charge: { type: 'élastique ; "vert"' }, position: 1, heure: '18:20:00' },
    ],
  });
  await base.ecrire('seances', { id: 's2', jour: '2027-01-05', heure: '07:00:00', genre: 'rameur', modele: 'E1', faite_s: 1200, distance_m: 4100 });
  await base.ecrire('evenements', { id: 'e1', jour: '2027-01-04', heure: '17:00:00', type: 'cran', valeur: 8 });
  await base.ecrire('mesures', { id: 'm1', jour: '2027-01-04', type: 'taille', valeur: 80.5 });
  await base.ecrire('journees', { id: '2027-01-04', jour: '2027-01-04', etat: 'validée' });
  await base.ecrire('stock', { id: 'p1', portions: 3 });
  await base.ecrire('courses', { id: 'c1', article: 'crème fraîche' });
  await base.ecrire('placard', { id: 'r1', article: 'riz' });
  await base.regler('materiel', { barre: true });
  await base.garderSecret('jeton', 'JETON-ULTRA-SECRET');
};

test('base locale dans Chrome', { skip: !chromePresent() && 'Chrome absent' }, async t => {
  const nav = await lancer({ racine });
  t.after(() => nav.fermer());
  const neuve = async () => {
    await nav.ouvrir('tests/navigateur/vide.html');
    await nav.evaluer(effacerBase);
    await nav.evaluer(charger);
  };
  await neuve();

  await t.test('écrire, lire, supprimer ; identifiant et date de modification', async () => {
    const [ecrit, relu, apres] = await nav.evaluer(async () => {
      const e = await base.ecrire('seances', { jour: '2027-01-04', genre: 'libre' });
      const r = await base.lire('seances', e.id);
      await base.supprimer('seances', e.id);
      return [e, r, await base.tout('seances')];
    });
    assert.match(ecrit.id, /^[0-9a-f-]{36}$/);
    assert.match(ecrit.modifie, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/);
    assert.deepEqual(relu, ecrit);
    assert.deepEqual(apres, []);
  });

  await t.test('une séance réécrite reste un seul enregistrement', async () => {
    const tout = await nav.evaluer(async () => {
      await base.ecrire('seances', { id: 'x', jour: '2027-01-04', genre: 'muscu', series: [] });
      await base.ecrire('seances', { id: 'x', jour: '2027-01-04', genre: 'muscu', series: [{ ex: 'pompes' }] });
      const r = await base.tout('seances');
      await base.supprimer('seances', 'x');
      return r;
    });
    assert.equal(tout.length, 1);
    assert.equal(tout[0].series.length, 1);
  });

  await t.test('une écriture impossible est signalée', async () => {
    await assert.rejects(nav.evaluer(() => base.ecrire('seances', { f: () => 1 })));
    await assert.rejects(nav.evaluer(() => base.ecrire('inconnue', {})));
  });

  await t.test('réglages et secrets', async () => {
    const r = await nav.evaluer(async () => {
      await base.regler('objectif', 'tenir');
      await base.regler('objectif', 'progresser');
      await base.garderSecret('cle', { a: 1 });
      return [await base.reglage('objectif'), await base.reglage('rien'), await base.secret('cle'), await base.secret('rien')];
    });
    assert.deepEqual(r[0], 'progresser');
    assert.equal(r[1] ?? null, null);
    assert.deepEqual(r[2], { a: 1 });
    assert.equal(r[3] ?? null, null);
  });

  await t.test('exporter, vider, importer donne des tables identiques, sans le jeton', async () => {
    await neuve();
    await nav.evaluer(remplir);
    const avant = await nav.evaluer(toutLire, TABLES);
    const texte = await nav.evaluer(async () => JSON.stringify(await base.exporter()));
    const fichier = JSON.parse(texte);
    assert.equal(fichier.format, 1);
    assert.match(fichier.date, /^\d{4}-\d\d-\d\dT/);
    assert.deepEqual(Object.keys(fichier.tables).sort(), [...TABLES].sort());
    assert.doesNotMatch(texte, /JETON-ULTRA-SECRET/);
    await neuve();
    assert.deepEqual(await nav.evaluer(toutLire, TABLES), Object.fromEntries(TABLES.map(t => [t, []])));
    await nav.evaluer(f => base.importer(f), texte);
    assert.deepEqual(await nav.evaluer(toutLire, TABLES), avant);
    assert.equal(await nav.evaluer(() => base.reglage('materiel').then(m => m.barre)), true);
  });

  await t.test('un mauvais fichier ne change rien', async () => {
    await neuve();
    await nav.evaluer(remplir);
    const avant = await nav.evaluer(toutLire, TABLES);
    const bon = await nav.evaluer(() => base.exporter());
    const casse = modifier => { const f = structuredClone(bon); modifier(f); return JSON.stringify(f); };
    const mauvais = {
      'pas du JSON': '{"format": 1,',
      'pas un objet': '[1]',
      'format inconnu': casse(f => { f.format = 2; }),
      'sans tables': casse(f => { delete f.tables; }),
      'table manquante': casse(f => { delete f.tables.stock; }),
      'table inconnue': casse(f => { f.tables.secrets = []; }),
      'table qui n’est pas une liste': casse(f => { f.tables.stock = {}; }),
      'sans identifiant': casse(f => { delete f.tables.seances[1].id; }),
      'identifiant en double': casse(f => { f.tables.seances[1].id = 's1'; }),
      'sans date de modification': casse(f => { delete f.tables.mesures[0].modifie; }),
      'séance sans jour': casse(f => { delete f.tables.seances[0].jour; }),
      'séries qui ne sont pas une liste': casse(f => { f.tables.seances[0].series = 3; }),
      'événement sans type': casse(f => { delete f.tables.evenements[0].type; }),
    };
    for (const [nom, fichier] of Object.entries(mauvais)) {
      await assert.rejects(nav.evaluer(f => base.importer(f), fichier), /Fichier refusé/, nom);
      assert.deepEqual(await nav.evaluer(toutLire, TABLES), avant, nom);
    }
  });

  await t.test('importer remplace les tables et laisse le jeton et le contenu', async () => {
    const r = await nav.evaluer(async () => {
      await base.ecrire('contenu', { id: 'actuel', paquet: { version: 'v' } });
      const f = await base.exporter();
      await base.ecrire('stock', { id: 'en trop' });
      await base.importer(f);
      return [(await base.tout('stock')).map(s => s.id), await base.secret('jeton'), (await base.lire('contenu', 'actuel')).paquet.version];
    });
    assert.deepEqual(r, [['p1'], 'JETON-ULTRA-SECRET', 'v']);
  });

  await t.test('le journal', async () => {
    const j = await nav.evaluer(() => base.lireJournal());
    assert.deepEqual(Object.keys(j), ['seances', 'evenements']);
    assert.deepEqual([j.seances.map(s => s.id), j.evenements.map(e => e.id)], [['s1', 's2'], ['e1']]);
  });

  await t.test('tableau : une ligne par série, une par séance sans série', async () => {
    const texte = await nav.evaluer(() => base.exporterTableau());
    assert.equal(texte.charCodeAt(0), 0xFEFF);
    const lignes = texte.slice(1).trimEnd().split('\r\n');
    assert.deepEqual(lignes, [
      'jour;heure;genre;seance;version;exercice;serie;sur;cible;fait;unite;charge;duree_s;distance_m;tours',
      '2027-01-04;18:00:00;muscu;A;complete;pompes;1;2;8;9;reps;;;;',
      '2027-01-04;18:00:00;muscu;A;complete;gainage;1;1;20;30;s;"{""type"":""élastique ; \\""vert\\""""}";;;',
      '2027-01-05;07:00:00;rameur;E1;;;;;;;;;1200;4100;',
    ]);
  });

  await t.test('une séance survit à un arrêt brutal', async () => {
    await nav.tuer();
    await nav.evaluer(charger);
    assert.equal((await nav.evaluer(() => base.lire('seances', 's1'))).series.length, 2);
  });

  await t.test('stockage protégé demandé à la première écriture, une seule fois', async () => {
    await neuve();
    const n = await nav.evaluer(async () => {
      let demandes = 0;
      navigator.storage.persist = async () => { demandes += 1; return true; };
      await base.tout('seances');
      const avant = demandes;
      await base.ecrire('stock', { id: 'a' });
      await base.regler('r', 1);
      return [avant, demandes];
    });
    assert.deepEqual(n, [0, 1]);
  });

  await t.test('300 séances s’exportent et se restaurent', async () => {
    await neuve();
    const [taille, avant] = await nav.evaluer(async () => {
      for (let i = 0; i < 300; i++) {
        await base.ecrire('seances', {
          id: `s${i}`, jour: '2027-03-01', heure: '18:00:00', genre: 'muscu', modele: 'A',
          series: Array.from({ length: 20 }, (_, n) => ({ ex: 'pompes', serie: n + 1, sur: 20, cible: 8, fait: 9, charge: null, position: 0, heure: '18:10:00' })),
        });
      }
      const f = await base.exporter();
      return [JSON.stringify(f).length, await base.tout('seances')];
    });
    assert.ok(taille > 500_000);
    await nav.evaluer(async () => { window.fichier = JSON.stringify(await base.exporter()); });
    await nav.evaluer(async () => { for (const s of await base.tout('seances')) await base.supprimer('seances', s.id); });
    await nav.evaluer(() => base.importer(window.fichier));
    assert.deepEqual(await nav.evaluer(() => base.tout('seances')), avant);
  });
});

test('copie et contenu sur la vraie base, avec un faux GitHub', { skip: !chromePresent() && 'Chrome absent' }, async t => {
  const nav = await lancer({ racine });
  t.after(() => nav.fermer());
  await nav.ouvrir('tests/navigateur/vide.html');
  await nav.evaluer(charger);
  await nav.evaluer(remplir);
  const r = await nav.evaluer(async () => {
    const { creerCopie } = await import('/modules/copie.js');
    const contenu = await import('/modules/contenu.js');
    const faux = await import('/tests/exemples/github.js');
    const paquet = { format: 1, version: 'v1', profil: {}, programme: {}, rameur: {}, cindy: {}, securite: {}, dessins: {} };
    const github = faux.fauxGitHub({ 'contenu/contenu.json': JSON.stringify(paquet) });
    const copie = creerCopie({ fetch: github.fetch, base, adresse: faux.ADRESSE });
    const recu = await contenu.recupererContenu({ fetch: github.fetch, base, adresse: faux.ADRESSE });
    const envoi = await copie.envoyer();
    const fichier = github.fichiers['sauvegardes/carnet.json'];
    await base.supprimer('seances', 's1');
    const retour = await copie.restaurer();
    return {
      recu: recu.etat, version: (await contenu.contenuActuel()).version, envoi: envoi.etat, retour: retour.etat,
      fuite: fichier.includes('JETON-ULTRA-SECRET'), seances: (await base.tout('seances')).map(s => s.id),
      date: (await copie.etat()).date === envoi.date,
      local: (await contenu.recupererContenu()).etat,
    };
  });
  assert.deepEqual(r, {
    recu: 'ok', version: 'v1', envoi: 'ok', retour: 'ok', fuite: false, seances: ['s1', 's2'], date: true, local: 'sans_depot',
  });
});
