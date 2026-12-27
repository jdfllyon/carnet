// Le questionnaire d'aptitude : les réponses restent à l'écran, seuls la date et le résultat sont gardés.

import { bouton, carte, choix, el } from '../modules/elements.js';

export function questionnaire(contenu, fini) {
  const q = contenu.securite.questionnaire;
  const reponses = [];
  const zone = el('div', { class: 'pile' });
  const dessiner = () => zone.replaceChildren(
    el('p', {}, q.introduction),
    ...q.questions.map((texte, i) => carte(`Question ${i + 1}`, el('p', {}, texte),
      choix(`Question ${i + 1}`, [['oui', 'Oui'], ['non', 'Non']], reponses[i], v => { reponses[i] = v; dessiner(); }))),
    el('p', { class: 'doux' }, q.precision),
    q.questions.some((_, i) => reponses[i] === 'oui') && q.questions.every((_, i) => reponses[i]) ? el('p', {}, el('strong', {}, q.si_oui)) : '',
    bouton('Valider', () => fini(reponses.includes('oui') ? 'oui' : 'non'),
      { classe: 'principal large', disabled: !q.questions.every((_, i) => reponses[i]), 'data-action': 'valider-questionnaire' }));
  dessiner();
  return zone;
}
