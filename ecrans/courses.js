// La liste de courses d'une semaine, en trois blocs, à cocher sans réseau.

import { bouton, carte, choix, el } from '../modules/elements.js';
import * as base from '../modules/base.js';
import { situationRepas } from '../modules/table.js';
import { ajouterJours, ecrireJour, rangDansSemaine } from '../moteur/dates.js';
import { listeCourses } from '../moteur/courses.js';
import { choixAAcheter } from '../modules/table.js';
import { semaineRepas } from '../moteur/repas.js';
import { grammes, milliers } from './repas-commun.js';

const texteAchat = a => (a.paquets ? `${a.paquets} paquet${a.paquets > 1 ? 's' : ''}, ${grammes(a.achat_g)}` : a.pieces ? `${milliers(a.pieces)} pièce${a.pieces > 1 ? 's' : ''}` : grammes(a.achat_g));

export default async function courses({ racine, aller, signaler, suite: [demande], rafraichir }) {
  const s = await situationRepas();
  if (!s) return void aller('repas');
  const c = s.contenu;
  // en fin de semaine, les courses sont celles de la semaine suivante
  const defaut = rangDansSemaine(s.jour) >= 5 ? 'prochaine' : 'cette';
  const quand = ['cette', 'prochaine'].includes(demande) ? demande : defaut;
  const semaine = semaineRepas(c, ajouterJours(s.jour, quand === 'prochaine' ? 7 : 0));
  const blocs = listeCourses(c, semaine, s.stock.filter(p => p.limite >= s.jour), s.placard, { besoins: s.besoins, reglages: s.moteur });
  const coches = new Set((await base.tout('courses')).filter(x => x.coche).map(x => x.id));
  const cle = a => `${semaine.lundi}_${a.aliment}`;
  // les plats choisis à la main, hors du plan de la semaine
  const plus = choixAAcheter(s, semaine.lundi).filter(a => !blocs.some(b => b.articles.some(x => x.aliment === a.aliment)));
  if (plus.length) blocs.unshift({ id: 'choix', nom: 'Pour tes plats choisis', articles: plus.map(a => ({ aliment: a.aliment, nom: c.aliments[a.aliment].nom, achat_g: a.g, produits: [] })) });
  const texte = () => blocs.filter(b => b.articles.length).map(b => `${b.nom}\n${b.articles.map(a => `- ${a.nom} : ${texteAchat(a)}${a.a_verifier ? ' (présure à vérifier)' : ''}`).join('\n')}`).join('\n\n');

  const secours = el('textarea', { rows: 12, readonly: true, hidden: true, 'aria-label': 'Liste à copier' });
  racine.append(
    el('header', { class: 'entete' }, bouton('Retour', () => aller('repas'), { classe: 'lien' }), el('h1', {}, 'Courses'),
      el('p', { class: 'doux' }, `Semaine du ${ecrireJour(semaine.lundi).replace(/^\S+ /, '')}.`)),
    choix('Semaine', [['cette', 'Cette semaine'], ['prochaine', 'La prochaine']], quand, v => aller(`courses/${v}`)),
    ...blocs.filter(b => b.articles.length).map(b => carte(b.nom, el('ul', { class: 'courses', 'data-bloc': b.id }, b.articles.map(a => {
      const case_ = el('input', { type: 'checkbox', checked: coches.has(cle(a)), 'data-article': a.aliment });
      case_.addEventListener('change', () => base.ecrire('courses', { id: cle(a), coche: case_.checked }).catch(e => signaler(`Pas enregistré : ${e.message}`)));
      return el('li', {}, el('label', {}, case_, el('span', {}, a.nom), el('small', {}, texteAchat(a), a.a_verifier && ' · présure à vérifier sur l’étiquette', a.produits.length > 0 && ` ; déjà vus sans présure animale, à relire sur le paquet : ${a.produits.join(', ')}`)));
    })))),
    bouton('Copier la liste', async () => {
      try { await navigator.clipboard.writeText(texte()); signaler('Liste copiée.'); } catch { secours.value = texte(); secours.hidden = false; secours.select(); }
    }, { classe: 'large', 'data-action': 'copier-liste' }),
    secours);
}
