import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerCopie } from '../modules/copie.js';
import { ADRESSE, fauxGitHub, fausseBase } from './exemples/github.js';

const CHEMIN = 'sauvegardes/carnet.json';
const ACCENTS = 'cérémonie — œuf, 3 × 8 « gênant » 💪';

function monter({ fichiers, base = fausseBase({ tables: { reglages: [{ id: 'note', valeur: ACCENTS }] } }), adresse = ADRESSE } = {}) {
  const github = fauxGitHub(fichiers);
  const reseau = new EventTarget();
  const copie = creerCopie({ fetch: github.fetch, base, adresse, reseau });
  return { github, base, reseau, copie };
}
const puts = g => g.requetes.filter(r => r.method === 'PUT');
const autreCopie = () => ({ [CHEMIN]: JSON.stringify({ format: 1, date: '2027-01-01T10:00:00.000Z', tables: { reglages: [{ id: 'ancien', valeur: ACCENTS }] } }) });

test('au départ : jamais copiée', async () => {
  const { copie } = monter();
  assert.deepEqual(await copie.etat(), { etat: 'jamais', date: null, en_attente: false });
});

test('première copie puis mise à jour, accents intacts', async () => {
  const { github, base, copie } = monter();
  const premier = await copie.envoyer();
  assert.equal(premier.etat, 'ok');
  assert.equal(premier.en_attente, false);
  assert.equal(premier.date, JSON.parse(github.fichiers[CHEMIN]).date);
  assert.equal(JSON.parse(github.fichiers[CHEMIN]).tables.reglages[0].valeur, ACCENTS);
  assert.equal(puts(github)[0].corps.sha, undefined);
  const sha = github.sha(CHEMIN);
  base.tables.reglages.push({ id: 'autre' });
  assert.equal((await copie.envoyer()).etat, 'ok');
  assert.equal(puts(github)[1].corps.sha, sha);
  assert.equal(JSON.parse(github.fichiers[CHEMIN]).tables.reglages.length, 2);
});

test('requêtes : jeton, version de l’interface, pas de cache, aucune signature', async () => {
  const { github, copie } = monter();
  await copie.envoyer();
  for (const r of github.requetes) {
    assert.equal(r.headers.Authorization, 'Bearer J');
    assert.equal(r.headers['X-GitHub-Api-Version'], '2026-03-10');
    assert.equal(r.cache, 'no-store');
  }
  assert.equal(github.requetes[0].headers.Accept, 'application/vnd.github.object+json');
  assert.deepEqual(Object.keys(puts(github)[0].corps).sort(), ['content', 'message']);
  assert.match(puts(github)[0].corps.message, /^copie du \d{4}-\d\d-\d\d/);
  assert.doesNotMatch(github.fichiers[CHEMIN], /"J"/);
});

test('gros fichier : envoyé et relu sans erreur', async () => {
  const series = Array.from({ length: 30000 }, (_, i) => ({ id: `n${i}`, valeur: ACCENTS }));
  const { github, copie, base } = monter({ base: fausseBase({ tables: { reglages: series } }) });
  assert.equal((await copie.envoyer()).etat, 'ok');
  assert.ok(github.fichiers[CHEMIN].length > 1_000_000);
  assert.equal((await copie.restaurer()).etat, 'ok');
  assert.deepEqual(base.tables.reglages, series);
});

test('hors ligne : la copie attend le réseau puis part', async () => {
  const { github, reseau, copie } = monter();
  github.horsLigne = true;
  const r = await copie.envoyer();
  assert.deepEqual([r.etat, r.date, r.en_attente], ['hors_ligne', null, true]);
  await copie.envoyer();
  github.horsLigne = false;
  reseau.dispatchEvent(new Event('online'));
  await copie.termine();
  assert.equal((await copie.etat()).etat, 'ok');
  assert.equal(puts(github).length, 1);
});

for (const statut of [401, 403]) {
  test(`${statut} : jeton refusé, rien d’écrit`, async () => {
    const { github, copie } = monter();
    github.forcer = [statut];
    const r = await copie.envoyer();
    assert.deepEqual([r.etat, r.en_attente], ['jeton_refuse', true]);
    assert.equal(puts(github).length, 0);
  });
}

test('409 : relire et recommencer une fois', async () => {
  const { github, copie } = monter();
  await copie.envoyer();
  github.forcer = [null, 409];
  github.requetes.length = 0;
  assert.equal((await copie.envoyer()).etat, 'ok');
  assert.deepEqual(github.requetes.map(r => r.method), ['GET', 'PUT', 'GET', 'PUT']);
});

test('409 deux fois : on s’arrête, la copie reste en attente', async () => {
  const { github, copie } = monter();
  await copie.envoyer();
  github.forcer = [null, 409, null, 409];
  github.requetes.length = 0;
  const r = await copie.envoyer();
  assert.deepEqual([r.etat, r.en_attente], ['erreur', true]);
  assert.match(r.message, /409/);
  assert.equal(github.requetes.length, 4);
});

