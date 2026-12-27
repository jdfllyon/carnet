import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fichiersApp, versionApp } from './version.mjs';

const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('sw.js liste tous les fichiers de l’app et porte la version de leur contenu', () => {
  const sw = lire('sw.js');
  assert.equal(sw.match(/^const VERSION = '(.*)';/m)[1], versionApp(), 'lancer : node tests/version.mjs');
  assert.deepEqual(JSON.parse(sw.match(/^const FICHIERS = (.*);/m)[1]), ['./', ...fichiersApp()]);
});

test('chemins relatifs, l’app vit sous /carnet/', () => {
  for (const f of ['index.html', 'manifest.webmanifest', 'style.css', 'sw.js']) assert.doesNotMatch(lire(f), /(href|src|url)\s*[=:(]\s*["']?\/[a-z]/i, f);
});

test('la page ne parle qu’à elle-même et à api.github.com', () => {
  const regle = lire('index.html').match(/Content-Security-Policy" content="([^"]*)"/)[1];
  assert.match(regle, /default-src 'self'/);
  assert.match(regle, /connect-src 'self' https:\/\/api\.github\.com;/);
  assert.doesNotMatch(regle, /unsafe-eval|script-src[^;]*unsafe/);
});
