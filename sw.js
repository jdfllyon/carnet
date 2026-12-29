// Tout est gardé sur le téléphone. Chaque version a son cache ; la page choisit quand en changer.

const VERSION = '8e6aa918b4';
const FICHIERS = ["./","appli.js","biblio/dexie.min.mjs","ecrans/annee.js","ecrans/aujourdhui.js","ecrans/avant.js","ecrans/bibliotheque.js","ecrans/changer.js","ecrans/charge.js","ecrans/choisir-repas.js","ecrans/commun.js","ecrans/courses.js","ecrans/dehors.js","ecrans/demain.js","ecrans/douleur.js","ecrans/exercices.js","ecrans/explication.js","ecrans/expliquer.js","ecrans/guide.js","ecrans/historique.js","ecrans/libre.js","ecrans/materiel.js","ecrans/menu.js","ecrans/placard.js","ecrans/premier.js","ecrans/questions.js","ecrans/recette.js","ecrans/recettes.js","ecrans/refaire-questionnaire.js","ecrans/reglages-repas.js","ecrans/reglages.js","ecrans/repas-commun.js","ecrans/repas.js","ecrans/seance-cindy.js","ecrans/seance-muscu.js","ecrans/seance-rameur.js","ecrans/seance.js","ecrans/seances.js","ecrans/securite.js","ecrans/skiff.js","ecrans/stock.js","ecrans/suivi.js","ecrans/tuile-plat.js","icones/icone-192.png","icones/icone-512.png","icones/icone-masquable-512.png","index.html","manifest.webmanifest","modules/alarme.js","modules/assiette.js","modules/base.js","modules/carnet.js","modules/contenu.js","modules/copie.js","modules/demo.js","modules/ecran.js","modules/elements.js","modules/fichiers.js","modules/gestes.js","modules/github.js","modules/graphe.js","modules/icones.js","modules/maj.js","modules/skiff.js","modules/suivi.js","modules/table.js","moteur/choix.js","moteur/cindy.js","moteur/courses.js","moteur/dates.js","moteur/dehors.js","moteur/deroule.js","moteur/energie.js","moteur/etat.js","moteur/file.js","moteur/horloge.js","moteur/muscu.js","moteur/objectif.js","moteur/programme.js","moteur/progression.js","moteur/rameur.js","moteur/repas.js","moteur/saisie.js","moteur/series.js","moteur/skiff.js","moteur/stock.js","moteur/suivi.js","moteur/tendances.js","plats/burger.webp","plats/couscous.webp","plats/curry.webp","plats/falafel.webp","plats/galettes.webp","plats/lasagnes.webp","plats/nouilles.webp","plats/pates.webp","plats/pizza.webp","plats/salade.webp","plats/sandwich.webp","plats/sushis.webp","plats/tarte.webp","polices/fraunces.woff2","polices/inter.woff2","style.css"];
const DEMOS = {"demos/cercles-bras.webm":"bfe9136e","demos/cercles-bras.webp":"67fd3793","demos/creux-bras-corps.webm":"644b988a","demos/creux-bras-corps.webp":"efab4880","demos/creux-genoux.webm":"6782ff07","demos/creux-genoux.webp":"9aaa6c87","demos/dead-bug-sac.webm":"c5c89927","demos/dead-bug-sac.webp":"1ec1f649","demos/dead-bug.webm":"f9e666c2","demos/dead-bug.webp":"221f4ed8","demos/developpe-debout.webm":"3e4b1a44","demos/developpe-debout.webp":"eb5bfb7e","demos/developpe-incline.webm":"772232b0","demos/developpe-incline.webp":"23296f49","demos/developpe-sol.webm":"d7c44e5e","demos/developpe-sol.webp":"6194d1af","demos/ecartes-inverses.webm":"480b1492","demos/ecartes-inverses.webp":"b96c4692","demos/ecartes.webm":"e0420c19","demos/ecartes.webp":"a53176c2","demos/enroule-sac-haut.webm":"686f39cd","demos/enroule-sac-haut.webp":"92a68e3d","demos/enroule-sac.webm":"14af6a58","demos/enroule-sac.webp":"0a4095e9","demos/fente-arriere.webm":"50ab21a4","demos/fente-arriere.webp":"de05e899","demos/fente-bulgare.webm":"8675cb02","demos/fente-bulgare.webp":"a3a2eae0","demos/gainage-creux.webm":"1dcb8a17","demos/gainage-creux.webp":"4f6d65fc","demos/lateral-genoux.webm":"b4a9331d","demos/lateral-genoux.webp":"112557de","demos/lateral-jambe.webm":"50a4a1d8","demos/lateral-jambe.webp":"4683885c","demos/lateral-pieds.webm":"a1a70705","demos/lateral-pieds.webp":"453298e5","demos/planche-avancee.webm":"7f866c16","demos/planche-avancee.webp":"84d3b282","demos/planche-sac-genoux.webm":"d645307f","demos/planche-sac-genoux.webp":"7404c6fb","demos/planche-sac.webm":"1908e9c0","demos/planche-sac.webp":"5946c50f","demos/planche.webm":"0df7fc10","demos/planche.webp":"1a6e6a87","demos/pompes-chaise.webm":"8ded9a9f","demos/pompes-chaise.webp":"ce0a5fd1","demos/pompes-elastique.webm":"78fd0dcf","demos/pompes-elastique.webp":"0e649556","demos/pompes-marche.webm":"2ec113ca","demos/pompes-marche.webp":"db0fab18","demos/pompes-mur.webm":"fc94b059","demos/pompes-mur.webp":"42b39fff","demos/pompes-pieds-poignees.webm":"2c7f92d5","demos/pompes-pieds-poignees.webp":"4e83b014","demos/pompes-pieds.webm":"6a6ccba5","demos/pompes-pieds.webp":"8f4733ae","demos/pompes-plan.webm":"b03deda8","demos/pompes-plan.webp":"26467e6e","demos/pompes-poignees.webm":"639c5364","demos/pompes-poignees.webp":"e76829c4","demos/pompes-sol.webm":"004e1ac3","demos/pompes-sol.webp":"1e12b614","demos/pont-deux-pieds.webm":"f3057610","demos/pont-deux-pieds.webp":"05bf6b75","demos/pont-une-jambe.webm":"7def424a","demos/pont-une-jambe.webp":"64158864","demos/rameur.webm":"332b0645","demos/rameur.webp":"57c6187b","demos/releves-genoux.webm":"e6671014","demos/releves-genoux.webp":"80ae0b68","demos/releves-jambes.webm":"83c16f67","demos/releves-jambes.webp":"12336334","demos/releves-suspendu.webm":"774c5808","demos/releves-suspendu.webp":"fd28b874","demos/roue-repere.webm":"fe9dd7ee","demos/roue-repere.webp":"22615802","demos/roue.webm":"bc156322","demos/roue.webp":"d393a602","demos/rowing-assis.webm":"8b782370","demos/rowing-assis.webp":"28fb5899","demos/rowing-un-bras.webm":"f9b5453b","demos/rowing-un-bras.webp":"de0450b3","demos/squat.webm":"c1b50af9","demos/squat.webp":"705dc41b","demos/tractions-elastique.webm":"d0fa9de2","demos/tractions-elastique.webp":"0c8f90d6","demos/tractions.webm":"52d1056e","demos/tractions.webp":"ecc741e0"};
const META = 'carnet-meta';
const VIDEOS = 'carnet-demos';   // gardées d'une version à l'autre
const adresseDemo = f => `${f}?v=${DEMOS[f]}`;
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
  await completerDemos();
  await self.skipWaiting();
}