test('autre refus du serveur : la date de la dernière copie reste', async () => {
  const { github, copie } = monter();
  const { date } = await copie.envoyer();
  github.forcer = [500];
  const r = await copie.envoyer();
  assert.deepEqual([r.etat, r.date, r.en_attente], ['erreur', date, true]);
  assert.match(r.message, /500/);
  assert.equal((await copie.envoyer()).message, undefined);
});

test('dépôt introuvable à l’écriture', async () => {
  const { github, copie } = monter();
  github.forcer = [404, 404];
  const r = await copie.envoyer();
  assert.equal(r.etat, 'erreur');
  assert.match(r.message, /introuvable/);
});

test('téléphone neuf : une copie existante n’est pas écrasée', async () => {
  const { github, copie } = monter({ fichiers: autreCopie() });
  const avant = github.fichiers[CHEMIN];
  assert.equal((await copie.envoyer()).etat, 'copie_existante');
  assert.equal((await copie.envoyer()).etat, 'copie_existante');
  assert.equal(github.fichiers[CHEMIN], avant);
  assert.equal(puts(github).length, 0);
});

test('copie existante : remplacer', async () => {
  const { github, copie } = monter({ fichiers: autreCopie() });
  assert.equal((await copie.envoyer({ remplacer: true })).etat, 'ok');
  assert.match(github.fichiers[CHEMIN], /"note"/);
});

test('copie existante : remplacer survit à une coupure du réseau', async () => {
  const { github, reseau, copie } = monter({ fichiers: autreCopie() });
  github.horsLigne = true;
  await copie.envoyer({ remplacer: true });
  github.horsLigne = false;
  reseau.dispatchEvent(new Event('online'));
  await copie.termine();
  assert.equal((await copie.etat()).etat, 'ok');
});

test('copie existante : restaurer, puis les copies reprennent', async () => {
  const { base, copie } = monter({ fichiers: autreCopie() });
  const r = await copie.restaurer();
  assert.deepEqual([r.etat, r.date], ['ok', '2027-01-01T10:00:00.000Z']);
  assert.equal(base.tables.reglages[0].valeur, ACCENTS);
  assert.equal((await copie.envoyer()).etat, 'ok');
});

test('restaurer : rien à restaurer, fichier abîmé, hors ligne, jeton refusé', async () => {
  const vide = monter();
  assert.equal((await vide.copie.restaurer()).etat, 'aucune_copie');
  const abime = monter({ fichiers: { [CHEMIN]: '{"format":9}' } });
  const r = await abime.copie.restaurer();
  assert.equal(r.etat, 'erreur');
  assert.match(r.message, /Fichier refusé/);
  assert.equal(abime.base.importes.length, 0);
  abime.github.horsLigne = true;
  assert.equal((await abime.copie.restaurer()).etat, 'hors_ligne');
  abime.github.horsLigne = false;
  abime.github.forcer = [401];
  assert.equal((await abime.copie.restaurer()).etat, 'jeton_refuse');
});

test('sans jeton ou hors de GitHub Pages : aucune requête', async () => {
  const sansJeton = monter({ base: fausseBase({ jeton: null }) });
  assert.equal((await sansJeton.copie.envoyer()).etat, 'sans_jeton');
  assert.equal((await sansJeton.copie.restaurer()).etat, 'sans_jeton');
  const ailleurs = monter({ adresse: 'http://127.0.0.1:8000/' });
  assert.equal((await ailleurs.copie.envoyer()).etat, 'sans_depot');
  assert.equal(sansJeton.github.requetes.length + ailleurs.github.requetes.length, 0);
});

test('deux envois demandés ensemble partent l’un après l’autre', async () => {
  const { github, copie } = monter();
  const r = await Promise.all([copie.envoyer(), copie.envoyer()]);
  assert.deepEqual(r.map(e => e.etat), ['ok', 'ok']);
  assert.deepEqual(github.requetes.map(q => q.method), ['GET', 'PUT', 'GET', 'PUT']);
});

test('un envoi coupé net reste à faire', async () => {
  const { github, base, copie } = monter();
  await copie.envoyer();
  let vu;
  const lent = creerCopie({ base, adresse: ADRESSE, fetch: async (...a) => { vu ??= await base.secret('copie'); return github.fetch(...a); } });
  await lent.envoyer();
  assert.equal(vu.en_attente, true);
});

test('y a-t-il déjà une copie dans le dépôt ?', async () => {
  assert.equal(await monter({ fichiers: autreCopie() }).copie.existe(), true);
  assert.equal(await monter().copie.existe(), false);
  assert.equal(await monter({ base: fausseBase({ jeton: null }) }).copie.existe(), false);
});
