// Manger dehors : on touche l'image la plus proche de son assiette, on règle la taille, on ajoute ce qui va avec.

import { bouton, choix, el, feuille, presents } from '../modules/elements.js';
import { assiette } from '../modules/assiette.js';
import { icone } from '../modules/icones.js';
import { annulerRepas, entreesDe, noterRepas } from '../modules/table.js';
import { ecrireJour } from '../moteur/dates.js';
import { dejaDehors, EXTRAS_DEHORS, imageDehors, PLATS_DEHORS, repasDehors, TAILLES_DEHORS } from '../moteur/dehors.js';
import { MOMENTS } from '../moteur/repas.js';
import { majuscule } from './commun.js';
import { NOMS_MOMENTS, texteValeurs } from './repas-commun.js';

const PAR_IMAGE = 2;            // au plus, d'un même accompagnement
const image = (plat, taille) => assiette({ image: imageDehors(plat) }, taille);

/** Le repas dont c'est l'heure. */
function momentActuel() {
  const h = new Date(Date.now()).getHours();
  return h < 10 ? 'petit_dejeuner' : h < 16 ? 'dejeuner' : h < 18 ? 'collation' : 'diner';
}

/** `moment` : null pour laisser choisir. `apres` redessine l'écran une fois le repas noté. */
export function feuilleDehors(s, jour, moment, apres) {
  const futur = jour > s.jour, notes = entreesDe(s, jour), libre = !moment;
  let quand = moment ?? momentActuel();
  feuille('Repas dehors', fermer => {
    const zone = el('div', { class: 'pile' });
    const poser = (...enfants) => { zone.replaceChildren(...presents(enfants)); const d = zone.closest('dialog'); if (d) d.scrollTop = 0; };
    const kcal = e => texteValeurs(e.valeurs, s.reglages);
    const tuile = (o, nom, detail, attributs = {}) => el('li', {}, el('button', { type: 'button', class: 'bouton tuile tuile-plat', onclick: () => regler(o), ...attributs },
      el('span', { class: 'image-plat' }, imageDehors(o.plat) ? image(o.plat, 120) : icone('assiette', 64)), el('strong', {}, nom), el('small', {}, detail)));

    function plats() {
      const deja = dejaDehors(s.journees);
      poser(
        libre ? choix('Quel repas', MOMENTS.map(m => [m, NOMS_MOMENTS[m]]), quand, m => { quand = m; plats(); }, 'deux') : el('p', { class: 'doux' }, `${NOMS_MOMENTS[quand]}${futur ? `, ${ecrireJour(jour)}` : ''}`),
        notes[quand] && el('p', { class: 'info' }, icone('oui'), `Déjà noté : ${notes[quand].nom}.`),
        notes[quand] && bouton(futur ? 'Finalement, je mange chez moi' : 'Effacer ce qui est noté', async () => { fermer(); await annulerRepas(jour, quand); await apres(); }, { classe: 'large', seul: true, 'data-action': 'annuler-dehors' }),
        deja.length > 0 && [el('h3', {}, 'Déjà mangé'), el('ul', { class: 'vignettes' }, deja.map((o, i) => tuile(o, o.precision, kcal(repasDehors(quand, o)), { 'data-deja': i })))],
        el('h3', {}, 'Touche ce qui ressemble le plus'),
        el('ul', { class: 'vignettes' }, PLATS_DEHORS.map(p => tuile({ plat: p.id }, p.nom, p.detail, { 'data-dehors': p.id })),
          tuile({ plat: 'autre' }, 'Autre chose', 'tu écris ce que c’est', { 'data-dehors': 'autre' })));
    }

    function regler(depart) {
      const o = { taille: 'normale', precision: '', ...depart, extras: { ...depart.extras } }, p = PLATS_DEHORS.find(x => x.id === o.plat);
      const total = el('p', { class: 'total-dehors', 'aria-live': 'polite', 'data-total-dehors': '' });
      const compter = () => { const t = kcal(repasDehors(quand, o)); total.textContent = t ? `Environ ${t}` : ''; };
      const champ = el('input', { type: 'text', maxlength: 60, value: o.precision, 'aria-label': p ? 'Nom à garder' : 'Ce que tu as mangé', placeholder: p ? 'Le restaurant, le nom du plat…' : 'Raclette, buffet, plat du jour…', oninput: () => { o.precision = champ.value; } });
      const taille = el('div', {}), accompagner = el('div', { class: 'extras' });
      const dessinerTaille = () => taille.replaceChildren(choix(p ? 'Taille du plat' : 'Taille du repas', TAILLES_DEHORS.map(t => [t.id, p ? t.nom : { petite: 'Léger', normale: 'Normal', grosse: 'Copieux' }[t.id]]), o.taille, t => { o.taille = t; dessinerTaille(); compter(); }, 'large'));
      const dessinerExtras = () => accompagner.replaceChildren(...EXTRAS_DEHORS.map(x => {
        const n = o.extras[x.id] ?? 0;
        return bouton([n > 0 && icone('oui', 18), n > 1 ? `${x.nom} × ${n}` : x.nom].filter(Boolean), () => { o.extras[x.id] = (n + 1) % (PAR_IMAGE + 1); dessinerExtras(); compter(); }, { 'aria-pressed': String(n > 0), 'data-extra': x.id });
      }));
      dessinerTaille(); dessinerExtras(); compter();
      poser(
        p && el('div', { class: 'grande-assiette petite' }, image(o.plat, 200)),
        p ? el('p', { class: 'titre petit' }, p.nom) : [el('h3', {}, 'Ce que tu as mangé'), champ],
        el('h3', {}, p ? 'La taille' : 'C’était comment ?'), taille,
        el('h3', {}, 'Avec'), el('p', { class: 'doux' }, 'Touche une deuxième fois pour en compter deux.'), accompagner,
        p && [el('h3', {}, 'Un nom à garder, si tu veux'), champ, el('p', { class: 'doux' }, 'Avec un nom, ce repas reviendra en haut de la liste la prochaine fois.')],
        total,
        bouton('Noter ce repas', async () => { fermer(); await noterRepas(jour, repasDehors(quand, o)); await apres(); }, { classe: 'principal large', seul: true, 'data-action': 'noter-dehors' }),
        bouton('Choisir un autre plat', plats, { classe: 'lien', 'data-action': 'autre-dehors' }));
    }

    plats();
    return zone;
  });
}
