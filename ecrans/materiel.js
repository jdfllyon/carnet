// Matériel et élastiques : chaque changement est gardé aussitôt.

import { bouton, carte, choix, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { nomsElastiques } from '../modules/carnet.js';

const OBJETS = [['elastiques', 'Élastiques'], ['poignees', 'Poignées de pompes'], ['sac', 'Sac à dos lesté'], ['barre', 'Barre de traction'], ['roue', 'Roue abdominale']];

export async function formulaireMateriel(contenu) {
  const materiel = { ...contenu.profil.materiel, elastique_tour_de_pied: contenu.profil.elastique_tour_de_pied ?? null, ...await base.reglage('materiel') };
  let noms = await nomsElastiques();
  const zone = el('div', { class: 'pile' });
  const garderNoms = () => base.regler('elastiques', noms.map(n => n.trim()).filter(Boolean));
  const changer = async (cle, v) => { materiel[cle] = v; await base.regler('materiel', materiel); dessiner(); };

  function dessiner() {
    zone.replaceChildren(
      carte('Matériel', ...OBJETS.map(([cle, texte]) => el('div', { class: 'pile', 'data-objet': cle }, el('p', {}, texte),
        choix(texte, [[true, 'J’en ai'], [false, 'Non']], !!materiel[cle], v => changer(cle, v)))),
        materiel.elastiques && [el('p', {}, 'Ton élastique fait-il un tour complet autour de chaque pied ?'),
          choix('Tour de pied', [[true, 'Oui'], [false, 'Non'], [null, 'Pas vérifié']], materiel.elastique_tour_de_pied, v => changer('elastique_tour_de_pied', v))]),
      materiel.elastiques && carte('Élastiques, du plus léger au plus fort', ...noms.map((nom, i) => el('div', { class: 'ligne-elastique' },
        el('input', { type: 'text', value: nom, 'aria-label': `Élastique ${i + 1}`, maxlength: 30, onchange: async ev => { noms[i] = ev.target.value; await garderNoms(); } }),
        bouton('Retirer', async () => { noms.splice(i, 1); await garderNoms(); dessiner(); }, { classe: 'lien' }))),
      bouton('Ajouter un élastique', async () => { noms.push(`élastique ${noms.length + 1}`); await garderNoms(); dessiner(); }, { classe: 'lien' })));
  }
  dessiner();
  return zone;
}
