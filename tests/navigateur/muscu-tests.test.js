import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, jouerMuscu, neuf, ouvrirCarnet, passe } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };

test('muscu de la semaine 5 : questions, tests, nouveaux niveaux, douleur, tenues', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 28));
  t.after(() => o.nav.fermer());
  assert.match(await o.texte(), /semaine 5/);

  await o.action('commencer');
  await o.toucher('[data-valeur="legeres"]');
  await o.toucher('[data-valeur="true"]');   // élastique vérifié
  await o.action('partir');
  const vus = await jouerMuscu(o, { tenir: 50, jusqua: v => v.at(-1) === 'niveaux-vus' });
  assert.deepEqual(vus, ['echauffement-fini', 'tests', 'tenir', 'lacher', 'test-fini', 'niveaux-vus']);
  assert.match(await o.texte(), /sol/);
  await o.action('niveaux-vus');

  await o.action('serie-faite');
  await o.action('douleur');
  await o.toucher('[data-signe="articulation"] summary');
  await o.toucher('[data-ex="pompes"]');
  await o.nav.attendre(() => !/Pompes/.test(document.querySelector('.tete-seance').innerText));
  await jouerMuscu(o);
  const s = (await o.table('seances')).find(x => x.jour === AUJOURDHUI);
  assert.deepEqual([s.tests.pompes_sol, s.douleurs, s.series.filter(x => x.ex === 'pompes').length], [12, ['pompes'], 1]);
  assert.equal(s.series[0].position, 3);
  assert.deepEqual(await o.erreurs(), []);

  await t.test('tenue : temps réel, plus faible côté, valeur corrigeable', async () => {
    await o.remplir({ ...paquet, version: 'v2', programme: { ...paquet.programme, muscu: { ...paquet.programme.muscu, semaines_1_4: { A: [{ ex: 'gainage_creux', tenue_s: [20, 30], par: 'cote', repos_s: 60 }], B: paquet.programme.muscu.semaines_1_4.B } } } }, neuf());
    await o.action('commencer');
    await o.action('partir');
    await o.action('echauffement-fini');
    await o.action('tests-plus-tard');
    for (const duree of [28, 23]) {
      await o.action('tenir');
      await o.visible('[data-action="lacher"]');
      await o.avancer(5 + duree);
      await o.nav.cliquer('[data-action="lacher"]');
      await o.nav.attendre(() => !document.querySelector('[data-action="lacher"]'));
    }
    await o.visible('.repos .plus');
    await o.nav.cliquer('.repos .compteur .plus');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('seances'))[0].series[0].fait > 0);
    await new Promise(r => setTimeout(r, 200));
    const [x] = await o.table('seances');
    assert.ok(x.series[0].fait >= 24 && x.series[0].fait <= 25, String(x.series[0].fait));
    assert.equal(x.tests, undefined);
  });
});
