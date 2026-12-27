// Hors ligne et mises à jour. Le service worker sert la version « adoptée » ; la page ne fait adopter
// la suivante que lorsqu'aucune séance n'est en cours.

import * as base from './base.js';

const META = 'carnet-meta';
const POINTEUR = './actuelle';

export async function versionServie() {
  if (!globalThis.caches) return null;
  const r = await (await caches.open(META)).match(POINTEUR);
  return r ? r.text() : null;
}

const demander = (travailleur, message) => new Promise(ok => {
  const canal = new MessageChannel();
  canal.port1.onmessage = e => ok(e.data);
  travailleur.postMessage(message, [canal.port2]);
});

const seanceEnCours = async () => (await base.tout('seances')).some(s => !s.fin);

let enAttente = false;
export async function adopterSiPossible() {
  const travailleur = navigator.serviceWorker?.controller;
  if (!travailleur || enAttente) return;
  enAttente = true;
  try {
    const [servie, neuve] = [await versionServie(), await demander(travailleur, 'version')];
    if (!servie || servie === neuve || document.body.classList.contains('plein') || await seanceEnCours()) return;
    await demander(travailleur, 'adopter');
    location.reload();
  } finally { enAttente = false; }
}

export function installer() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', adopterSiPossible);
  addEventListener('hashchange', adopterSiPossible);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then(r => { r.update().catch(() => {}); return adopterSiPossible(); })
    .catch(e => console.warn(`Pas de mode hors ligne : ${e.message}`));
}
