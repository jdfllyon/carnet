// La séance en cours, quel que soit son genre : enregistrement, écran allumé, douleur, fin.

import { situation, copier, suivre } from '../modules/carnet.js';
import { garderAllume } from '../modules/ecran.js';
import { debloquer, taire } from '../modules/alarme.js';

const GENRES = { muscu: () => import('./seance-muscu.js'), rameur: () => import('./seance-rameur.js'), cindy: () => import('./seance-cindy.js') };

export default async function seance({ racine, aller, signaler }) {
  const s = await situation();
  if (!s.enCours) { aller('aujourdhui'); return; }
  const { default: conduire } = await GENRES[s.enCours.genre]();
  let ecran = null;
  const session = suivre(s.enCours, { signaler, afficher: () => ecran?.afficher() });
  const lacher = garderAllume();
  // Après un retour dans l'app, le premier toucher rend le son.
  racine.addEventListener('pointerup', debloquer, { once: true });

  /** Clôt la séance et lance la copie. Rend la séance gardée, ou null ; `chemin` : l'écran qui suit. */
  async function finir(chemin) {
    taire();
    const finie = await session.finir();
    if (finie) copier(signaler);
    if (chemin) aller(chemin);
    return finie;
  }
  ecran = conduire({ racine, s, session, finir, aller, signaler });
  ecran.afficher();
  return () => { ecran.nettoyer?.(); ecran = null; taire(); lacher(); };
}
