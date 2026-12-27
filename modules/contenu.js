// Le paquet de contenu (programme, séances, plus tard recettes). La version précédente est gardée.

import * as baseLocale from './base.js';
import { HorsLigne, acces, appeler, echec } from './github.js';

const CHEMIN = 'contenu/contenu.json';
const PARTIES = ['profil', 'programme', 'rameur', 'cindy', 'securite', 'dessins'];
const estObjet = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const refuser = raison => { throw new Error(`Contenu refusé : ${raison}.`); };

function verifier(json) {
  let paquet = json;
  if (typeof json === 'string') {
    try { paquet = JSON.parse(json); } catch { refuser('ce n’est pas du JSON'); }
  }
  if (!estObjet(paquet)) refuser('ce n’est pas un paquet');
  if (paquet.format !== 1) refuser(`format ${paquet.format} inconnu`);
  if (typeof paquet.version !== 'string' || !paquet.version) refuser('pas de version');
  const manque = PARTIES.find(p => !estObjet(paquet[p]));
  if (manque) refuser(`la partie « ${manque} » manque`);
  return paquet;
}

export async function contenuActuel(base = baseLocale) {
  return (await base.lire('contenu', 'actuel'))?.paquet ?? null;
}

export async function importerContenu(json, base = baseLocale) {
  const paquet = verifier(json);
  const actuel = await contenuActuel(base);
  if (actuel && actuel.version !== paquet.version) await base.ecrire('contenu', { id: 'precedent', paquet: actuel });
  await base.ecrire('contenu', { id: 'actuel', paquet });
  return paquet;
}

/** Lit le paquet dans le dépôt privé. Rend {etat: 'ok', contenu} ou {etat, message?}. */
export async function recupererContenu({ fetch = globalThis.fetch, base = baseLocale, adresse = globalThis.location?.href } = {}) {
  const cible = await acces(base, adresse, CHEMIN);
  if (cible.etat) return { etat: cible.etat };
  try {
    const lu = await appeler(fetch, cible, { brut: true });
    if (lu.statut === 404) return { etat: 'aucun_contenu' };
    if (lu.statut !== 200) return echec(lu.statut);
    return { etat: 'ok', contenu: await importerContenu(lu.texte, base) };
  } catch (e) {
    if (e instanceof HorsLigne) return { etat: 'hors_ligne' };
    return { etat: 'erreur', message: e.message };
  }
}
