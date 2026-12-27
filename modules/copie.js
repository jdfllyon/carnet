// La copie dans le dépôt privé. L'état de la dernière copie est propre au téléphone :
// il vit avec les secrets, pour ne pas voyager dans les sauvegardes.

import { HorsLigne, acces, appeler, echec } from './github.js';

const CHEMIN = 'sauvegardes/carnet.json';

function base64(texte) {
  const octets = new TextEncoder().encode(texte);
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

/**
 * États : jamais, ok, hors_ligne, jeton_refuse, copie_existante, sans_jeton, sans_depot, aucune_copie, erreur.
 * `date` : celle de la dernière copie faite ou restaurée. `en_attente` : un envoi reste à faire.
 */
export function creerCopie({ fetch, base, adresse, reseau = globalThis }) {
  let file = Promise.resolve();
  let attendLeReseau = false;
  let remplacerDemande = false;

  // Les écritures dans le dépôt se font l'une après l'autre.
  const aLaSuite = tache => {
    const resultat = file.then(tache);
    file = resultat.catch(() => {});
    return resultat;
  };

  const etat = async () => ({ etat: 'jamais', date: null, en_attente: false, ...await base.secret('copie') });

  async function noter(changements) {
    const nouveau = { ...await etat(), message: undefined, ...changements };
    if (nouveau.message === undefined) delete nouveau.message;
    await base.garderSecret('copie', nouveau);
    return nouveau;
  }

  function attendre() {
    if (attendLeReseau) return;
    attendLeReseau = true;
    reseau.addEventListener?.('online', () => {
      attendLeReseau = false;
      envoyer().catch(() => {});
    }, { once: true });
  }

  async function essayer() {
    await noter({ en_attente: true });   // app fermée en plein envoi : il repartira au prochain lancement
    const cible = await acces(base, adresse, CHEMIN);
    if (cible.etat) return noter({ etat: cible.etat, en_attente: true });
    for (let essai = 1; ; essai++) {
      const lu = await appeler(fetch, cible);
      if (lu.statut !== 200 && lu.statut !== 404) return noter({ ...echec(lu.statut), en_attente: true });
      const sha = lu.statut === 200 ? JSON.parse(lu.texte).sha : undefined;
      // Téléphone neuf : ne jamais écraser une copie sans que l'utilisateur l'ait choisi.
      if (sha && !(await etat()).date && !remplacerDemande) return noter({ etat: 'copie_existante', en_attente: true });
      const sauvegarde = await base.exporter();
      const ecrit = await appeler(fetch, cible, {
        methode: 'PUT',
        corps: { message: `copie du ${sauvegarde.date}`, content: base64(JSON.stringify(sauvegarde, null, 1)), sha },
      });
      if (ecrit.statut === 200 || ecrit.statut === 201) {
        remplacerDemande = false;
        return noter({ etat: 'ok', date: sauvegarde.date, en_attente: false });
      }
      if (ecrit.statut !== 409 || essai === 2) return noter({ ...echec(ecrit.statut), en_attente: true });
    }
  }

  function envoyer({ remplacer = false } = {}) {
    if (remplacer) remplacerDemande = true;
    return aLaSuite(async () => {
      try {
        return await essayer();
      } catch (e) {
        if (!(e instanceof HorsLigne)) throw e;
        attendre();
        return noter({ etat: 'hors_ligne', en_attente: true });
      }
    });
  }

  /** Remplace les données du téléphone par la copie. Un échec ne change rien. */
  function restaurer() {
    return aLaSuite(async () => {
      const cible = await acces(base, adresse, CHEMIN);
      if (cible.etat) return { ...await etat(), etat: cible.etat };
      try {
        const lu = await appeler(fetch, cible, { brut: true });
        if (lu.statut === 404) return { ...await etat(), etat: 'aucune_copie' };
        if (lu.statut !== 200) return { ...await etat(), ...echec(lu.statut) };
        await base.importer(lu.texte);
        remplacerDemande = false;
        return noter({ etat: 'ok', date: JSON.parse(lu.texte).date, en_attente: false });
      } catch (e) {
        if (e instanceof HorsLigne) return { ...await etat(), etat: 'hors_ligne' };
        return { ...await etat(), etat: 'erreur', message: e.message };
      }
    });
  }

  /** Une copie attend-elle dans le dépôt ? Faux aussi quand on ne peut pas le savoir. */
  async function existe() {
    const cible = await acces(base, adresse, CHEMIN);
    if (cible.etat) return false;
    try { return (await appeler(fetch, cible)).statut === 200; } catch { return false; }
  }

  return { envoyer, restaurer, existe, etat, termine: () => file };
}
