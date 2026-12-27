import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lancer, chromePresent } from './pilote.mjs';

const racine = fileURLToPath(new URL('../../', import.meta.url));

test('le pilote conduit un téléphone simulé', { skip: !chromePresent() && 'Chrome absent' }, async t => {
  const nav = await lancer({ racine });
  t.after(() => nav.fermer());
  await nav.ouvrir('tests/navigateur/vide.html');

  await t.test('écran de téléphone tactile', async () => {
    assert.deepEqual(await nav.evaluer(() => [innerWidth, innerHeight, navigator.maxTouchPoints > 0]), [412, 915, true]);
  });

  await t.test('arguments, attente et erreurs de la page', async () => {
    assert.equal(await nav.evaluer(async (a, b) => a + b, 'é', 'à'), 'éà');
    await nav.evaluer(() => { setTimeout(() => { window.pret = 'oui'; }, 150); });
    assert.equal(await nav.attendre(() => window.pret), 'oui');
    await assert.rejects(nav.evaluer(() => { throw new Error('boum'); }), /boum/);
    await assert.rejects(nav.attendre(() => false, { delai: 200 }), /attente/);
  });

  await t.test('toucher et saisir', async () => {
    await nav.evaluer(() => {
      document.body.innerHTML = '<div style="height:2000px"></div><input id="champ" value="avant"><button id="b">Valider</button>';
      document.querySelector('#b').addEventListener('click', () => { window.touches = (window.touches ?? 0) + 1; });
    });
    await nav.saisir('#champ', 'cérémonie');
    await nav.cliquer('#b');
    assert.equal(await nav.evaluer(() => document.querySelector('#champ').value), 'cérémonie');
    assert.equal(await nav.attendre(() => window.touches), 1);
  });

  await t.test('capture, hors ligne, rechargement', async () => {
    const image = join(tmpdir(), `carnet-capture-${process.pid}.png`);
    await nav.capturer(image);
    assert.ok((await stat(image)).size > 500);
    await rm(image);
    await nav.horsLigne(true);
    assert.equal(await nav.evaluer(() => navigator.onLine), false);
    await nav.horsLigne(false);
    await nav.recharger();
    assert.equal(await nav.evaluer(() => window.touches ?? 0), 0);
  });

  await t.test('tuer relance le même profil', async () => {
    const base = (mode, valeur) => new Promise((ok, non) => {
      const ouverture = indexedDB.open('essai');
      ouverture.onupgradeneeded = () => ouverture.result.createObjectStore('t');
      ouverture.onerror = () => non(ouverture.error);
      ouverture.onsuccess = () => {
        const tr = ouverture.result.transaction('t', mode, { durability: 'strict' });
        const demande = mode === 'readwrite' ? tr.objectStore('t').put(valeur, 1) : tr.objectStore('t').get(1);
        tr.oncomplete = () => ok(demande.result);
      };
    });
    await nav.evaluer(base, 'readwrite', 'gardée');
    await nav.tuer();
    assert.equal(await nav.evaluer(base, 'readonly'), 'gardée');
  });
});
