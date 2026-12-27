// Les parts déjà cuites : où elles sont, jusqu'à quand.

import { bouton, carte, el } from '../modules/elements.js';
import { retirerPart, situationRepas, sortirParts } from '../modules/table.js';
import { ecrireJour } from '../moteur/dates.js';
import { trouver } from '../moteur/energie.js';
import { aSurveiller } from '../moteur/stock.js';

const VERDICTS = { a_jeter: 'à jeter', dernier_jour: 'à manger aujourd’hui', bientot: 'bientôt' };

export default async function stock({ racine, aller, rafraichir }) {
  const s = await situationRepas();
  if (!s) return void aller('repas');
  const c = s.contenu, verdicts = new Map(aSurveiller(s.stock, s.jour).map(x => [x.portion.id, x.verdict]));
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('repas'), { classe: 'lien' }), el('h1', {}, 'Stock cuisiné')));
  if (!s.stock.length) return void racine.append(carte(null, el('p', {}, 'Rien de cuisiné pour le moment.')));
  for (const [lieu, titre] of [['frigo', 'Réfrigérateur'], ['congelateur', 'Congélateur']]) {
    const parts = s.stock.filter(p => p.lieu === lieu).sort((a, b) => a.limite.localeCompare(b.limite));
    if (!parts.length) continue;
    racine.append(carte(titre, el('ul', { class: 'faites' }, parts.map(p => el('li', { class: 'colonne', 'data-part': p.id },
      el('strong', {}, trouver(c, p.recette)?.nom ?? p.recette),
      el('small', {}, `avant le ${ecrireJour(p.limite).replace(/^\S+ /, '')}${verdicts.has(p.id) ? `, ${VERDICTS[verdicts.get(p.id)]}` : ''}`),
      el('div', { class: 'rangee' },
        lieu === 'congelateur' && bouton('Sortir', async () => { await sortirParts(s.jour, [p]); rafraichir(); }, { classe: 'petit', 'data-action': 'sortir' }),
        bouton('Retirer', async () => { await retirerPart(p.id); rafraichir(); }, { classe: 'lien petit', 'data-action': 'retirer' })))))));
  }
}
