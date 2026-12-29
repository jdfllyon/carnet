// Le menu d'un jour : quatre repas, ce qui est noté, ce qu'il faut préparer ce soir.

import { bouton, carte, el } from '../modules/elements.js';
import { entreesDe, menuDuJour, noterRepas, situationRepas } from '../modules/table.js';
import { assiette } from '../modules/assiette.js';
import { icone } from '../modules/icones.js';
import { MOMENTS } from '../moteur/repas.js';
import { totalJour } from '../moteur/saisie.js';
import { trouver } from '../moteur/energie.js';
import { feuilleDehors } from './dehors.js';
import { detailQuantites, enOrdre, feuilleChanger, feuilleSaisie, grammes, LIEUX, nomAliment, NOMS_MOMENTS, nomRepas, platDe, resume, texteValeurs } from './repas-commun.js';

/** La carte « Repas » d'aujourd'hui. `apres` redessine, `copie` envoie une fois la journée complète. */
export async function carteRepas(s, { apres, copie, changer }) {
  const c = s.contenu;
  let menu;
  try { menu = await menuDuJour(s); } catch (e) { return carte('Repas', el('p', {}, `${e.message}. Vérifie les réglages des repas.`)); }
  const notes = entreesDe(s, s.jour), complet = MOMENTS.every(m => notes[m]);
  const total = totalJour(enOrdre(notes));
  const fini = async () => {
    const apresSaisie = await situationRepas();
    if (MOMENTS.every(m => entreesDe(apresSaisie, s.jour)[m])) copie();
    await apres();
  };

  // une part sortie hier soir n'est plus au congélateur
  const ou = r => ({ ...r, lieu: s.stock.find(p => p.id === r.portion)?.lieu ?? r.lieu });
  const lignes = menu.repas.map(r => {
    const note = notes[r.moment], montre = note ?? r;
    return el('li', { class: note ? 'note' : '', 'data-moment': r.moment },
      el('button', { type: 'button', class: 'ligne-repas', 'data-repas': r.moment, onclick: () => feuilleSaisie(s, s.jour, note ?? r, fini) },
        el('span', { class: 'marque', 'aria-label': note ? 'noté' : 'à manger' }, assiette(platDe(c, montre)), note && el('i', {}, '✓')),
        el('span', {}, el('small', {}, NOMS_MOMENTS[r.moment]), el('strong', {}, nomRepas(c, montre)),
          el('small', {}, note ? texteValeurs(note.valeurs, s.reglages) : resume(c, ou(r))))),
      !note && changer && bouton('Changer', () => feuilleChanger(s, menu, r.moment, changer), { classe: 'lien petit', 'data-changer': r.moment }));
  });

  return el('section', { class: 'carte repas' },
    el('div', { class: 'tete-carte' }, el('h2', { class: 'etiquette' }, 'Repas'),
      el('span', { class: 'doux' }, texteValeurs(menu.total, s.reglages))),
    el('ul', { class: 'menu' }, lignes),
    total && el('p', { class: 'doux', 'data-total': '' }, `Noté${complet ? '' : ' pour l’instant'} : ${texteValeurs(total, s.reglages) || `${enOrdre(notes).length} repas`}${total.estimee ? ' (journée estimée)' : ''}.`),
    !complet && bouton('Tout mangé comme prévu', async () => {
      for (const r of menu.repas) if (!notes[r.moment]) await noterRepas(s.jour, r);
      copie();
      await apres();
    }, { classe: 'principal', seul: true, 'data-action': 'tout-mange' }),
    bouton([icone('assiette'), 'J’ai mangé dehors'], () => feuilleDehors(s, s.jour, null, fini), { classe: 'avec-icone', 'data-action': 'mange-dehors' }),
    menu.fete && el('p', {}, texteFete(c, menu)));
}

const texteFete = (c, menu) => `C’est la fête : ${trouver(c, menu.fete).nom.toLowerCase()} si tu veux.`;

/** À sortir du congélateur et à préparer ce soir-là. `achetes` : ce que les courses ont déjà rapporté. */
export function preparation(c, menu, achetes = new Set()) {
  const lignes = [
    ...menu.a_sortir.map(x => `Sortir du congélateur une part de ${trouver(c, x.recette).nom.toLowerCase()}.`),
    ...menu.a_preparer.map(x => (x.quoi === 'acheter' ? { ...x, aliments: x.aliments.filter(a => !achetes.has(a.aliment)) } : x)).filter(x => x.aliments?.length !== 0).map(x => {
      const nom = trouver(c, x.recette).nom.toLowerCase();
      if (x.quoi === 'veille') return x.etape;
      if (x.quoi === 'acheter') return `Acheter pour ${nom} : ${x.aliments.map(a => `${nomAliment(c, a.aliment).toLowerCase()} ${grammes(a.g)}`).join(', ')}.`;
      if (x.quoi === 'cuisiner') return `Cuisiner la veille : ${nom}.`;
      return `Préparer la boîte : ${nom}${x.feculent ? `, avec ${grammes(x.feculent.g)} de ${nomAliment(c, x.feculent.aliment).toLowerCase()}` : ''}.`;
    }),
    menu.fete && texteFete(c, menu),
  ].filter(Boolean);
  return lignes.length ? el('div', { class: 'preparer' }, el('h3', {}, 'À préparer'), el('ul', { class: 'conseils' }, lignes.map(t => el('li', {}, t)))) : null;
}
