import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromePresent } from './pilote.mjs';
import { AUJOURDHUI, ouvrirCarnet, passe } from './carnet.mjs';
import { decoder, encoder } from '../../moteur/skiff.js';
import { paquet } from '../exemples/paquet.js';

const options = { skip: !chromePresent() && 'Chrome absent' };

/** Le PC se fait passer pour un téléphone, et le lien vers Skiff est retenu au lieu de partir. */
const telephone = o => o.nav.evaluer(() => {
  Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 16) Chrome/143', configurable: true });
  window.liens = [];
  addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="intent:"]');
    if (a) { window.liens.push(a.href); e.preventDefault(); }
  }, true);
});
const ouvertes = async o => (await o.table('seances')).filter(x => x.jour === AUJOURDHUI);
const recue = async o => {
  const lien = await o.nav.attendre(() => window.liens.at(-1));
  return decoder(lien.match(/\?d=([\w-]+)#/)[1]);
};
const resultat = async (o, plus) => encoder({ v: 1, sid: 's1', nom: 'x', t: await o.nav.evaluer(() => Date.now()), s: 1440, m: 5200, w: 90, c: 20, ...plus });

test('séance prévue : envoyée à Skiff, reçue, notée', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 1));
  t.after(() => o.nav.fermer());

  await t.test('sur le PC, pas de bouton Skiff', async () => {
    await o.action('commencer');
    await o.visible('[data-action="partir"]');
    assert.equal(await o.nav.evaluer(() => !!document.querySelector('[data-action="skiff"]')), false);
  });

  let id;
  await t.test('le départ enregistre la séance et ouvre Skiff', async () => {
    await telephone(o);
    await o.aller('aujourdhui');
    await o.action('commencer');
    await o.action('skiff');
    await o.visible('[data-action="skiff-ouvrir"]');
    const m = await recue(o), [s] = await ouvertes(o);
    id = m.id;
    assert.equal(s.id, id);
    assert.equal(s.en_cours.phase, 'skiff');
    assert.deepEqual([m.nom, m.d, m.p[0].r], ['Trouver son cran', 1440, 4]);
  });

  await t.test('un lien illisible ou un Skiff absent ne touche à rien', async () => {
    await o.aller('skiff/absent');
    await o.nav.attendre(() => /ne s’est pas ouverte/.test(document.querySelector('#ecran').innerText));
    await o.aller('skiff/nimporte');
    await o.nav.attendre(() => /illisible/.test(document.querySelector('#ecran').innerText));
    await o.action('suite');
    await o.visible('[data-action="skiff-ouvrir"]');
  });

  await t.test('le résultat remplit la fiche ; reçu deux fois, il n’efface pas la saisie', async () => {
    const code = await resultat(o, { id });
    await o.aller(`skiff/${code}`);
    await o.toucher('[aria-label="Cran retenu"] [data-valeur="6"]');
    await o.toucher('[aria-label="Gêne au dos"] [data-valeur="1"]');
    // la note s'écrit après l'appui : attendre qu'elle soit gardée avant de recevoir le résultat une seconde fois
    await o.nav.attendre(async () => (await (await import('/modules/base.js')).tout('seances')).some(x => x.en_cours?.saisie?.dos === 1));
    assert.equal(await o.nav.evaluer(() => document.querySelector('[name="distance_m"]').value), '5200');
    await o.aller(`skiff/${code}`);
    await o.nav.attendre(() => location.hash === '#/seance' && document.querySelector('[data-action="enregistrer"]'));
    await o.action('enregistrer');
    await o.nav.attendre(() => /Fait aujourd/.test(document.querySelector('#ecran').innerText));
    const [s] = await ouvertes(o);
    assert.deepEqual([s.modele, s.place, s.premiere, s.faite_s, s.cran_retenu, s.distance_m, s.watts, s.cadence, s.dos, s.skiff], ['cran', 'endurance', 0, 1440, 6, 5200, 90, 20, 1, 's1']);
    assert.ok(s.fin && !s.en_cours);
    await o.aller(`skiff/${code}`);
    await o.nav.attendre(() => /Déjà notée/.test(document.querySelector('#ecran').innerText));
  });

  await t.test('une seconde sortie le même jour se note en plus, une seule fois', async () => {
    const code = await resultat(o, { sid: 's2', nom: 'L’orage', s: 900 });
    await o.aller(`skiff/${code}`);
    await o.nav.attendre(() => /en plus/.test(document.querySelector('#ecran').innerText));
    await o.nav.evaluer(() => { const b = document.querySelector('[data-action="enregistrer"]'); b.click(); b.click(); });
    await o.nav.attendre(() => location.hash === '#/aujourdhui');
    const l = (await ouvertes(o)).filter(x => x.modele === 'skiff');
    assert.deepEqual(l.map(x => [x.nom, x.place, x.faite_s]), [['Skiff, L’orage', null, 900]]);
    await o.aller(`historique/${l[0].id}`);
    await o.nav.attendre(() => /Skiff, L’orage/.test(document.querySelector('#ecran').innerText));
    await o.aller('suivi/rameur');
    await o.visible('.ecran-suivi');
  });
  assert.deepEqual((await o.nav.evaluer(() => window.erreurs)), []);
});

