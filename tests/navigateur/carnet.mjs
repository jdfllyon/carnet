// L'app ouverte dans Chrome sur des données choisies, avec une horloge que l'essai peut avancer.

import { fileURLToPath } from 'node:url';
import { lancer } from './pilote.mjs';
import { faireCindy, faireMuscu, faireRameur } from '../exemples/journal.js';
import { ajouterJours, jourLocal } from '../../moteur/dates.js';
import { construireCindy } from '../../moteur/cindy.js';
import { enregistrer, rejouer } from '../../moteur/etat.js';
import { proposer } from '../../moteur/file.js';
import { construireMuscu } from '../../moteur/muscu.js';

export const AUJOURDHUI = jourLocal();
const questionnaire = jour => ({ id: 'q', jour, heure: '07:00:00', type: 'questionnaire', resultat: 'non' });

/** Un passé sans surprise : chaque jour depuis `jours` jours, la séance proposée est faite en entier. */
export function passe(contenu, jours, { materiel = {}, evenements = [], jusqua = 1 } = {}) {
  const debut = ajouterJours(AUJOURDHUI, -jours), evts = [questionnaire(debut), ...evenements], seances = [];
  let e = rejouer(contenu, { evenements: evts }, debut);
  for (let n = 0; n <= jours - jusqua; n++) {
    const jour = ajouterJours(debut, n);
    e = rejouer(contenu, { seances, evenements: evts }, jour);
    const { semaine, choix } = proposer(contenu, e, jour, { materiel });
    if (!choix.place) continue;
    const groupes = Object.fromEntries(e.groupes.map(g => [g, semaine.numero <= 4 && semaine.mode === 'programme' ? 'finies_tot' : 'legeres']));
    let s;
    if (choix.genre === 'muscu') {
      const m = construireMuscu(contenu, e, { semaine, jour, materiel, modele: choix.modele, courbatures: groupes, tests: false });
      const tests = choix.tests.length ? { tests: { gainage_creux_s: 30, ...(choix.tests.length > 1 ? { pompes_sol: 12 } : {}) } } : {};
      s = faireMuscu(jour, m, { courbatures: groupes, materiel, ...tests });
    } else if (choix.genre === 'cindy') s = faireCindy(jour, construireCindy(contenu, e, { semaine, jour, materiel, courbatures: groupes }), { courbatures: groupes });
    else s = faireRameur(jour, choix);
    seances.push({ ...s, id: `passe-${n}` });
    e = enregistrer(contenu, e, s);
  }
  return { seances, evenements: evts };
}
export const neuf = () => ({ seances: [], evenements: [questionnaire(AUJOURDHUI)] });

