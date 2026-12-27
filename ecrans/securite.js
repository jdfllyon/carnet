// La page de sécurité : avant la première séance, puis à tout moment depuis les réglages.

import { bouton, carte, el } from '../modules/elements.js';
import { contenuActuel } from '../modules/contenu.js';

export const messagesSecurite = contenu => [
  contenu.securite.signes.map(s => carte(s.titre, el('p', { class: 'doux' }, s.signe), el('p', {}, el('strong', {}, s.consigne)))),
  carte('Élastique', el('p', {}, contenu.securite.elastique)),
  carte('Effort intense', el('p', {}, contenu.securite.effort_intense)),
];

export default async function securite({ racine, aller }) {
  const contenu = await contenuActuel();
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('reglages'), { classe: 'lien' }), el('h1', {}, 'Sécurité')),
    ...messagesSecurite(contenu).flat());
}