test('rien ne revient : coller, noter à la main, ou continuer sans Skiff', options, async t => {
  const o = await ouvrirCarnet(paquet, passe(paquet, 1));
  t.after(() => o.nav.fermer());
  await telephone(o);
  const partir = async () => { await o.aller('aujourdhui'); await o.action('commencer'); await o.action('skiff'); await o.visible('[data-action="skiff-ouvrir"]'); };

  await t.test('abandonnée : aucune trace', async () => {
    await partir();
    await o.action('abandonner');
    await o.visible('[data-action="commencer"]');
    assert.deepEqual(await ouvertes(o), []);
  });

  await t.test('sans Skiff : la séance guidée de Carnet prend la suite', async () => {
    await partir();
    await o.action('sans-skiff');
    await o.visible('[data-action="relancer"]');
    await o.action('terminer');
    await o.toucher('[aria-label="Cran retenu"] [data-valeur="4"]');
    await o.action('enregistrer');
    await o.visible('[data-action="commencer"]');
  });

  await t.test('résultat arrivé dans un autre onglet : l’attente le voit', async () => {
    await partir();
    const { id } = await recue(o);
    await o.nav.evaluer(async i => {
      const base = await import('/modules/base.js'), { recevoir } = await import('/moteur/skiff.js');
      const s = await base.lire('seances', i);
      recevoir(s, { sid: 's9', s: 1200, distance_m: 3000 });
      await base.ecrire('seances', s);
      document.dispatchEvent(new Event('visibilitychange'));
    }, id);
    await o.nav.attendre(() => document.querySelector('[name="distance_m"]')?.value === '3000');
    await o.nav.evaluer(async i => { await (await import('/modules/base.js')).supprimer('seances', i); }, id);
  });

  await t.test('texte collé', async () => {
    await partir();
    const { id } = await recue(o);
    await o.nav.saisir('[name="resultat"]', `https://exemple.fr/#/skiff/${await resultat(o, { id, m: 4100 })}`);
    await o.nav.attendre(() => document.querySelector('[name="distance_m"]')?.value === '4100');
    await o.nav.evaluer(async i => { await (await import('/modules/base.js')).supprimer('seances', i); }, id);
  });

  await t.test('à la main', async () => {
    await partir();
    await o.action('skiff-manuel');
    await o.toucher('[aria-label="Cran retenu"] [data-valeur="6"]');
    await o.action('enregistrer');
    await o.nav.attendre(() => /Fait aujourd/.test(document.querySelector('#ecran').innerText));
    const [s] = await ouvertes(o);
    assert.deepEqual([s.faite_s, s.skiff], [1440, undefined]);
  });
  assert.deepEqual((await o.nav.evaluer(() => window.erreurs)), []);
});
