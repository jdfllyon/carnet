import { bouton, carte, choix, el, presents } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { copie, evenement, situation } from '../modules/carnet.js';
import { importerContenu, recupererContenu } from '../modules/contenu.js';
import { choisirFichier, enregistrerFichier } from '../modules/fichiers.js';
import { versionServie } from '../modules/maj.js';
import { ecrireJour, jourLocal } from '../moteur/dates.js';
import { cindyPossible } from '../moteur/etat.js';
import { testRecent } from '../moteur/progression.js';
import { formulaireMateriel } from './materiel.js';
import { formulaireRepas } from './reglages-repas.js';

const ETATS = {
  jamais: 'Jamais copiée.', ok: 'À jour.', hors_ligne: 'Elle attend le réseau.', jeton_refuse: 'Jeton refusé : à renouveler.',
  copie_existante: 'Une autre copie est déjà dans le dépôt : restaure-la, ou remplace-la.', sans_jeton: 'Il manque le jeton.',
  sans_depot: 'Pas de dépôt à cette adresse.', aucune_copie: 'Aucune copie dans le dépôt.', aucun_contenu: 'Contenu introuvable : vérifie que le jeton donne accès au dépôt carnet-donnees.', erreur: 'La dernière copie a échoué.',
};
const mo = o => `${(o / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;

export default async function reglages({ racine, aller, signaler, rafraichir }) {
  const s = await situation();
  const { contenu, etat } = s, profil = contenu.profil;
  const dite = await copie.etat();
  const protege = await navigator.storage?.persisted?.() ?? false;
  const place = await navigator.storage?.estimate?.() ?? {};
  const version = await versionServie();
  const aujourdhui = jourLocal(new Date(Date.now()));

  /** Un geste qui remplace les données demande une seconde confirmation, sur place. */
  const TELEPHONE = 'Les données de ce téléphone seront remplacées.';
  const confirmer = (texte, consequence, action, attributs) => {
    const zone = el('div', { class: 'pile' });
    const depart = () => zone.replaceChildren(bouton(texte, () => zone.replaceChildren(
      el('p', {}, consequence),
      bouton('Oui, remplacer', async () => { depart(); await action(); }, { classe: 'principal', 'data-action': 'confirmer' }),
      bouton('Annuler', depart)), attributs));
    depart();
    return zone;
  };

  async function direCopie(r) {
    if (r.etat !== 'ok') signaler(r.message ?? ETATS[r.etat] ?? r.etat);
    await rafraichir();
  }

  const fichierRestaure = el('div', { class: 'pile' });
  const attendreFichier = () => fichierRestaure.replaceChildren(choisirFichier('Restaurer depuis un fichier', async texte => {
    fichierRestaure.replaceChildren(el('p', {}, TELEPHONE),
      bouton('Oui, remplacer', async () => {
        try { await base.importer(texte); await rafraichir(); signaler('Données restaurées.'); } catch (e) { signaler(e.message); attendreFichier(); }
      }, { classe: 'principal', 'data-action': 'confirmer' }),
      bouton('Annuler', attendreFichier));
  }, { nom: 'sauvegarde' }));
  attendreFichier();

  const jeton = el('input', { type: 'password', autocomplete: 'off', name: 'jeton', 'aria-label': 'Jeton GitHub', placeholder: await base.secret('jeton') ? 'Jeton enregistré' : 'Jeton GitHub' });
  const suite = etat.mode === 'programme' ? (etat.cindyChoisie ? 'cindy' : 'entretien') : etat.mode;
  const cindyOk = etat.mode === 'programme' || cindyPossible(contenu, etat);

  const testAttendu = ['pompes', 'complet'].includes(etat.testMuscuDu);
  const testPossible = !testRecent(etat, 'pompes_sol', s.jour, contenu.programme.tests.delai_min_jours);

  racine.append(...presents(
    el('header', { class: 'entete' }, bouton('Retour', () => aller('aujourdhui'), { classe: 'lien' }), el('h1', {}, 'Réglages')),
    carte('Comment ça marche', el('p', { class: 'doux' }, 'Le tour de l’app en images, une minute.'), bouton('Revoir le guide', () => aller('guide'), { 'data-action': 'guide' })),
    carte('Profil', el('p', {}, [profil.sexe, profil.age && `${profil.age} ans`, profil.taille_cm && `${profil.taille_cm} cm`, profil.poids_kg && `${profil.poids_kg} kg`].filter(Boolean).join(', ') || 'Non renseigné.'),
      el('p', { class: 'doux' }, 'Vient du fichier de contenu.')),
    carte('Explications des gestes', el('p', { class: 'doux' }, 'La vidéo et le pas à pas, juste avant chaque exercice.'),
      choix('Explications', [['auto', 'Les deux premières fois'], ['toujours', 'Toujours'], ['jamais', 'Jamais']], s.explications, async v => { await base.regler('explications', v); await rafraichir(); }, 'liste')),
    await formulaireMateriel(contenu),
    await formulaireRepas(contenu, rafraichir),
    carte('Après la semaine 13', choix('Suite', [['entretien', 'Entretien'], ...(cindyOk ? [['cindy', 'Cindy']] : [])], suite, async v => { if (v === suite) return; await evenement('suite', { mode: v }); await rafraichir(); }),
      !cindyOk && el('p', { class: 'doux' }, `Cindy s’ouvre à partir de ${contenu.cindy.condition.pompes_sol} pompes au sol au test.`),
      !cindyOk && etat.mode === 'entretien' && (testAttendu ? el('p', { class: 'doux' }, 'Le test viendra à la prochaine muscu complète.')
        : testPossible && bouton('Refaire le test de pompes', async () => { await evenement('test_pompes'); await rafraichir(); }, { 'data-action': 'test-pompes' })),
      etat.mode === 'programme' && el('p', { class: 'doux' }, 'Ce choix s’appliquera à la fin du programme.')),
    carte('Copie', el('p', {}, ETATS[dite.etat] ?? dite.etat, dite.date && ` Dernière copie : ${ecrireJour(jourLocal(new Date(dite.date)))}.`),
      dite.message && el('p', { class: 'doux' }, dite.message),
      bouton('Copier maintenant', async () => direCopie(await copie.envoyer()), { 'data-action': 'copier' }),
      dite.etat === 'copie_existante' && confirmer('Remplacer la copie du dépôt', 'La copie du dépôt sera remplacée par les données de ce téléphone.', async () => direCopie(await copie.envoyer({ remplacer: true })), { 'data-action': 'remplacer-copie' }),
      confirmer('Restaurer la copie du dépôt', TELEPHONE, async () => direCopie(await copie.restaurer())),
      jeton, bouton('Garder ce jeton', async () => {
        if (!jeton.value.trim()) return;
        await base.garderSecret('jeton', jeton.value.trim());
        await rafraichir();
      }),
      bouton('Enregistrer dans un fichier', async () => enregistrerFichier(`carnet-${aujourdhui}.json`, JSON.stringify(await base.exporter(), null, 1), 'application/json'), { 'data-action': 'sauvegarder' }),
      fichierRestaure,
      bouton('Exporter en tableau', async () => enregistrerFichier(`carnet-${aujourdhui}.csv`, await base.exporterTableau(), 'text/csv'), { 'data-action': 'tableau' })),
    carte('Contenu', el('p', {}, `Version du ${contenu.version ?? 'non datée'}.`),
      bouton('Chercher une nouvelle version', async () => {
        const r = await recupererContenu();
        if (r.etat !== 'ok') return signaler(r.message ?? ETATS[r.etat] ?? 'Lecture impossible.');
        await rafraichir();
        signaler(`Contenu du ${r.contenu.version}.`);
      }),
      choisirFichier('Charger un fichier de contenu', async texte => {
        try { await importerContenu(texte); await rafraichir(); } catch (e) { signaler(e.message); }
      }, { nom: 'contenu' })),
    carte('Sécurité', etat.questionnaire && el('p', { class: 'doux' }, `Questionnaire rempli ${ecrireJour(etat.questionnaire.jour)}.`),
      bouton('Relire les messages', () => aller('securite'), { 'data-action': 'securite' }),
      bouton('Refaire le questionnaire', () => aller('questionnaire'))),
    carte('Stockage', el('p', {}, protege ? 'Protégé : le téléphone ne l’effacera pas pour faire de la place.' : 'Non protégé : le téléphone pourrait l’effacer s’il manque de place.'),
      place.usage != null && el('p', { class: 'doux' }, `${mo(place.usage)} utilisés.`),
      !protege && bouton('Demander la protection', async () => {
        if (!await navigator.storage?.persist?.()) signaler('Refusé pour l’instant. Installer l’app sur l’écran d’accueil aide.');
        await rafraichir();
      })),
    carte('Version', el('p', {}, version ? `Carnet ${version}` : 'Carnet, sans copie hors ligne.'))));
}
