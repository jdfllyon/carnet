// L'image d'un plat, prise dans le contenu ; sans image, une assiette dessinée d'après les ingrédients.

const COULEURS = [
  [/lentilles_corail|patate_douce|courge|carotte|abricot|orange|clementine/, '#E8873A'], [/tomate|poivron|radis|fraise|haricots_rouges/, '#C8432F'], [/betterave|chou_rouge/, '#8E2F55'], [/aubergine|figues|raisins/, '#5B3A5E'],
  [/epinard|brocoli|haricots_verts|petits_pois|concombre|courgette|poireau|laitue|mache|asperge|kiwi|avocat|pois_casses|graines_courge/, '#5E9A4B'],
  [/lentilles|champignon|cacao|graines_lin|graines_chia|noix|noisettes|amandes/, '#8A6240'], [/oeuf|mais|polenta|banane|citron|beurre|cheddar|miel/, '#F2C14A'],
  [/pates|pois_chiches|houmous|semoule|boulgour|quinoa|pommes_de_terre|cacahuete|tahin|orge|avoine|muesli/, '#E3BC72'], [/pain|tortilla|pate_|farine|sarrasin/, '#C6904F'],
  [/pomme|poire|endive|chou_blanc|celeri/, '#BFD07A'], [/riz|chou_fleur|haricots_blancs|tofu|yaourt|skyr|lait|fromage|emmental|leerdammer|bleu|navet|oignon/, '#F4EBD6'],
];
const couleur = code => COULEURS.find(([motif]) => motif.test(code))?.[1] ?? '#CFC3A4';
const FOND = /^(huile|sel|moutarde|sauce|sucre|levure|gingembre|miel|cacao)/;

/** `recette` peut manquer (repas dehors, aliment seul) : l'assiette reste vide. */
export function assiette(recette, taille = 56) {
  if (recette?.image) {
    const image = document.createElement('img');
    Object.assign(image, { src: recette.image, alt: '', loading: 'lazy', decoding: 'async', className: 'plat' });
    image.style.width = `${Math.round(taille * 4 / 3)}px`;
    return image;
  }
  const tous = [...(recette?.ingredients ?? []), recette?.feculent && { g: 80, ...recette.feculent }].flat().filter(x => x?.aliment && !FOND.test(x.aliment));
  const parts = [...tous].sort((a, b) => (b.g ?? 0) - (a.g ?? 0)).slice(0, 5);
  const poids = parts.map(x => Math.max(18, Math.min(140, x.g ?? 40))), somme = poids.reduce((a, b) => a + b, 0);
  // chaque ingrédient forme un petit tas ; les morceaux sont toujours aux mêmes places
  let a = -Math.PI / 2, dessin = parts.length ? `<circle cx="50" cy="50" r="31" fill="${couleur(parts[0].aliment)}"/>` : '';
  parts.forEach((x, i) => {
    const tour = (poids[i] / somme) * 2 * Math.PI, n = Math.max(4, Math.round((poids[i] / somme) * 26));
    for (let k = 0; k < n; k++) {
      const angle = a + ((k * 0.618) % 1) * tour, r = 6 + ((k * 11 + i * 7) % 24), taille_ = 5.5 + ((k * 5 + i) % 4);
      const ou = `cx="${(50 + r * Math.cos(angle)).toFixed(1)}" cy="${(50 + r * Math.sin(angle)).toFixed(1)}" r="${taille_}"`;
      dessin += `<circle ${ou} fill="${couleur(x.aliment)}" stroke="#000" stroke-opacity=".13" stroke-width="1.2"/>`;
    }
    a += tour;
  });
  const e = document.createElement('span');
  e.className = 'assiette';
  e.setAttribute('aria-hidden', 'true');
  e.innerHTML = `<svg viewBox="0 0 100 100" width="${taille}" height="${taille}"><circle cx="50" cy="51.5" r="46" fill="#000" opacity=".1"/><circle cx="50" cy="50" r="46" fill="#fff"/><circle cx="50" cy="50" r="36" fill="#EEF1EA"/>${dessin}<circle cx="50" cy="50" r="45.5" fill="none" stroke="#D5DBD0"/></svg>`;
  return e;
}
