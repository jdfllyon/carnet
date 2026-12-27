// Les appels au dépôt privé de l'utilisateur, par l'interface « contents » de GitHub.
// Le propriétaire se lit dans l'adresse de la page ; le jeton reste dans la table des secrets.

export const DEPOT = 'carnet-donnees';

export class HorsLigne extends Error {}

/** De quoi appeler le dépôt pour un fichier : {url, jeton}, ou {etat} s'il manque quelque chose. */
export async function acces(base, adresse, chemin) {
  let hote = '';
  try { hote = new URL(adresse).hostname; } catch { /* pas d'adresse */ }
  const proprietaire = hote.endsWith('.github.io') ? hote.slice(0, -'.github.io'.length) : '';
  if (!proprietaire) return { etat: 'sans_depot' };
  const jeton = await base.secret('jeton');
  if (!jeton) return { etat: 'sans_jeton' };
  return { url: `https://api.github.com/repos/${proprietaire}/${DEPOT}/contents/${chemin}`, jeton };
}

/** Rend {statut, texte} ; lève HorsLigne si le réseau manque. `brut` : le fichier lui-même, jusqu'à 100 Mo. */
export async function appeler(fetch, { url, jeton }, { brut = false, methode = 'GET', corps } = {}) {
  try {
    const r = await fetch(url, {
      method: methode,
      cache: 'no-store',   // sinon le navigateur rend un « sha » périmé pendant une minute
      headers: {
        Authorization: `Bearer ${jeton}`,
        Accept: `application/vnd.github.${brut ? 'raw' : 'object'}+json`,
        'X-GitHub-Api-Version': '2026-03-10',
      },
      body: corps && JSON.stringify(corps),
    });
    return { statut: r.status, texte: await r.text() };
  } catch (e) {
    throw new HorsLigne(e.message);
  }
}

export function echec(statut) {
  if (statut === 401 || statut === 403) return { etat: 'jeton_refuse' };
  return { etat: 'erreur', message: statut === 404 ? `Dépôt introuvable (${statut}).` : `GitHub a répondu ${statut}.` };
}
