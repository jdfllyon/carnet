// Un paquet de contenu complet et neutre, pour les essais dans Chrome.
import { contenu } from './contenu.js';

const carre = '<svg viewBox="0 0 192 100" aria-hidden="true"><rect x="40" y="30" width="110" height="40" rx="20" fill="var(--geste)"/></svg>';
export const paquet = {
  ...contenu,
  profil: { materiel: { elastiques: true, sac: true, barre: false, roue: false }, elastique_tour_de_pied: true },
  securite: {
    effort_intense: 'Message sur l’effort intense.', elastique: 'Vérifier l’élastique.',
    signes: [
      { id: 'poitrine', titre: 'Poitrine', signe: 'Douleur dans la poitrine.', consigne: 'Appeler le 15.', urgence: true },
      { id: 'articulation', titre: 'Articulation', signe: 'Épaule, coude.', consigne: 'Arrêter cet exercice.', arrete_exercice: true },
    ],
  },
  dessins: { dessins: { carre }, parExercice: Object.fromEntries([...Object.keys(contenu.programme.exercices), 'squats'].map(ex => [ex, ['carre']])) },
  cindy: { ...contenu.cindy, conseils: ['Partir doucement.'] },
};
