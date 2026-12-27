// Donner un fichier à l'utilisateur, ou en lire un qu'il choisit.

import { el } from './elements.js';

export function enregistrerFichier(nom, texte, type) {
  const url = URL.createObjectURL(new Blob([texte], { type }));
  el('a', { href: url, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Un bouton qui ouvre le choix d'un fichier et en rend le texte. */
export function choisirFichier(texte, action, { classe = '', nom } = {}) {
  const champ = el('input', { type: 'file', accept: '.json,application/json', name: nom, onchange: async () => {
    const [f] = champ.files;
    if (f) await action(await f.text());
    champ.value = '';
  } });
  return el('label', { class: `bouton ${classe}`.trim() }, texte, champ);
}
