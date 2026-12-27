import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, ecouter, ouvrirCarnet, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };
const rang = o => o.nav.evaluer(() => Number(document.querySelector('.rame').dataset.rang));

test('rameur complet : cran trouvé, coupure, bips', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 1));
  t.after(() => o.nav.fermer());
  const duJour = async () => (await o.table('seances')).find(x => x.jour === AUJOURDHUI);
  // cet essai avance l'horloge de près de deux heures : le soir, il part de midi pour ne pas passer minuit
  const heure = new Date().getHours();
  if (heure >= 20) await o.avancer((12 - heure) * 3600);

  await o.action('commencer');
  await o.action('partir');
  await o.visible('[data-action="relancer"]');
  await ecouter(o.nav);
  await o.action('relancer');
  await o.visible('[data-action="pause"]');

  await t.test('le changement de segment sonne à l’heure', async () => {
    await o.avancer(474);
    await o.action('pause');
    await o.action('relancer');
    await o.visible('[data-action="pause"]');
    const { horloge } = (await duJour()).en_cours;
    const son = await o.nav.attendre(() => window.sons[0], { delai: 12000 });
    const ecart = (son - (horloge.depart + horloge.pauses + 480000)) / 1000;
    t.diagnostic(`changement de segment : ${ecart.toFixed(3)} s d’écart`);
    assert.ok(Math.abs(ecart) < 0.5, `écart de ${ecart} s`);
    await o.nav.attendre(() => document.querySelector('.rame.pause'));
    assert.equal(await rang(o), 1);
  });

  await t.test('app tuée : le temps s’arrête au dernier signe de vie', async () => {
    await o.avancer(300);
    await o.nav.attendre(() => document.querySelector('.rame')?.dataset.rang === '2');
    await new Promise(r => setTimeout(r, 5500));
    await o.tuer();
    await o.avancer(3600);
    await o.rouvrir();
    await o.action('reprendre');
    await o.visible('[data-action="relancer"]');
    assert.equal(await rang(o), 2);
    await o.action('relancer');
    await o.visible('[data-action="pause"]');
  });

  await t.test('fin seule, puis saisie et enregistrement', async () => {
    await o.avancer(1500);
    await o.visible('[data-action="enregistrer"], .choix');
    await o.toucher('[aria-label="Cran retenu"] [data-valeur="6"]');
    await o.nav.saisir('[name="distance_m"]', '5200');
    await o.toucher('[aria-label="Gêne au dos"] [data-valeur="1"]');
    await o.action('enregistrer');
    await o.nav.attendre(() => /Fait aujourd/.test(document.querySelector('#ecran').innerText));
    const s = await duJour();
    assert.deepEqual([s.genre, s.modele, s.place, s.premiere, s.prevue_s, s.faite_s, s.cran_retenu, s.distance_m, s.dos], ['rameur', 'cran', 'endurance', 0, 1440, 1440, 6, 5200, 1]);
    assert.ok(s.fin && !s.en_cours);
  });
});

test('test de rameur, puis fractionné avec son avertissement', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 31));
  t.after(() => o.nav.fermer());
  assert.match(await o.texte(), /Rameur/);
  await o.action('commencer');
  await o.action('intense');
  await o.toucher('[aria-label="Cran"] [data-valeur="8"]');
  await o.action('partir');
  await o.action('relancer');
  await o.visible('[data-action="pause"]');
  await o.avancer(500);
  await o.nav.attendre(() => document.querySelector('.rame.rapide'));
  await o.action('douleur');
  await o.visible('.feuille a');
  assert.equal(await o.nav.evaluer(() => document.querySelectorAll('.feuille a[href="tel:15"], .feuille a[href="tel:112"]').length), 2);
  await o.toucher('.feuille [data-action="terminer"]');
  await o.action('enregistrer');
  await o.visible('[data-action="travail"]');
  const s = (await o.table('seances')).find(x => x.jour === AUJOURDHUI);
  assert.ok(s.place === 'fractionne' && s.faite_s >= 499 && s.faite_s < 520, JSON.stringify(s));
  assert.ok((await o.table('evenements')).some(e => e.type === 'intense'));
  assert.deepEqual(await o.erreurs(), []);
});
