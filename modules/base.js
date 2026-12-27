// La base locale : le téléphone fait foi. Toute erreur d'écriture remonte à l'appelant, qui l'affiche.

import Dexie from '../biblio/dexie.min.mjs';

export const FORMAT = 1;
/** Les tables copiées et exportées. `contenu` et `secrets` restent sur le téléphone. */
export const TABLES_EXPORTEES = ['seances', 'evenements', 'journees', 'mesures', 'stock', 'courses', 'placard', 'reglages'];

let base = null;
let protectionDemandee = false;

export async function ouvrir() {
  if (!base) {
    // « strict » : une écriture n'est confirmée qu'une fois posée sur le disque.
    const db = new Dexie('carnet', { chromeTransactionDurability: 'strict' });
    db.version(1).stores({
      seances: 'id, jour', evenements: 'id, jour', journees: 'id', mesures: 'id, jour',
      stock: 'id', courses: 'id', placard: 'id', reglages: 'id', contenu: 'id', secrets: 'id',
    });
    base = db;
  }
  if (!base.isOpen()) await base.open();
  return base;
}

function proteger() {
  if (protectionDemandee) return;
  protectionDemandee = true;
  globalThis.navigator?.storage?.persist?.()?.catch(() => {});
}

export async function ecrire(table, objet) {
  const db = await ouvrir();
  proteger();
  const enregistrement = { ...objet, id: objet.id ?? crypto.randomUUID(), modifie: new Date().toISOString() };
  await db.table(table).put(enregistrement);
  return enregistrement;
}

/** Plusieurs écritures d'un bloc, toutes ou aucune : [[table, objet]], ou [table, null, id] pour supprimer. */
export async function ecrireEnsemble(gestes) {
  if (!gestes.length) return;
  const db = await ouvrir(), modifie = new Date().toISOString();
  proteger();
  await db.transaction('rw', [...new Set(gestes.map(([t]) => t))].map(t => db.table(t)), async () => {
    for (const [table, objet, id] of gestes) await (objet ? db.table(table).put({ ...objet, id: objet.id ?? crypto.randomUUID(), modifie }) : db.table(table).delete(id));
  });
}

export const lire = async (table, id) => (await ouvrir()).table(table).get(id);
export const tout = async table => (await ouvrir()).table(table).toArray();
export const supprimer = async (table, id) => (await ouvrir()).table(table).delete(id);

export async function lireJournal() {
  return { seances: await tout('seances'), evenements: await tout('evenements') };
}

export const reglage = async cle => (await lire('reglages', cle))?.valeur;
export const regler = async (cle, valeur) => { await ecrire('reglages', { id: cle, valeur }); };
export const secret = async cle => (await lire('secrets', cle))?.valeur;
export const garderSecret = async (cle, valeur) => { await ecrire('secrets', { id: cle, valeur }); };

export async function exporter() {
  const db = await ouvrir();
  const tables = {};
  // Une seule transaction : la photo est cohérente même si une série s'écrit pendant ce temps.
  await db.transaction('r', TABLES_EXPORTEES.map(t => db.table(t)), async () => {
    for (const t of TABLES_EXPORTEES) tables[t] = await db.table(t).toArray();
  });
  return { format: FORMAT, date: new Date().toISOString(), tables };
}

const estObjet = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const estTexte = v => typeof v === 'string' && v !== '';
const estJour = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const refuser = raison => { throw new Error(`Fichier refusé : ${raison}.`); };

/** Vérifie tout le fichier avant de toucher à la base. */
function verifier(json) {
  let fichier = json;
  if (typeof json === 'string') {
    try { fichier = JSON.parse(json); } catch { refuser('ce n’est pas du JSON'); }
  }
  if (!estObjet(fichier)) refuser('ce n’est pas une sauvegarde');
  if (fichier.format !== FORMAT) refuser(`format ${fichier.format} inconnu`);
  if (!estObjet(fichier.tables)) refuser('il n’y a pas de tables');
  const inconnue = Object.keys(fichier.tables).find(t => !TABLES_EXPORTEES.includes(t));
  if (inconnue) refuser(`table « ${inconnue} » inconnue`);
  for (const table of TABLES_EXPORTEES) {
    const lignes = fichier.tables[table];
    if (!Array.isArray(lignes)) refuser(`table « ${table} » absente ou abîmée`);
    const vus = new Set();
    for (const l of lignes) {
      if (!estObjet(l) || !estTexte(l.id) || !estTexte(l.modifie) || vus.has(l.id)) refuser(`enregistrement abîmé dans « ${table} »`);
      vus.add(l.id);
      if (table === 'seances' && !(estJour(l.jour) && estTexte(l.genre) && (l.series === undefined || Array.isArray(l.series)))) refuser('séance abîmée');
      if (table === 'evenements' && !(estJour(l.jour) && estTexte(l.type))) refuser('événement abîmé');
    }
  }
  return fichier;
}

/** Remplace les tables exportées par celles du fichier (objet ou texte). Tout ou rien. */
export async function importer(json) {
  const fichier = verifier(json);
  const db = await ouvrir();
  proteger();
  await db.transaction('rw', TABLES_EXPORTEES.map(t => db.table(t)), async () => {
    for (const t of TABLES_EXPORTEES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(fichier.tables[t]);
    }
  });
}

const COLONNES = ['jour', 'heure', 'genre', 'seance', 'version', 'exercice', 'serie', 'sur', 'cible', 'fait', 'unite', 'charge', 'duree_s', 'distance_m', 'tours'];

function cellule(valeur) {
  if (valeur === undefined || valeur === null) return '';
  const texte = typeof valeur === 'object' ? JSON.stringify(valeur) : String(valeur);
  return /[;"\r\n]/.test(texte) ? `"${texte.replaceAll('"', '""')}"` : texte;
}

/** Pour un tableur : une ligne par série, une ligne par séance sans série. Point-virgule et marque UTF-8. */
export async function exporterTableau() {
  const seances = (await tout('seances')).sort((a, b) => `${a.jour} ${a.heure}`.localeCompare(`${b.jour} ${b.heure}`));
  const lignes = seances.flatMap(s => {
    const commun = { jour: s.jour, heure: s.heure, genre: s.genre, seance: s.modele ?? s.activite, version: s.version };
    if (!s.series?.length) return [{ ...commun, duree_s: s.faite_s ?? s.duree_s, distance_m: s.distance_m, tours: s.tours }];
    return s.series.map(e => ({
      ...commun, exercice: e.ex, serie: e.serie, sur: e.sur, cible: e.cible, fait: e.fait,
      unite: e.tenue ? 's' : 'reps', charge: e.charge,
    }));
  });
  return '\uFEFF' + [COLONNES, ...lignes.map(l => COLONNES.map(c => cellule(l[c])))].map(l => l.join(';')).join('\r\n') + '\r\n';
}
