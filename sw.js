// Tout est gardé sur le téléphone. Chaque version a son cache ; la page choisit quand en changer.

const VERSION = '8c59f52c05';
const FICHIERS = ["./","appli.js","biblio/dexie.min.mjs","ecrans/annee.js","ecrans/aujourdhui.js","ecrans/avant.js","ecrans/bibliotheque.js","ecrans/changer.js","ecrans/charge.js","ecrans/commun.js","ecrans/courses.js","ecrans/demain.js","ecrans/douleur.js","ecrans/exercices.js","ecrans/historique.js","ecrans/libre.js","ecrans/materiel.js","ecrans/menu.js","ecrans/placard.js","ecrans/premier.js","ecrans/questions.js","ecrans/recette.js","ecrans/recettes.js","ecrans/refaire-questionnaire.js","ecrans/reglages-repas.js","ecrans/reglages.js","ecrans/repas-commun.js","ecrans/repas.js","ecrans/seance-cindy.js","ecrans/seance-muscu.js","ecrans/seance-rameur.js","ecrans/seance.js","ecrans/seances.js","ecrans/securite.js","ecrans/skiff.js","ecrans/stock.js","ecrans/suivi.js","icones/icone-192.png","icones/icone-512.png","icones/icone-masquable-512.png","index.html","manifest.webmanifest","modules/alarme.js","modules/base.js","modules/carnet.js","modules/contenu.js","modules/copie.js","modules/ecran.js","modules/elements.js","modules/fichiers.js","modules/github.js","modules/graphe.js","modules/maj.js","modules/skiff.js","modules/suivi.js","modules/table.js","moteur/cindy.js","moteur/courses.js","moteur/dates.js","moteur/deroule.js","moteur/energie.js","moteur/etat.js","moteur/file.js","moteur/horloge.js","moteur/muscu.js","moteur/objectif.js","moteur/programme.js","moteur/progression.js","moteur/rameur.js","moteur/repas.js","moteur/saisie.js","moteur/series.js","moteur/skiff.js","moteur/stock.js","moteur/suivi.js","moteur/tendances.js","polices/fraunces.woff2","polices/inter.woff2","style.css"];
const META = 'carnet-meta';
const POINTEUR = './actuelle';
const cacheDe = version => `carnet-${version}`;

const pointeur = async () => {
  const r = await (await caches.open(META)).match(POINTEUR);
  return r ? r.text() : null;
};
const pointer = async version => (await caches.open(META)).put(POINTEUR, new Response(version));

async function installer() {
  const cache = await caches.open(cacheDe(VERSION));
  await cache.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })));
  if (!await pointeur()) await pointer(VERSION);
  await self.skipWaiting();
}

// L'adresse github.io est commune à tous les sites du compte : seuls les caches de Carnet s'effacent.
async function adopter() {
  await pointer(VERSION);
  for (const nom of await caches.keys()) if (nom.startsWith('carnet-') && nom !== META && nom !== cacheDe(VERSION)) await caches.delete(nom);
}

async function servir(demande) {
  const cache = await caches.open(cacheDe(await pointeur() ?? VERSION));
  const garde = await cache.match(demande, { ignoreSearch: true })
    ?? (demande.mode === 'navigate' ? await cache.match('./index.html') : undefined);
  return garde ?? fetch(demande);
}

self.addEventListener('install', e => e.waitUntil(installer()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => {
  const repondre = v => e.ports[0]?.postMessage(v);
  if (e.data === 'version') repondre(VERSION);
  if (e.data === 'adopter') e.waitUntil(adopter().then(() => repondre(true)));
});
self.addEventListener('fetch', e => {
  const adresse = new URL(e.request.url);
  // Les autres serveurs (la copie sur GitHub) ne passent pas par le cache.
  if (e.request.method === 'GET' && adresse.href.startsWith(self.registration.scope)) e.respondWith(servir(e.request));
});
