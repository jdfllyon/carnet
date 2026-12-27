import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, ouvrirCarnet, passe } from './carnet.mjs';
import { ajouterJours } from '../../moteur/dates.js';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };

test('Cindy complète, puis la journée de demain', options, async t => {
  const suite = { id: 'suite', jour: ajouterJours(AUJOURDHUI, -20), heure: '06:00:00', type: 'suite', mode: 'cindy' };
  const journal = passe(paquet, 91, { evenements: [suite] });
  const o = await ouvrirCarnet(paquet, journal);
  t.after(() => o.nav.fermer());
  assert.match(await o.texte(), /Cindy/);
  await o.action('commencer');
  await o.toucher('[data-valeur="legeres"]');
  if (await o.nav.evaluer(() => !!document.querySelector('[data-action="intense"]'))) await o.action('intense');
  await o.toucher('[aria-label="Élastique vérifié"] button');
  await o.action('partir');
  await o.action('boucle');
  for (let n = 1; n <= 4; n++) {
    await o.visible('[data-action="tour"]');
    await o.avancer(120);
    await o.action('tour');
    await o.nav.attendre(`document.querySelector('.tours')?.textContent === '${n}'`);
  }
  await o.avancer(130);
  await o.action('enregistrer');
  await o.nav.attendre(() => /Fait aujourd/.test(document.querySelector('#ecran').innerText));
  const s = (await o.table('seances')).find(x => x.jour === AUJOURDHUI);
  assert.deepEqual([s.genre, s.place, s.prevue_s, s.faite_s, s.tours, !!s.fin, s.en_cours], ['cindy', 'cindy', 600, 600, 4, true, undefined]);

  await t.test('la veille : type de jour, temps, séance', async () => {
    await o.action('travail');
    await o.toucher('[aria-label="Temps pour bouger"] [data-valeur="30"]');
    await o.action('valider');
    await o.nav.attendre(() => /journée travaillée/.test(document.querySelector('#ecran').innerText));
    const [j] = await o.table('journees');
    assert.deepEqual([j.jour, j.type, j.minutes, j.place], [ajouterJours(AUJOURDHUI, 1), 'travail', 30, null]);
  });
  assert.deepEqual(await o.erreurs(), []);
});
