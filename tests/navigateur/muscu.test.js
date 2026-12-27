import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, ecouter, jouerMuscu, ouvrirCarnet } from './carnet.mjs';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };

test('muscu complète, app tuée au milieu, bips à l’heure', options, async t => {
  const o = await ouvrirCarnet(paquet);
  t.after(() => o.nav.fermer());

  await t.test('d’aujourd’hui au premier exercice, avec le test de départ', async () => {
    assert.match(await o.texte(), /Muscu A/);
    await o.action('commencer');
    await o.action('partir');
    const vus = await jouerMuscu(o, { tenir: 32, jusqua: v => v.at(-1) === 'serie-faite' });
    assert.deepEqual(vus, ['echauffement-fini', 'tests', 'tenir', 'lacher', 'serie-faite']);
    const [s] = await o.table('seances');
    assert.ok(s.tests.gainage_creux_s >= 32 && s.tests.gainage_creux_s <= 34, String(s.tests.gainage_creux_s));
  });

  await t.test('tuée au milieu d’une série : la valeur, la série faite et le repos sont là', async () => {
    await ecouter(o.nav);
    await o.nav.cliquer('.compteur.geant .plus');
    await o.action('serie-faite');
    await o.nav.attendre(() => /Série 2 sur 2/.test(document.querySelector('.numero').innerText));
    await o.nav.cliquer('.compteur.geant .plus');
    await o.nav.cliquer('.compteur.geant .plus');
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('seances'))[0].en_cours.valeur === 8);
    const [avant] = await o.table('seances');
    await o.tuer();
    await o.rouvrir();
    assert.match(await o.texte(), /Séance en cours/);
    await o.action('reprendre');
    await o.visible('[data-action="serie-faite"]');
    const [apres] = await o.table('seances');
    assert.deepEqual(apres.series, avant.series);
    assert.equal(apres.series[0].fait, 7);
    assert.equal(apres.en_cours.repos_fin, avant.en_cours.repos_fin);
    assert.equal(await o.nav.evaluer(() => document.querySelector('.compteur.geant output').textContent), '8');
    assert.match(await o.texte(), /Repos/);
  });

  await t.test('le bip de fin de repos tombe à l’heure', async () => {
    await o.rouvrir();
    await o.action('reprendre');
    await o.visible('[data-action="serie-faite"]');
    await ecouter(o.nav);
    await o.action('serie-faite');
    await o.toucher('[data-valeur="prevu"]');
    await o.visible('[data-action="serie-faite"]');
    for (let n = 0; n < 3; n++) await o.nav.evaluer(() => [...document.querySelectorAll('.repos button')].find(b => b.textContent.startsWith('−15')).click());
    await new Promise(r => setTimeout(r, 500));
    const [s] = await o.table('seances');
    const son = await o.nav.attendre(() => window.sons[0], { delai: 25000 });
    const ecart = (son - s.en_cours.repos_fin) / 1000;
    t.diagnostic(`fin de repos : ${ecart.toFixed(3)} s d’écart`);
    assert.ok(Math.abs(ecart) < 0.5, `écart de ${ecart} s`);
    await o.nav.attendre(() => document.querySelector('.repos').classList.contains('fini'));
  });

  await t.test('jusqu’au bilan : tout est dans la base, le rameur est proposé', async () => {
    await o.rouvrir();
    await o.action('reprendre');
    await jouerMuscu(o);
    assert.match(await o.texte(), /8 séries sur 8/);
    const [s] = await o.table('seances');
    assert.deepEqual([s.genre, s.modele, s.version, s.jour, s.prevues, s.series.length], ['muscu', 'A', 'complete', AUJOURDHUI, 8, 8]);
    assert.ok(s.fin && !s.en_cours);
    assert.deepEqual(s.ressentis, { pompes: 'prevu', rowing_un_bras: 'prevu', fentes: 'prevu', releves_genoux: 'prevu' });
    assert.deepEqual(s.series.filter(x => x.ex === 'rowing_un_bras').map(x => x.charge), [5, 5]);
    await o.action('enchainer');
    await o.visible('[data-action="partir"]');
    assert.match(await o.texte(), /Trouver son cran/);
    assert.deepEqual(await o.erreurs(), []);
  });
});
