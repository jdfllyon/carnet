// Le tour de l'app en images : une page par geste, avec le bouton à toucher entouré. Montré une fois, puis à la demande.

import { bouton, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { assiette } from '../modules/assiette.js';
import { demo } from '../modules/demo.js';
import { icone } from '../modules/icones.js';
import { menuDe, optionsDe, situationRepas } from '../modules/table.js';
import { imageDehors, PLATS_DEHORS } from '../moteur/dehors.js';
import { trouver } from '../moteur/energie.js';
import { grammes, nomAliment, NOMS_MOMENTS } from './repas-commun.js';
import { tuilePlat } from './tuile-plat.js';

const ONGLETS = [['jour', 'Aujourd’hui'], ['haltere', 'Séances'], ['assiette', 'Repas'], ['courbe', 'Suivi']];

/** Un morceau d'écran, à regarder seulement. */
const apercu = (...reste) => el('div', { class: 'apercu', inert: true, 'aria-hidden': 'true' }, ...reste);
const barre = actif => el('div', { class: 'barre-guide' }, ONGLETS.map(([dessin, nom]) => el('span', { class: nom === actif ? 'ici montre' : '' }, icone(dessin), nom)));
const faux = (texte, classe = 'principal large montre') => el('span', { class: `bouton ${classe}` }, texte);

/** Les pages sur les repas, avec les vrais plats du jour ; aucune si le contenu n'en a pas. */
async function pagesRepas() {
  const s = await situationRepas();
  if (!s) return [];
  let menu, choix;
  try {
    menu = await menuDe(s, s.jour);
    choix = await optionsDe(s, menu, 'diner');
  } catch { return []; }
  const c = s.contenu, plat = x => trouver(c, x.recette);
  const tuiles = [choix.find(o => o.choisie), choix.find(o => !o.choisie && o.niveau === 'bon') ?? choix.find(o => !o.choisie)].filter(Boolean);
  const articles = menu.repas.at(-1).valeurs.ingredients.slice(0, 4);
  return [
    { titre: 'Mange ce qui est prévu', texte: 'Quatre repas par jour, déjà choisis. Touche une image pour voir les quantités et la recette. Une fois tout mangé, touche le bouton vert.',
      vue: () => apercu(el('ul', { class: 'vignettes' }, menu.repas.map(x => el('li', {}, el('span', { class: 'image-plat' }, assiette(plat(x), 110)), el('small', {}, NOMS_MOMENTS[x.moment])))), faux('Tout mangé comme prévu')) },
    { titre: 'Un plat ne te dit rien ?', texte: 'Dans l’onglet « Repas », touche une autre image. « Cohérent » veut dire que ta journée reste équilibrée. Les quantités se règlent seules.',
      vue: () => apercu(el('ul', { class: 'vignettes' }, tuiles.map((o, i) => el('li', { class: i ? 'montre' : '' }, tuilePlat(s, o, () => {})))), barre('Repas')) },
    { titre: 'Tu manges dehors ?', texte: 'Touche « J’ai mangé dehors », puis l’image qui ressemble le plus à ton assiette. Pour l’annoncer d’avance, passe par l’onglet « Repas » : ce repas sort alors des courses.',
      vue: () => apercu(el('ul', { class: 'vignettes' }, PLATS_DEHORS.slice(0, 4).map(p => el('li', {}, el('span', { class: 'image-plat' }, assiette({ image: imageDehors(p.id) }, 110)), el('small', {}, p.nom)))), faux('J’ai mangé dehors', 'large montre')) },
    { titre: 'Fais tes courses', texte: 'Dans l’onglet « Repas », touche « Courses ». La liste est calculée sur tes plats jusqu’à dimanche. Coche au magasin, même sans réseau.',
      vue: () => apercu(el('span', { class: 'bouton tuile montre tuile-guide' }, icone('panier', 34), el('strong', {}, 'Courses')),
        el('ul', { class: 'courses' }, articles.map((l, i) => el('li', {}, el('label', {}, el('input', { type: 'checkbox', checked: i < 2 }), el('span', {}, nomAliment(c, l.aliment)), el('small', {}, grammes(l.g))))))) },
  ];
}

export default async function guide({ racine, aller }) {
  const pages = [
    { titre: 'Tout est sur un écran', texte: 'L’onglet « Aujourd’hui » montre ta séance et tes repas. L’app les choisit pour toi : tu n’as rien à choisir.',
      vue: () => apercu(el('div', { class: 'scene' }, demo('squat')), barre('Aujourd’hui')) },
    { titre: 'Fais ta séance', texte: 'Touche « Commencer ». Une vidéo montre chaque geste. Ensuite, l’app compte les séries et les repos avec toi.',
      vue: () => apercu(el('div', { class: 'scene' }, demo('developpe-sol')), faux('Commencer')) },
    ...await pagesRepas(),
    { titre: 'Le soir, prépare demain', texte: 'En bas de l’onglet « Aujourd’hui », dis si tu travailles demain. L’app te dit quoi cuisiner et quoi sortir du congélateur.',
      vue: () => apercu(el('div', { class: 'grand-dessin' }, icone('lune', 96)), el('div', { class: 'rangee egale montre' }, faux('Je travaille', ''), faux('Je suis libre', ''))) },
    { titre: 'Regarde si ça avance', texte: 'Dans l’onglet « Suivi », note ton tour de taille, et ton poids quand tu veux. Les courbes montrent la tendance.',
      vue: () => apercu(el('div', { class: 'grand-dessin' }, icone('ruban', 84), icone('courbe', 84)), barre('Suivi')) },
  ];
  const finir = async () => { await base.regler('guide_vu', true); aller('aujourdhui'); };

  function montrer(n) {
    const p = pages[n], dernier = n === pages.length - 1;
    racine.replaceChildren(
      el('div', { class: 'tete-carte' }, el('span', { class: 'doux' }, `${n + 1} sur ${pages.length}`), dernier ? '' : bouton('Passer', finir, { classe: 'lien', 'data-action': 'passer-guide' })),
      el('div', { class: 'avancee', 'aria-hidden': 'true' }, pages.map((_, i) => el('i', { class: i <= n ? 'vu' : '' }))),
      p.vue(),
      el('h1', { tabindex: -1 }, p.titre), el('p', { class: 'gros' }, p.texte),
      el('div', { class: 'bas pile' },
        bouton(dernier ? 'C’est parti' : 'Suivant', () => (dernier ? finir() : montrer(n + 1)), { classe: 'principal large', 'data-action': 'suite-guide', 'data-page': n }),
        n > 0 ? bouton('Précédent', () => montrer(n - 1), { classe: 'lien' }) : ''));
    scrollTo(0, 0);
    if (n) racine.querySelector('h1').focus({ preventScroll: true });
  }
  montrer(0);
}
