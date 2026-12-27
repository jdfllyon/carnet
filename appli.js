// Point d'entrée : navigation, messages, reprise de la copie en attente.

import { el, bouton } from './modules/elements.js';
import { contenuActuel, importerContenu } from './modules/contenu.js';
import { aujourdhui, copie, copier } from './modules/carnet.js';
import { taire } from './modules/alarme.js';

const ECRANS = {   // plein : sans les onglets, pendant une séance
  aujourdhui: { charger: () => import('./ecrans/aujourdhui.js'), onglet: 'Aujourd’hui' },
  seances: { charger: () => import('./ecrans/seances.js'), onglet: 'Séances' },
  demain: { charger: () => import('./ecrans/demain.js'), sous: 'aujourdhui' },
  avant: { charger: () => import('./ecrans/avant.js'), plein: true },
  seance: { charger: () => import('./ecrans/seance.js'), plein: true },
};
const SAISONS = ['hiver', 'hiver', 'printemps', 'printemps', 'printemps', 'ete', 'ete', 'ete', 'automne', 'automne', 'automne', 'hiver'];

const racine = document.querySelector('#ecran');
const onglets = document.querySelector('#onglets');
const avis = document.querySelector('#avis');
let nettoyer = null, passage = 0, jourAffiche = null, efface = null;

function signaler(message) {
  avis.replaceChildren(el('p', {}, message), bouton('Compris', () => avis.replaceChildren(), { classe: 'lien' }));
  clearTimeout(efface);
  efface = setTimeout(() => avis.replaceChildren(), 15000);
}

function aller(chemin) {
  if (location.hash === `#/${chemin}`) return montrer();
  location.hash = `#/${chemin}`;
}

function dessinerOnglets(actif) {
  onglets.replaceChildren(...Object.entries(ECRANS).filter(([, e]) => e.onglet).map(([nom, e]) =>
    el('a', { href: `#/${nom}`, 'aria-current': nom === actif && 'page' }, e.onglet)));
}

async function montrer() {
  const ici = ++passage;
  const [demande, ...suite] = location.hash.replace(/^#\/?/, '').split('/');
  const nom = ECRANS[demande] ? demande : 'aujourdhui';
  const ecran = ECRANS[nom];
  try {
    jourAffiche = aujourdhui();
    document.documentElement.dataset.saison = SAISONS[new Date(Date.now()).getMonth()];
    if (!await contenuActuel()) { nettoyer?.(); nettoyer = null; onglets.hidden = true; return premierContenu(); }
    const { default: dessiner } = await ecran.charger();
    if (ici !== passage) return;
    nettoyer?.();
    nettoyer = null;
    taire();
    // Chaque passage a son propre cadre : un écran quitté ne peut plus rien changer à celui qui suit.
    const cadre = el('div', { class: `ecran ecran-${nom}` });
    document.body.classList.toggle('plein', !!ecran.plein);
    const fin = await dessiner({ racine: cadre, aller, signaler, suite, rafraichir: montrer });
    if (ici !== passage) return fin?.();
    nettoyer = fin ?? null;
    onglets.hidden = !!ecran.plein;
    dessinerOnglets(ecran.sous ?? nom);
    racine.replaceChildren(cadre);
    scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    signaler(`Un problème est survenu : ${e.message}`);
  }
}

function premierContenu() {
  const fichier = el('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
    try {
      await importerContenu(await fichier.files[0].text());
      montrer();
    } catch (e) { signaler(e.message); }
  } });
  racine.replaceChildren(el('div', { class: 'ecran' }, el('h1', {}, 'Carnet'),
    el('p', {}, 'Choisis le fichier de contenu (contenu.json) pour commencer.'), el('label', { class: 'bouton principal' }, 'Choisir le fichier', fichier)));
}

addEventListener('hashchange', montrer);
addEventListener('unhandledrejection', e => signaler(`Un problème est survenu : ${e.reason?.message ?? e.reason}`));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && jourAffiche !== aujourdhui() && !document.body.classList.contains('plein')) montrer();
});

await montrer();
copie.etat().then(e => { if (e.en_attente && navigator.onLine) copier(() => {}); }).catch(() => {});
