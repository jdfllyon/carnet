// Fabrique les éléments de la page. Les textes deviennent toujours du texte, jamais du HTML ;
// seule exception : les dessins, qui viennent du paquet de contenu de l'utilisateur.

/** Ce qui se pose dans la page : `append` écrirait « null » pour un élément absent. */
export const presents = (...enfants) => enfants.flat(Infinity).filter(x => x != null && x !== false).map(x => (x instanceof Node ? x : String(x)));

export function el(balise, attributs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [nom, v] of Object.entries(attributs)) {
    if (v == null || v === false) continue;
    if (nom.startsWith('on')) e.addEventListener(nom.slice(2), v);
    else if (nom === 'style') for (const [cle, x] of Object.entries(v)) e.style.setProperty(cle, x);
    else e.setAttribute(nom, v === true ? '' : v);
  }
  e.append(...presents(enfants));
  return e;
}

/** `seul` : un second appui ne refait pas le geste ; le bouton ne revient que s'il a échoué. */
export function bouton(texte, action, { classe = '', seul = false, ...attributs } = {}) {
  let parti = false;
  const uneFois = async ev => {
    if (parti) return;
    parti = true;
    try { await action(ev); } catch (e) { parti = false; throw e; }
  };
  return el('button', { type: 'button', class: `bouton ${classe}`.trim(), onclick: seul ? uneFois : action, ...attributs }, texte);
}

export const carte = (titre, ...enfants) => el('section', { class: 'carte' }, titre && el('h2', { class: 'etiquette' }, titre), ...enfants);

/** Une réponse parmi plusieurs : options [[valeur, texte]]. */
export const choix = (nom, options, valeur, action, classe = '') =>
  el('div', { class: `choix ${classe}`.trim(), role: 'group', 'aria-label': nom },
    options.map(([v, texte]) => el('button', { type: 'button', 'data-valeur': String(v), 'aria-pressed': String(v === valeur), onclick: () => action(v) }, texte)));

/** Un nombre entre deux boutons. `lire` rend le texte affiché. */
export function compteur(nom, valeur, action, { min = 0, max = 999, pas = 1, lire = String, classe = '' } = {}) {
  const vue = el('output', {}, lire(valeur));
  const bouger = sens => {
    const n = Math.min(max, Math.max(min, valeur + sens * pas));
    if (n === valeur) return;
    valeur = n;
    vue.textContent = lire(n);
    action(n);
  };
  return el('div', { class: `compteur ${classe}`.trim(), role: 'group', 'aria-label': nom },
    el('button', { type: 'button', class: 'moins', 'aria-label': 'moins', onclick: () => bouger(-1) }, '\u2212'),
    vue,
    el('button', { type: 'button', class: 'plus', 'aria-label': 'plus', onclick: () => bouger(1) }, '+'));
}

/** Une feuille posée sur l'écran. `contenu(fermer)` rend ses éléments. */
export function feuille(titre, contenu, { fermee } = {}) {
  const d = el('dialog', { class: 'feuille', 'aria-label': titre });
  const fermer = () => d.close();
  d.append(el('div', { class: 'tete-feuille' }, el('h2', {}, titre), bouton('Fermer', fermer, { classe: 'lien' })), ...[contenu(fermer)].flat(Infinity).filter(Boolean));
  d.addEventListener('close', () => { d.remove(); fermee?.(); });
  d.addEventListener('click', ev => { if (ev.target === d) fermer(); });
  document.body.append(d);
  d.showModal();
  return fermer;
}

export function dessin(contenu, ex, position = 0) {
  const noms = contenu.dessins.parExercice?.[ex];
  const svg = contenu.dessins.dessins?.[noms?.[position] ?? noms?.at(-1)];
  const cadre = el('div', { class: 'dessin' });
  if (svg) cadre.innerHTML = svg;
  return svg ? cadre : null;
}

/** Répète une action et rend de quoi l'arrêter. */
export function chaque(ms, f) {
  const n = setInterval(f, ms);
  return () => clearInterval(n);
}
