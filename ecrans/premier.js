// Premier lancement : contenu, restauration, sécurité, questionnaire, matériel.
// Le questionnaire n'est écrit qu'à la toute fin : une app fermée en route recommence sans rien avoir sauté.

import { bouton, carte, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { copie, evenement } from '../modules/carnet.js';
import { contenuActuel, importerContenu, recupererContenu } from '../modules/contenu.js';
import { choisirFichier } from '../modules/fichiers.js';
import { formulaireMateriel } from './materiel.js';
import { questionnaire } from './questions.js';
import { pagesSecurite } from './securite.js';
import { demo } from '../modules/demo.js';

const ERREURS = {
  sans_depot: 'Cette adresse n’est pas celle d’un site GitHub : utilise un fichier.', jeton_refuse: 'Le jeton est refusé.',
  hors_ligne: 'Pas de réseau.', sans_jeton: 'Colle d’abord ton jeton.', aucun_contenu: 'Contenu introuvable : vérifie que le jeton donne accès au dépôt carnet-donnees.',
};

export default async function premier({ racine, aller, signaler }) {
  let contenu = await contenuActuel(), resultat = null;
  const page = (titre, ...reste) => {
    racine.replaceChildren(el('header', { class: 'entete' }, el('h1', {}, titre)), ...reste.flat().filter(Boolean));
    scrollTo(0, 0);
  };

  function etapeContenu() {
    const jeton = el('input', { type: 'password', autocomplete: 'off', name: 'jeton', 'aria-label': 'Jeton GitHub', placeholder: 'Jeton GitHub' });
    const chercher = bouton('Lire dans mon dépôt', async () => {
      if (jeton.value.trim()) await base.garderSecret('jeton', jeton.value.trim());
      const r = await recupererContenu();
      if (r.etat !== 'ok') return signaler(ERREURS[r.etat] ?? r.message ?? 'Lecture impossible.');
      contenu = r.contenu;
      etapeRestauration();
    }, { classe: 'principal large', 'data-action': 'depot' });
    page('Carnet', el('div', { class: 'scene' }, demo('developpe-sol')), el('p', { class: 'gros' }, 'Tes séances et tes repas, expliqués pas à pas.'),
      carte('Le contenu', el('p', {}, 'Il faut ton programme pour commencer : depuis ton dépôt privé, avec un jeton, ou depuis un fichier.'),
        jeton, chercher,
        choisirFichier('Choisir le fichier contenu.json', async texte => {
          try { contenu = await importerContenu(texte); } catch (e) { return signaler(e.message); }
          await etapeRestauration();
        }, { nom: 'contenu' })));
  }

  const apresRestauration = async () => {
    const { evenements } = await base.lireJournal();
    if (evenements.some(e => e.type === 'questionnaire')) aller('aujourdhui');
    else etapeSecurite();
  };

  async function etapeRestauration() {
    const copiePresente = await copie.existe();
    page('Bienvenue', el('div', { class: 'scene' }, demo('squat')),
      carte(copiePresente ? 'Une copie existe' : 'Restaurer', el('p', {}, 'Si tu as déjà utilisé Carnet, reprends tes données. Sinon, commence à neuf.'),
        copiePresente && bouton('Restaurer ma copie', async () => {
          const r = await copie.restaurer();
          if (r.etat !== 'ok') return signaler(r.message ?? 'La copie n’a pas pu être restaurée.');
          await apresRestauration();
        }, { classe: 'principal large', 'data-action': 'restaurer' }),
        choisirFichier('Restaurer depuis un fichier', async texte => {
          try { await base.importer(texte); } catch (e) { return signaler(e.message); }
          await apresRestauration();
        }, { nom: 'sauvegarde' }),
        bouton('Commencer à neuf', () => etapeSecurite(), { classe: copiePresente ? 'large' : 'principal large', 'data-action': 'neuf' })));
  }

  function etapeSecurite(n = 0) {
    const pages = pagesSecurite(contenu), p = pages[n];
    page(p.titre, el('div', { class: 'avancee', role: 'img', 'aria-label': `Page ${n + 1} sur ${pages.length}` }, pages.map((_, i) => el('i', { class: i <= n ? 'vu' : '' }))),
      n === 0 && el('p', {}, 'Trois pages à lire une fois. Tu les retrouveras avec le bouton « Douleur vive » et dans les Réglages.'), ...p.messages,
      bouton('J’ai lu', () => (n + 1 < pages.length ? etapeSecurite(n + 1) : etapeQuestionnaire()), { classe: 'principal large', 'data-action': 'lu', 'data-page': n }),
      n > 0 && bouton('Page précédente', () => etapeSecurite(n - 1), { classe: 'lien' }));
  }

  function etapeQuestionnaire() {
    page('Questionnaire', questionnaire(contenu, r => { resultat = r; etapeMateriel(); }));
  }

  async function etapeMateriel() {
    page('Ton matériel', await formulaireMateriel(contenu), bouton('Terminer', async () => {
      await evenement('questionnaire', { resultat });
      aller('aujourdhui');
    }, { classe: 'principal large', 'data-action': 'terminer-premier' }));
  }

  if (contenu) await etapeRestauration();
  else etapeContenu();
}
