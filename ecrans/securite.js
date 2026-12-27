// La page de sécurité : avant la première séance, puis à tout moment depuis les réglages.

import { bouton, el } from '../modules/elements.js';
import { icone } from '../modules/icones.js';
import { contenuActuel } from '../modules/contenu.js';

const message = (dessin, titre, signe, consigne, classe = '') => el('section', { class: `carte message ${classe}`.trim() }, el('div', { class: 'tete-message' }, icone(dessin, 34), el('h2', { class: 'etiquette' }, titre)),
  signe && el('p', {}, signe), el('p', { class: 'consigne-securite' }, el('strong', {}, consigne)));

/** Trois pages : ce qui appelle les secours, ce qui arrête l'exercice, ce qu'il faut vérifier avant. */
export const pagesSecurite = contenu => {
  const { signes, elastique, effort_intense } = contenu.securite;
  return [
    { titre: 'Arrête et appelle les secours', messages: signes.filter(s => s.urgence).map(s => message('alerte', s.titre, s.signe, s.consigne, 'urgent')) },
    { titre: 'Arrête cet exercice', messages: signes.filter(s => !s.urgence).map(s => message('main', s.titre, s.signe, s.consigne)) },
    { titre: 'Avant de forcer', messages: [message('cible', 'Élastique', null, elastique), message('coeur', 'Effort intense', null, effort_intense)] },
  ].filter(p => p.messages.length);
};

export default async function securite({ racine, aller }) {
  const contenu = await contenuActuel();
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('reglages'), { classe: 'lien' }), el('h1', {}, 'Sécurité')),
    ...pagesSecurite(contenu).flatMap(p => [el('h2', { class: 'titre petit' }, p.titre), ...p.messages]));
}
