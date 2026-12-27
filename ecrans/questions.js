// Le questionnaire d'aptitude, une question à la fois. Les réponses restent à l'écran : seuls la date et le résultat sont gardés.

import { bouton, el } from '../modules/elements.js';

export function questionnaire(contenu, fini) {
  const q = contenu.securite.questionnaire, total = q.questions.length;
  const reponses = [];
  let n = 0;
  const zone = el('div', { class: 'pile questionnaire' });
  const repondre = v => { reponses[n] = v; n += 1; dessiner(); };
  const avancee = () => el('div', { class: 'avancee', role: 'img', 'aria-label': `${Math.min(n + 1, total)} sur ${total}` }, q.questions.map((_, i) => el('i', { class: i < n || i === n ? 'vu' : '' })));
  const retour = () => n > 0 && bouton('Question précédente', () => { n -= 1; dessiner(); }, { classe: 'lien', 'data-action': 'question-precedente' });
  function dessiner() {
    if (n < total) {
      return zone.replaceChildren(...[avancee(), n === 0 && el('p', { class: 'doux' }, q.introduction),
        el('p', { class: 'mot-cle' }, `Question ${n + 1} sur ${total}`), el('p', { class: 'question' }, q.questions[n]),
        el('div', { class: 'choix geant', role: 'group', 'aria-label': `Question ${n + 1}` }, [['oui', 'Oui'], ['non', 'Non']].map(([v, texte]) =>
          el('button', { type: 'button', 'data-valeur': v, 'aria-pressed': String(reponses[n] === v), onclick: () => repondre(v) }, texte))),
        retour(), n === 0 && el('p', { class: 'doux' }, q.precision)].filter(Boolean));
    }
    const oui = q.questions.filter((_, i) => reponses[i] === 'oui');
    zone.replaceChildren(...[avancee(), el('p', { class: 'question' }, oui.length ? 'Vois un médecin avant de commencer' : 'Aucun signe d’alerte'),
      oui.length > 0 && [el('p', {}, el('strong', {}, q.si_oui)), el('p', { class: 'doux' }, 'Tu as répondu oui à :'), el('ul', { class: 'conseils' }, oui.map(t => el('li', {}, t)))],
      el('p', { class: 'doux' }, q.precision),
      bouton('Valider', () => fini(oui.length ? 'oui' : 'non'), { classe: 'principal large', 'data-action': 'valider-questionnaire' }), retour()].flat().filter(Boolean));
  }
  dessiner();
  return zone;
}