let enCours = null;
/** Charge les vidéos qui manquent ; celles qui échouent attendent le prochain démarrage. */
function completerDemos() {
  enCours ??= (async () => {
    const cache = await caches.open(VIDEOS), presentes = new Set((await cache.keys()).map(r => r.url));
    const manquent = Object.keys(DEMOS).filter(f => !presentes.has(new URL(adresseDemo(f), self.registration.scope).href));
    for (let i = 0; i < manquent.length; i += 4) {
      await Promise.all(manquent.slice(i, i + 4).map(async f => {
        const r = await fetch(new Request(f, { cache: 'no-cache' }));
        if (r.ok) await cache.put(adresseDemo(f), r);
      }));
    }
  })().catch(() => {}).finally(() => { enCours = null; });
  return enCours;
}

/** Une vidéo se lit par morceaux : le lecteur demande une plage, il faut la lui rendre. */
async function servirDemo(demande, fichier) {
  const cache = await caches.open(VIDEOS), cle = adresseDemo(fichier);
  let garde = await cache.match(cle);
  if (!garde) {
    garde = await fetch(new Request(fichier));
    if (garde.status !== 200) return garde;
    await cache.put(cle, garde.clone());
  }
  const plage = demande.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
  if (!plage) return garde;
  const corps = await garde.blob(), de = Number(plage[1]), a = Math.min(plage[2] ? Number(plage[2]) : Infinity, corps.size - 1);
  if (de > a) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${corps.size}` } });
  return new Response(corps.slice(de, a + 1), { status: 206, headers: { 'content-type': garde.headers.get('content-type') ?? 'video/webm', 'content-length': String(a - de + 1), 'content-range': `bytes ${de}-${a}/${corps.size}`, 'accept-ranges': 'bytes' } });
}

// L'adresse github.io est commune à tous les sites du compte : seuls les caches de Carnet s'effacent.
async function adopter() {
  await pointer(VERSION);
  for (const nom of await caches.keys()) if (nom.startsWith('carnet-') && nom !== META && nom !== VIDEOS && nom !== cacheDe(VERSION)) await caches.delete(nom);
  const cache = await caches.open(VIDEOS), utiles = new Set(Object.keys(DEMOS).map(f => new URL(adresseDemo(f), self.registration.scope).href));
  for (const r of await cache.keys()) if (!utiles.has(r.url)) await cache.delete(r);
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
  if (e.data === 'version') { repondre(VERSION); e.waitUntil(completerDemos()); }   // demandé à chaque démarrage
  if (e.data === 'adopter') e.waitUntil(adopter().then(() => repondre(true)));
});
self.addEventListener('fetch', e => {
  const adresse = new URL(e.request.url);
  // Les autres serveurs (la copie sur GitHub) ne passent pas par le cache.
  if (e.request.method !== 'GET' || !adresse.href.startsWith(self.registration.scope)) return;
  const fichier = adresse.href.slice(self.registration.scope.length).split(/[?#]/)[0];
  e.respondWith(fichier in DEMOS ? servirDemo(e.request, fichier) : servir(e.request));
});
