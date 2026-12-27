// Faux dépôt GitHub et fausse base, pour les essais de la copie et du contenu.

export const ADRESSE = 'https://quelquun.github.io/carnet/';
export const DEPOT = 'https://api.github.com/repos/quelquun/carnet-donnees/contents/';

const reponse = (status, texte = '') => new Response(texte, { status });
const depuisBase64 = b => new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0)));

/** fichiers : {chemin: texte}. `forcer` impose les statuts des prochaines requêtes (null : réponse normale). */
export function fauxGitHub(fichiers = {}) {
  const g = { fichiers: { ...fichiers }, requetes: [], forcer: [], horsLigne: false };
  const sha = texte => `sha-${texte.length}-${[...texte].reduce((t, c) => (t * 31 + c.codePointAt(0)) % 1000003, 7)}`;
  g.sha = chemin => sha(g.fichiers[chemin]);
  g.fetch = async (url, { method = 'GET', headers, body, cache } = {}) => {
    const chemin = url.slice(DEPOT.length);
    g.requetes.push({ method, url, chemin, headers, cache, corps: body && JSON.parse(body) });
    if (g.horsLigne) throw new TypeError('Failed to fetch');
    const impose = g.forcer.shift();
    if (impose) return reponse(impose, '{"message":"refus"}');
    if (!url.startsWith(DEPOT)) return reponse(404);
    const present = chemin in g.fichiers;
    if (method === 'GET') {
      if (!present) return reponse(404);
      if (headers.Accept === 'application/vnd.github.raw+json') return reponse(200, g.fichiers[chemin]);
      return reponse(200, JSON.stringify({ sha: g.sha(chemin), content: '', encoding: 'none' }));
    }
    const { content, sha: annonce } = JSON.parse(body);
    if (present && annonce !== g.sha(chemin)) return reponse(annonce ? 409 : 422);
    g.fichiers[chemin] = depuisBase64(content);
    return reponse(present ? 200 : 201, '{}');
  };
  return g;
}

/** La part de modules/base.js dont la copie et le contenu ont besoin. */
export function fausseBase({ jeton = 'J', tables = { reglages: [] } } = {}) {
  const secrets = new Map(jeton ? [['jeton', jeton]] : []);
  const enregistrements = new Map();
  const b = {
    tables,
    importes: [],
    secret: async c => structuredClone(secrets.get(c)),
    garderSecret: async (c, v) => { secrets.set(c, structuredClone(v)); },
    exporter: async () => ({ format: 1, date: new Date().toISOString(), tables: structuredClone(b.tables) }),
    importer: async texte => {
      const f = JSON.parse(texte);
      if (f.format !== 1) throw new Error('Fichier refusé : format inconnu.');
      b.importes.push(f);
      b.tables = f.tables;
    },
    lire: async (table, id) => structuredClone(enregistrements.get(`${table}/${id}`)),
    ecrire: async (table, o) => { enregistrements.set(`${table}/${o.id}`, structuredClone(o)); return o; },
  };
  return b;
}
