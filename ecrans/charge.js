// La charge d'un exercice : un élastique nommé, ou des kilos dans le sac.

import { choix, compteur, el } from '../modules/elements.js';
import { echelle } from '../moteur/programme.js';

const PAS_KG = 2;

/** Celle de la dernière fois, un cran au-dessus si `plus` ; sinon ce que dit l'étape. */
export function chargeProposee(contenu, etape, elastiques, { plus = false } = {}) {
  const { type, derniere } = etape.charge;
  const niveau = echelle(contenu.programme, etape.ex)[etape.position];
  if (type === 'sac') return Number(derniere ?? niveau.texte.match(/\d+/)?.[0] ?? 5) + (plus ? PAS_KG : 0);
  const connu = elastiques.indexOf(derniere);
  const rang = connu >= 0 ? connu + (plus ? 1 : 0) : etape.ex === 'pompes' || etape.ex === 'tractions' ? 0 : niveau.niveau - 1;
  return elastiques[Math.min(elastiques.length - 1, rang)];
}

export function reglageCharge(etape, valeur, elastiques, action) {
  if (etape.charge.type === 'sac') {
    return el('div', { class: 'charge' }, el('span', {}, 'Dans le sac'), compteur('Poids du sac', valeur, action, { min: 0, max: 60, lire: n => `${n} kg`, classe: 'petit' }));
  }
  return el('div', { class: 'charge' }, el('span', {}, 'Élastique'), choix('Élastique', elastiques.map(e => [e, e]), valeur, action));
}
