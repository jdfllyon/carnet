// Les courses des repas prévus, du jour jusqu'à dimanche ou pour la semaine suivante, à cocher sans réseau.

import { bouton, carte, choix, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { assiette } from '../modules/assiette.js';
import { cleCourse, estAchete, repasPrevus, situationRepas } from '../modules/table.js';
import { ajouterJours, ecrireJour, lundiDe, rangDansSemaine } from '../moteur/dates.js';
import { assaisonnements, listeCourses } from '../moteur/courses.js';
import { trouver } from '../moteur/energie.js';
import { grammes, milliers } from './repas-commun.js';

const pluriel = (n, mot) => `${milliers(n)} ${mot}${n > 1 ? 's' : ''}`;
/** Ce qu'il faut, puis ce que cela fait en paquets ou en pièces. */
const texteAchat = a => (a.pieces ? pluriel(a.pieces, 'pièce') : a.paquets ? `${grammes(a.besoin_g)}, soit ${pluriel(a.paquets, 'paquet')} de ${grammes(a.achat_g / a.paquets)}` : a.achat_g ? grammes(a.achat_g) : '');
const sansSemaine = jour => ecrireJour(jour).replace(/^\S+ /, '');

export default async function courses({ racine, aller, signaler, suite: [demande] }) {
  const s = await situationRepas();
  if (!s) return void aller('repas');
  const c = s.contenu;
  // en fin de semaine, les courses sont celles de la semaine suivante
  const defaut = rangDansSemaine(s.jour) >= 5 ? 'prochaine' : 'cette';
  const quand = ['cette', 'prochaine'].includes(demande) ? demande : defaut;
  const lundi = lundiDe(ajouterJours(s.jour, quand === 'prochaine' ? 7 : 0));
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i)).filter(j => j >= s.jour);
  racine.append(
    el('header', { class: 'entete' }, bouton('Retour', () => aller('repas'), { classe: 'lien' }), el('h1', {}, 'Courses'),
      el('p', { class: 'doux' }, jours.length > 1 ? `Pour tes repas du ${sansSemaine(jours[0])} au ${sansSemaine(jours.at(-1))}.` : `Pour tes repas du ${sansSemaine(jours[0])}.`)),
    choix('Semaine', [['cette', 'Cette semaine'], ['prochaine', 'La prochaine']], quand, v => aller(`courses/${v}`)));

  let prevus;
  try { prevus = await repasPrevus(s, jours); } catch (e) { return void racine.append(carte(null, el('p', {}, `${e.message}. Vérifie les réglages des repas.`))); }
  const plats = [...new Set(prevus.flatMap(j => j.repas).map(x => x.recette))].map(id => trouver(c, id)).filter(Boolean);
  if (!plats.length) return void racine.append(carte(null, el('p', {}, 'Tous les repas de ces jours sont déjà notés : rien à acheter.')));
  const blocs = [...listeCourses(c, prevus, s.placard), { id: 'epices', nom: 'Épices et herbes, si tu n’en as plus', articles: assaisonnements(c, prevus) }].filter(b => b.articles.length);
  const texte = () => blocs.map(b => `${b.nom}\n${b.articles.map(a => `- ${a.nom}${texteAchat(a) && ` : ${texteAchat(a)}`}${a.a_verifier ? ' (présure à vérifier)' : ''}`).join('\n')}`).join('\n\n');

  const article = a => {
    const case_ = el('input', { type: 'checkbox', checked: estAchete(s, lundi, a.aliment, a.besoin_g), 'data-article': a.aliment });
    case_.addEventListener('change', () => base.ecrire('courses', { id: cleCourse(lundi, a.aliment), coche: case_.checked, ...(a.besoin_g && { g: a.besoin_g }) }).catch(e => signaler(`Pas enregistré : ${e.message}`)));
    const detail = [texteAchat(a), a.fragile && 'fragile, se garde 3 jours', a.a_verifier && 'présure à vérifier sur l’étiquette', a.produits?.length > 0 && `déjà vus sans présure animale, à relire sur le paquet : ${a.produits.join(', ')}`].filter(Boolean);
    return el('li', {}, el('label', {}, case_, el('span', {}, a.nom), detail.length > 0 && el('small', {}, detail.join(' · '))));
  };
  const secours = el('textarea', { rows: 12, readonly: true, hidden: true, 'aria-label': 'Liste à copier' });
  racine.append(
    el('section', { class: 'pile' }, el('h2', { class: 'etiquette' }, `Pour ces ${plats.length} plats`),
      el('ul', { class: 'bande' }, plats.map(r => el('li', { 'data-plat': r.id }, el('a', { href: `#/recette/${r.id}` }, assiette(r, 78), r.nom))))),
    ...blocs.map(b => carte(b.nom, el('ul', { class: 'courses', 'data-bloc': b.id }, b.articles.map(article)))),
    el('p', { class: 'doux' }, 'Un plat changé, un repas noté : la liste suit.'),
    bouton('Copier la liste', async () => {
      try { await navigator.clipboard.writeText(texte()); signaler('Liste copiée.'); } catch { secours.value = texte(); secours.hidden = false; secours.select(); }
    }, { classe: 'large', 'data-action': 'copier-liste' }),
    secours);
}
