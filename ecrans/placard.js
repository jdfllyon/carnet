// Un placard simple : « j'en ai » ou « à racheter ». Ce qui est là ne va pas sur la liste.

import { bouton, carte, choix, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { situationRepas } from '../modules/table.js';

export default async function placard({ racine, aller, signaler }) {
  const s = await situationRepas();
  if (!s) return void aller('repas');
  const chez = new Set(s.placard.filter(p => p.en_stock).map(p => p.id));
  const aliments = Object.entries(s.contenu.aliments).filter(([, a]) => ['placard', 'surgele'].includes(a.rayon)).sort((a, b) => a[1].nom.localeCompare(b[1].nom, 'fr'));
  const ligne = ([code, a]) => {
    const li = el('li', { class: 'colonne', 'data-aliment': code });
    const dessiner = () => li.replaceChildren(el('span', {}, a.nom),
      choix(a.nom, [['oui', 'J’en ai'], ['non', 'À racheter']], chez.has(code) ? 'oui' : 'non', async v => {
        if (v === 'oui') chez.add(code); else chez.delete(code);
        dessiner();
        try { await base.ecrire('placard', { id: code, en_stock: v === 'oui' }); } catch (e) { signaler(`Pas enregistré : ${e.message}`); }
      }));
    dessiner();
    return li;
  };
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('repas'), { classe: 'lien' }), el('h1', {}, 'Placard')),
    carte(null, el('ul', { class: 'faites' }, aliments.map(ligne))));
}
