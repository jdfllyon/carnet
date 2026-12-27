import { bouton, el } from '../modules/elements.js';
import { evenement } from '../modules/carnet.js';
import { contenuActuel } from '../modules/contenu.js';
import { questionnaire } from './questions.js';

export default async function refaire({ racine, aller }) {
  const contenu = await contenuActuel();
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('aujourdhui'), { classe: 'lien' }), el('h1', {}, 'Questionnaire')),
    questionnaire(contenu, async resultat => { await evenement('questionnaire', { resultat }); aller('aujourdhui'); }));
}
