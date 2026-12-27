import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contenu } from './exemples/contenu.js';
import { enregistrer, etatInitial } from '../moteur/etat.js';
import { construireCindy } from '../moteur/cindy.js';

const JOUR = '2027-06-10';
const semaine = numero => ({ mode: 'cindy', numero, ouverte: JOUR, places: [] });
function etat({ exercices = {}, ...reste } = {}) {
  const e = { ...etatInitial(), mode: 'cindy', derniereMuscu: '2027-06-08', ...reste };
  for (const [ex, x] of Object.entries(exercices)) e.exercices[ex] = { position: 0, fait: 1, bloque: false, ...x };
  return e;
}
const construire = (numero, e = etat(), options = {}) => construireCindy(contenu, e, { semaine: semaine(numero), jour: JOUR, ...options });
const mouvement = (c, ex) => c.mouvements.find(m => m.ex === ex);

test('durée et tours visés par semaine', () => {
  assert.deepEqual([1, 3, 5, 8].map(n => { const c = construire(n); return [c.duree_s, c.tours]; }),
    [[600, [4, 5]], [900, [6, 8]], [900, [7, 9]], [1200, [8, 10]]]);
  assert.deepEqual([construire(1).reserve, construire(1).echauffement_s, construire(1).attente], [2, 300, false]);
});

describe('pompes', () => {
  // positions : 0 à 2 au niveau 1, 3 au sol, 4 poignées, 5 élastique
  const position = (numero, p) => mouvement(construire(numero, etat({ exercices: { pompes: { position: p } } })), 'pompes').position;
  test('semaines 1 et 2 : une étape sous la plus facile entre le niveau du moment et le sol', () => {
    assert.deepEqual([0, 2, 3, 5].map(p => position(1, p)), [0, 1, 2, 2]);
  });
  test('ensuite : le niveau du moment, sans dépasser le sol', () => {
    for (const n of [3, 5]) assert.deepEqual([2, 3, 5].map(p => position(n, p)), [2, 3, 3]);
  });
});

test('tirage à l’élastique, au sac à dos ou à la barre', () => {
  const tirage = materiel => construire(1, etat(), { materiel }).mouvements[0];
  assert.equal(tirage({ elastiques: false }).ex, 'rowing_un_bras');
  assert.deepEqual([tirage({}).ex, tirage({}).reps], ['rowing_assis', 8]);
  assert.deepEqual([tirage({ barre: true }).ex, tirage({ barre: true }).reps], ['tractions', 5]);
  assert.deepEqual([tirage({ elastique_tour_de_pied: false }).ex, tirage({ elastique_tour_de_pied: false }).nom], ['rowing_un_bras', 'Rowing à un bras']);
});
test('un exercice bloqué n’est pas proposé', () => {
  assert.deepEqual(construire(1, etat({ exercices: { pompes: { bloque: true } } })).mouvements.map(m => m.nom), ['Tirages', 'Squats']);
});

describe('réductions et attente', () => {
  test('courbatures gênantes ou 8 à 14 jours d’arrêt : moitié du temps, aux 5 min supérieures', () => {
    const genees = n => construire(n, etat(), { courbatures: { dos: 'genantes' } });
    assert.deepEqual([1, 3, 7].map(n => genees(n).duree_s), [300, 600, 600]);
    assert.deepEqual(genees(3).tours, [4, 5]);
    assert.equal(construire(7, etat({ derniereMuscu: '2027-06-01' })).duree_s, 600);
    assert.equal(construire(7, etat({ derniereMuscu: '2027-06-03' })).duree_s, 1200);
  });
  test('fortes, encore là ou gênantes depuis plus de 7 jours : attendre', () => {
    assert.equal(construire(1, etat(), { courbatures: { dos: 'fortes' } }).attente, true);
    assert.equal(construire(1, etat(), { courbatures: { dos: 'encore' } }).attente, true);
    const longues = construire(1, etat({ derniereMuscu: '2027-06-01' }), { courbatures: { dos: 'genantes' } });
    assert.deepEqual([longues.attente, longues.consulter], [true, ['dos']]);
  });
  test('sans le temps de l’échauffement et de la séance : rien', () => {
    assert.equal(construire(1, etat(), { minutes: 14 }), null);
    assert.equal(construire(1, etat(), { minutes: 15 }).duree_s, 600);
  });
});

describe('douleurs pendant Cindy', () => {
  const cindy = reste => ({ id: 'c', jour: JOUR, heure: '18:00:00', fin: 'x', genre: 'cindy', place: 'cindy', prevue_s: 600, faite_s: 600, tours: 4, ...reste });
  test('l’exercice douloureux est retenu, puis bloqué s’il fait mal à nouveau', () => {
    const e = enregistrer(contenu, etat(), cindy({ douleurs: ['pompes'] }));
    assert.equal(e.exercices.pompes.douleur, JOUR);
    const f = enregistrer(contenu, e, cindy({ id: 'd', jour: '2027-06-12', reponses_douleur: { pompes: 'presente' } }));
    assert.equal(f.exercices.pompes.bloque, true);
  });
  test('pompes contre un mur, ou exercice retiré une semaine', () => {
    assert.equal(mouvement(construire(1, etat({ exercices: { pompes: { mur: true } } })), 'pompes').texte, 'contre un mur');
    assert.equal(mouvement(construire(1, etat({ exercices: { rowing_assis: { retire: '2027-06-15' } } })), 'rowing_assis'), undefined);
  });
});
