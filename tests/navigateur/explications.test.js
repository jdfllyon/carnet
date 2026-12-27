// Les premières séances : tout est expliqué une page à la fois, les vidéos se lisent, même sans réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { ouvrirCarnet, neuf } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const lit = async o => o.nav.attendre(() => { const v = document.querySelector('.scene video'); return v && !v.error && v.readyState >= 2 && v.videoWidth === 720; }, { delai: 10000 });

test('première muscu : les mots, puis chaque geste avant sa première série', options, async t => {
  const o = await ouvrirCarnet(paquet, neuf(), { reglages: { explications: 'auto' } });
  t.after(() => o.nav.fermer());
  assert.match(await o.texte(), /expliqué pas à pas/);
  await o.action('commencer');
  await o.action('partir');
  await o.nav.attendre(() => /Une série, des répétitions/.test(document.querySelector('#ecran').innerText));
  await o.action('explication-passer');
  await o.visible('[data-action="echauffement-fini"]');
  while (await o.nav.evaluer(() => !!document.querySelector('[data-action="echauffement-suivant"]'))) {
    const avant = await o.nav.evaluer(() => document.querySelector('.mot-cle').textContent);
    await o.action('echauffement-suivant');
    await o.nav.attendre(`document.querySelector('.mot-cle').textContent !== ${JSON.stringify(avant)}`);
  }
  await o.action('echauffement-fini');
  await o.action('tests-plus-tard');

  await o.nav.attendre(() => document.querySelector('.explique video')?.dataset.geste === 'pompes-plan');
  await lit(o);
  await o.action('explication-suivante');
  await o.nav.attendre(() => /Place-toi/.test(document.querySelector('#ecran').innerText));
  await o.nav.attendre(() => { const v = document.querySelector('.explique video'); return v.readyState >= 2 && v.paused && v.currentTime === 0; });
  await o.action('explication-suivante');
  await o.nav.attendre(() => { const v = document.querySelector('.explique video'); return v.playbackRate === 0.5 && v.currentTime > 0.1; });
  await o.action('explication-suivante');
  assert.match(await o.texte(), /À éviter/);

  // app tuée pendant l'explication : elle revient, puis ne se répète pas pour la seconde série
  await o.tuer();
  await o.action('reprendre');
  await o.action('explication-passer');
  await o.action('serie-faite');
  await o.nav.attendre(() => /Série 2 sur 2/.test(document.querySelector('.numero')?.innerText));
  await o.action('serie-faite');
  await o.toucher('[data-valeur="prevu"]');
  // exercice suivant : expliqué à son tour, le repos continue de se voir
  await o.visible('.explique .repos .temps');
  await o.nav.attendre(() => document.querySelector('.explique video').dataset.geste === 'rowing-un-bras');
  assert.deepEqual(await o.erreurs(), []);
});

test('sans réseau, la vidéo se lit et recommence', options, async t => {
  const o = await ouvrirCarnet(paquet);
  t.after(() => o.nav.fermer());
  await o.nav.attendre(async () => !!navigator.serviceWorker.controller && (await (await caches.open('carnet-demos')).keys()).length >= 68, { delai: 30000 });
  o.nav.couper();
  await o.nav.horsLigne(true);
  await o.tuer();
  await o.aller('exercices/pompes');
  await o.visible('.scene video');
  await lit(o);
  await o.nav.evaluer(() => { const v = document.querySelector('.scene video'); window.tours = 0; v.addEventListener('seeked', () => { window.tours += 1; }); v.currentTime = v.duration - 0.3; });
  await o.nav.attendre(() => { const v = document.querySelector('.scene video'); return window.tours >= 2 && !v.paused && v.currentTime < 2; }, { delai: 10000 });
  const p = await o.nav.evaluer(async () => { const r = await fetch('demos/squat.webm', { headers: { range: 'bytes=10-19' } }); return [r.status, r.headers.get('content-range').replace(/\/\d+$/, ''), (await r.arrayBuffer()).byteLength]; });
  assert.deepEqual(p, [206, 'bytes 10-19', 10]);
  assert.deepEqual(await o.erreurs(), []);
});
