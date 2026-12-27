import { bouton, carte, el } from '../modules/elements.js';
import { assiette } from '../modules/assiette.js';
import { situationRepas } from '../modules/table.js';

const GROUPES = [['Plats', ['plat']], ['Repas de placard', ['placard']], ['Petits-déjeuners', ['petit_dejeuner']], ['Collations', ['collation']], ['Plats de fête', ['fete']]];

export default async function recettes({ racine, aller }) {
  const s = await situationRepas();
  if (!s) return void aller('repas');
  racine.append(el('header', { class: 'entete' }, bouton('Retour', () => aller('repas'), { classe: 'lien' }), el('h1', {}, 'Recettes')),
    ...GROUPES.map(([titre, types]) => carte(titre, el('ul', { class: 'plats' }, s.contenu.recettes.filter(r => types.includes(r.type))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(r => el('li', {}, el('a', { href: `#/recette/${r.id}` }, assiette(r), el('span', {}, r.nom))))))));
}
