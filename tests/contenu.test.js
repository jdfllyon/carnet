import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contenuActuel, importerContenu, recupererContenu } from '../modules/contenu.js';
import { ADRESSE, fauxGitHub, fausseBase } from './exemples/github.js';

const paquet = (version, plus = {}) => ({ format: 1, version, profil: {}, programme: { nom: 'séances' }, rameur: {}, cindy: {}, securite: {}, dessins: {}, ...plus });

test('pas de contenu au départ', async () => {
  assert.equal(await contenuActuel(fausseBase()), null);
});

test('importer un fichier, en gardant la version précédente', async () => {
  const base = fausseBase();
  await importerContenu(JSON.stringify(paquet('v1')), base);
  assert.deepEqual(await contenuActuel(base), paquet('v1'));
  await importerContenu(paquet('v2'), base);
  await importerContenu(paquet('v2'), base);
  assert.equal((await contenuActuel(base)).version, 'v2');
  assert.equal((await base.lire('contenu', 'precedent')).paquet.version, 'v1');
});

test('un contenu faux est refusé et l’actuel reste', async () => {
  const base = fausseBase();
  await importerContenu(paquet('v1'), base);
  const faux = ['{', '[]', paquet('v2', { format: 2 }), paquet(''), paquet('v2', { programme: undefined }), paquet('v2', { rameur: 3 })];
  for (const f of faux) await assert.rejects(importerContenu(f, base), /Contenu refusé/);
  assert.equal((await contenuActuel(base)).version, 'v1');
});

test('récupérer depuis le dépôt', async () => {
  const github = fauxGitHub({ 'contenu/contenu.json': JSON.stringify(paquet('v3')) });
  const base = fausseBase();
  const acces = { fetch: github.fetch, base, adresse: ADRESSE };
  const r = await recupererContenu(acces);
  assert.deepEqual([r.etat, r.contenu.version], ['ok', 'v3']);
  assert.equal((await contenuActuel(base)).programme.nom, 'séances');
  assert.equal(github.requetes[0].headers.Accept, 'application/vnd.github.raw+json');
});

test('récupérer : les échecs ne changent rien', async () => {
  const base = fausseBase();
  await importerContenu(paquet('v1'), base);
  const github = fauxGitHub();
  const acces = { fetch: github.fetch, base, adresse: ADRESSE };
  assert.equal((await recupererContenu(acces)).etat, 'aucun_contenu');
  github.forcer = [401];
  assert.equal((await recupererContenu(acces)).etat, 'jeton_refuse');
  github.horsLigne = true;
  assert.equal((await recupererContenu(acces)).etat, 'hors_ligne');
  github.horsLigne = false;
  github.fichiers['contenu/contenu.json'] = '{"format":1}';
  const r = await recupererContenu(acces);
  assert.equal(r.etat, 'erreur');
  assert.match(r.message, /Contenu refusé/);
  assert.equal((await recupererContenu({ ...acces, base: fausseBase({ jeton: null }) })).etat, 'sans_jeton');
  assert.equal((await contenuActuel(base)).version, 'v1');
});