export async function ouvrirCarnet(paquet, journal = neuf(), { reglages = {}, racine = fileURLToPath(new URL('../../', import.meta.url)) } = {}) {
  const nav = await lancer({ racine });
  let decalage = 0;
  const regler = () => nav.evaluer(d => {
    const vrai = Date.now.bind(Date);
    window.decalage = d;
    Date.now = () => vrai() + window.decalage;
    window.erreurs = [];
    addEventListener('error', e => erreurs.push(e.message));
    addEventListener('unhandledrejection', e => erreurs.push(String(e.reason)));
    addEventListener('securitypolicyviolation', e => erreurs.push(`règle de sécurité : ${e.violatedDirective} ${e.blockedURI}`));
  }, decalage);
  const visible = async s => {
    const n = JSON.stringify(s);
    try { await nav.attendre(`!!document.querySelector(${n}) && !document.querySelector(${n}).disabled`); } catch {
      // dire ce que l'on voyait à la place
      const vu = await nav.evaluer(() => ({ adresse: location.hash, ecran: document.body.innerText.slice(0, 700), erreurs: window.erreurs }));
      throw new Error(`« ${s} » n’est pas venu : ${JSON.stringify(vu, null, 1)}`);
    }
  };
  const outils = {
    nav, visible,
    /** Avance l'horloge de la page, sans attendre. */
    avancer: async s => { decalage += s * 1000; await nav.evaluer(d => { window.decalage = d; }, decalage); },
    /** Attend l'élément, puis le touche. */
    toucher: async s => { await visible(s); await nav.cliquer(s); },
    action: a => outils.toucher(`[data-action="${a}"]`),
    texte: () => nav.evaluer(() => document.querySelector('#ecran').innerText),
    table: nom => nav.evaluer(async n => (await import('/modules/base.js')).tout(n), nom),
    erreurs: () => nav.evaluer(() => [...window.erreurs, document.querySelector('#avis').innerText].filter(Boolean)),
    /** Donne un fichier à un champ de type « file ». */
    fournir: async (selecteur, contenu) => {
      await visible(selecteur);
      await nav.evaluer((s, texte) => {
        const champ = document.querySelector(s), t = new DataTransfer();
        t.items.add(new File([texte], 'fichier.json', { type: 'application/json' }));
        champ.files = t.files;
        champ.dispatchEvent(new Event('change', { bubbles: true }));
      }, selecteur, contenu);
    },
    aller: async chemin => { await nav.evaluer(c => { location.hash = c; }, `#/${chemin}`); },
    tuer: async () => { await nav.tuer(); await regler(); await visible('#ecran .ecran'); },
    rouvrir: async () => { await nav.ouvrir('index.html'); await regler(); await visible('#ecran .ecran'); },
    remplir: async (p, j, r = {}) => {
      await nav.ouvrir('tests/navigateur/vide.html');
      await nav.evaluer(async (contenu, donnees, valeurs) => {
        const base = await import('/modules/base.js'), { importerContenu } = await import('/modules/contenu.js');
        for (const t of ['seances', 'evenements', 'journees', 'reglages']) for (const x of await base.tout(t)) await base.supprimer(t, x.id);
        await importerContenu(contenu);
        for (const t of ['seances', 'evenements']) for (const x of donnees[t]) await base.ecrire(t, x);
        // les explications et le guide ont leurs propres essais ; ailleurs, ils allongeraient chaque parcours
        for (const [cle, v] of Object.entries({ explications: 'jamais', guide_vu: true, ...valeurs })) await base.regler(cle, v);
      }, p, j, r);
      await outils.rouvrir();
    },
  };
  await outils.remplir(paquet, journal, reglages);
  return outils;
}

/** Va au bout d'une muscu commencée ; `tenir` : secondes de chaque tenue. Rend la suite des écrans vus. */
export async function jouerMuscu(o, { tenir = 25, jusqua = () => false } = {}) {
  const vus = [];
  for (let i = 0; i < 120; i++) {
    const etat = await o.nav.attendre(() => {
      const voir = s => document.querySelector(s);
      for (const a of ['fini', 'echauffement-fini', 'tests', 'niveaux-vus', 'test-fini', 'serie-faite', 'tenir', 'lacher']) if (voir(`[data-action="${a}"]`)) return a;
      return voir('[aria-label="Réserve"]') ? 'reserve' : null;
    });
    vus.push(etat);
    if (etat === 'fini' || jusqua(vus)) return vus;
    const marque = `m${i}`;
    await o.nav.evaluer(m => { document.querySelector('#ecran .seance').dataset.marque = m; }, marque);
    if (etat === 'reserve') await o.nav.cliquer('[data-valeur="prevu"]');
    else {
      if (etat === 'test-fini') for (let n = 0; n < 12; n++) await o.nav.cliquer('.compteur.geant .plus');
      if (etat === 'lacher') await o.avancer(5 + tenir);
      await o.nav.cliquer(`[data-action="${etat}"]`);
    }
    await o.nav.attendre(`document.querySelector('#ecran .seance')?.dataset.marque !== '${marque}'`);
  }
  throw new Error(`muscu sans fin : ${vus.join(' ')}`);
}

/** Écoute ce qui sort vraiment de l'app : note l'instant de chaque début de son. */
export const ecouter = nav => nav.evaluer(() => {
  window.sons = [];
  const brancher = AudioNode.prototype.connect;
  let oreille = null;
  AudioNode.prototype.connect = function (cible, ...reste) {
    if (cible instanceof AudioDestinationNode) {
      if (!oreille) {
        oreille = this.context.createAnalyser();
        oreille.fftSize = 256;
        const bloc = new Float32Array(256);
        let fort = false;
        setInterval(() => {
          oreille.getFloatTimeDomainData(bloc);
          const present = bloc.some(x => Math.abs(x) > 0.05);
          if (present && !fort) window.sons.push(Date.now());
          fort = present;
        }, 5);
      }
      brancher.call(this, oreille);
    }
    return brancher.call(this, cible, ...reste);
  };
});
