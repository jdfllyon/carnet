// Ce que Skiff renvoie par un lien : le résultat de la séance en cours, ou une sortie choisie là-bas.

import { bouton, carte, choix, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { copier, situation } from '../modules/carnet.js';
import { compte } from '../moteur/etat.js';
import { ecrireJour, jourLocal } from '../moteur/dates.js';
import { ecrireDuree } from '../moteur/horloge.js';
import { lireRetour, recevoir, sortieLibre } from '../moteur/skiff.js';
import { majuscule } from './commun.js';

export default async function skiff({ racine, aller, signaler, suite: [code] }) {
  const s = await situation(), { enCours } = s;
  const suivant = enCours ? 'seance' : 'aujourdhui';
  // Sans laisser l'adresse du résultat derrière soi : la touche Retour ne le rejoue pas.
  const partir = chemin => location.replace(`#/${chemin}`);
  const message = (titre, ...textes) => racine.append(el('header', { class: 'entete' }, el('h1', {}, 'Skiff')),
    carte(titre, ...textes.map(t => el('p', {}, t))),
    bouton(enCours ? 'Retour à la séance' : 'Aujourd’hui', () => partir(suivant), { classe: 'principal large', 'data-action': 'suite' }));

  if (code === 'absent') return void message('Skiff ne s’est pas ouverte', 'Elle n’est pas installée, ou sa version ne sait pas encore recevoir une séance.');
  const r = lireRetour(code, Date.now());
  if (!r) return void message('Résultat illisible', 'Le lien est incomplet, ou il ne vient pas de Skiff. Rien n’a été enregistré.');
  if (s.journal.seances.some(x => x.fin && x.skiff === r.sid)) return void message('Déjà notée', 'Cette séance est déjà dans Carnet.');

  if (enCours?.genre === 'rameur' && enCours.id === r.id) {
    // reçue deux fois : ce qui est déjà saisi reste
    if (enCours.en_cours.skiff?.sid !== r.sid) {
      const suite = structuredClone(enCours);
      recevoir(suite, r);
      await base.ecrire('seances', suite);
    }
    partir('seance');
    return;
  }

  if (r.s < 60) return void message('Trop courte', 'Moins d’une minute de rame : rien à noter.');
  const jour = jourLocal(new Date(r.t));
  const dejaCeJour = s.journal.seances.some(x => x.fin && x.genre === 'rameur' && x.jour === jour && compte(x));
  const note = { effort: null, dos: null };
  let parti = false;
  const notes = (cle, titre, de) => [el('h3', {}, titre), choix(titre, Array.from({ length: 11 - de }, (_, i) => [i + de, String(i + de)]), note[cle], v => { note[cle] = v; dessiner(); }, 'notes')];
  const dessiner = () => racine.replaceChildren(
    el('header', { class: 'entete' }, el('h1', {}, 'Sortie avec Skiff')),
    carte(r.nom ?? 'Rameur',
      el('p', { class: 'titre petit' }, [`${ecrireDuree(r.s)} de rameur`, r.distance_m && `${r.distance_m.toLocaleString('fr-FR')} m`].filter(Boolean).join(', ')),
      el('p', { class: 'doux' }, [majuscule(ecrireJour(jour)), r.watts && `${r.watts} W`, r.cadence && `${r.cadence} coups/min`].filter(Boolean).join(' · ')),
      el('p', {}, dejaCeJour ? 'Tu as déjà un rameur ce jour-là : celle-ci se note en plus.' : 'Elle compte comme un rameur de la semaine.'),
      r.sol > 0 && el('p', { class: 'doux' }, 'Les exercices au sol ne comptent pas dans la muscu.')),
    carte('Ressenti, sur 10', ...notes('effort', 'Effort', 1), ...notes('dos', 'Gêne au dos', 0)),
    bouton('Enregistrer', enregistrer, { classe: 'principal large', 'data-action': 'enregistrer' }),
    bouton('Ne pas la noter', () => partir(suivant), { classe: 'large', 'data-action': 'ignorer' }));

  async function enregistrer() {
    if (parti) return;
    parti = true;
    try {
      await base.ecrire('seances', { id: `skiff-${r.sid}`, ...sortieLibre(r, { place: dejaCeJour ? null : 'endurance', ...note }) });
    } catch (e) { parti = false; return signaler(`Pas enregistré : ${e.message}`); }
    copier(signaler);
    partir(suivant);
  }
  dessiner();
}
