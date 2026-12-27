// Les exercices : dessin, consigne, niveau, dernières valeurs, changement à la main et déblocage.

import { bouton, carte, dessin, el } from '../modules/elements.js';
import { evenement, situation } from '../modules/carnet.js';
import { ecrireJour } from '../moteur/dates.js';
import { echelle, positionMax } from '../moteur/programme.js';
import { arrete, positionsDe } from '../moteur/progression.js';

export default async function exercices({ racine, aller, suite: [ex], rafraichir }) {
  const s = await situation();
  const { programme } = s.contenu, positions = positionsDe(programme, s.etat);
  const entete = (titre, retour) => el('header', { class: 'entete' }, bouton('Retour', () => aller(retour), { classe: 'lien' }), el('h1', {}, titre));
  if (!programme.exercices[ex]) {
    racine.append(entete('Exercices', 'seances'), carte(null, el('ul', { class: 'places' }, Object.entries(programme.exercices).map(([cle, x]) => el('li', {},
      el('button', { type: 'button', class: 'autre', 'data-ex': cle, onclick: () => aller(`exercices/${cle}`) }, el('span', {}, x.nom),
        el('small', {}, arrete(s.etat.exercices[cle], s.jour) ? 'à l’arrêt' : `niveau ${echelle(programme, cle)[positions[cle] ?? 0].niveau}`)))))));
    return;
  }
  const fiche = programme.exercices[ex], etapes = echelle(programme, ex), x = s.etat.exercices[ex];
  const position = positions[ex] ?? 0, max = positionMax(programme, ex, s.materiel), courante = etapes[position];
  const changer = async vers => { await evenement('position', { ex, position: vers }); await rafraichir(); };
  racine.append(entete(fiche.nom, 'exercices'), dessin(s.contenu, ex) ?? '', carte(null, el('p', {}, fiche.consigne ?? ''),
    el('p', { class: 'titre petit' }, `Niveau ${courante.niveau}, étape ${courante.etape}`), el('p', {}, courante.texte),
    el('div', { class: 'rangee egale' },
      bouton('Plus facile', () => changer(position - 1), { disabled: position <= 0, 'data-action': 'plus-facile' }),
      bouton('Plus dur', () => changer(position + 1), { disabled: position >= max, 'data-action': 'plus-dur' }))),
    carte('Dernières valeurs', el('p', {}, x?.derniers?.length ? `${x.derniers.join(', ')}${x.jour ? `, ${ecrireJour(x.jour)}` : ''}` : 'Pas encore faites.')),
    carte('Douleur', arrete(x, s.jour)
      ? [el('p', {}, x.bloque ? 'Exercice bloqué. Vois un médecin ou un kiné avant de le reprendre.' : 'Exercice retiré quelques jours après une douleur.'),
        bouton('Débloquer', async () => { await evenement('deblocage', { ex }); await rafraichir(); }, { classe: 'principal', 'data-action': 'debloquer' })]
      : [el('p', { class: 'doux' }, 'Aucun blocage.'),
        bouton('Bloquer cet exercice', async () => { await evenement('blocage', { ex }); await rafraichir(); }, { 'data-action': 'bloquer' })]));
}
