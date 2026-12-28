// Chrome sans fenêtre, piloté par son protocole (CDP) sur le WebSocket de Node. Sert aux essais seulement.
// Il sert `racine` sur 127.0.0.1, imite un téléphone, travaille dans un profil temporaire
// et ne ferme que le Chrome qu'il a lui-même lancé.

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const chromePresent = () => existsSync(CHROME);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webm': 'video/webm', '.woff2': 'font/woff2',
};

const dormir = ms => new Promise(r => setTimeout(r, ms));

async function servir(racine) {
  const base = resolve(racine);
  const serveur = createServer(async (demande, reponse) => {
    let chemin = decodeURIComponent(new URL(demande.url, 'http://x').pathname);
    if (chemin.endsWith('/')) chemin += 'index.html';
    const fichier = join(base, chemin);
    try {
      if (!fichier.startsWith(base + sep)) throw new Error('hors racine');
      const corps = await readFile(fichier);
      reponse.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      reponse.end(corps);
    } catch {
      reponse.writeHead(404);
      reponse.end();
    }
  });
  await new Promise(r => serveur.listen(0, '127.0.0.1', r));
  return serveur;
}

/** Liaison CDP avec un onglet. */
async function brancher(adresse) {
  const prise = new WebSocket(adresse);
  await new Promise((ok, non) => { prise.onopen = ok; prise.onerror = () => non(new Error('CDP injoignable')); });
  const attentes = new Map();
  const ecoutes = new Map();
  let suivant = 0;
  prise.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const a = attentes.get(m.id);
      attentes.delete(m.id);
      if (m.error) a?.non(new Error(m.error.message));
      else a?.ok(m.result);
    } else for (const f of ecoutes.get(m.method) ?? []) f(m.params);
  };
  prise.onclose = () => { for (const a of attentes.values()) a.non(new Error('Chrome fermé')); attentes.clear(); };
  const envoyer = (method, params = {}) => new Promise((ok, non) => {
    if (prise.readyState !== WebSocket.OPEN) return non(new Error('Chrome fermé'));
    attentes.set(++suivant, { ok, non });
    prise.send(JSON.stringify({ id: suivant, method, params }));
  });
  /** Le prochain événement de ce nom ; au-delà de 20 s, une erreur plutôt qu'une attente sans fin. */
  const prochain = method => new Promise((ok, non) => {
    const liste = ecoutes.get(method) ?? ecoutes.set(method, []).get(method);
    const oublier = () => { clearTimeout(trop); liste.splice(liste.indexOf(f), 1); };
    const f = p => { oublier(); ok(p); };
    const trop = setTimeout(() => { oublier(); non(new Error(`${method} n’est pas venu`)); }, 20000);
    liste.push(f);
  });
  return { envoyer, prochain, fermer: () => prise.close() };
}

export async function lancer({ racine }) {
  const serveur = await servir(racine);
  const origine = `http://127.0.0.1:${serveur.address().port}/`;
  const profil = await mkdtemp(join(tmpdir(), 'carnet-chrome-'));
  let processus, cdp, adresseCourante = null;

  async function demarrer() {
    const fichierPort = join(profil, 'DevToolsActivePort');
    await rm(fichierPort, { force: true });
    processus = spawn(CHROME, [
      '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', 'about:blank',
    ], { stdio: 'ignore' });
    let port;
    for (let i = 0; i < 200 && !port; i++) {
      await dormir(50);
      port = (await readFile(fichierPort, 'utf8').catch(() => '')).split('\n')[0];
    }
    if (!port) throw new Error('Chrome ne répond pas');
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(c => c.type === 'page');
      if (!page) await dormir(50);
    }
    cdp = await brancher(page.webSocketDebuggerUrl);
    await cdp.envoyer('Page.enable');
    await cdp.envoyer('Network.enable');
    await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
    await cdp.envoyer('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }

  async function naviguer(methode, params) {
    const charge = cdp.prochain('Page.loadEventFired');
    const r = await cdp.envoyer(methode, params);
    if (r.errorText) throw new Error(r.errorText);
    await charge;
  }

  async function ouvrir(chemin = '') {
    adresseCourante = new URL(chemin, origine).href;
    await naviguer('Page.navigate', { url: adresseCourante });
  }

  async function evaluer(fonction, ...args) {
    const expression = typeof fonction === 'function'
      ? `(${fonction})(...${JSON.stringify(args)})`
      : fonction;
    const { result, exceptionDetails } = await cdp.envoyer('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  async function attendre(fonction, { delai = 5000 } = {}) {
    const fin = Date.now() + delai;
    for (;;) {
      const valeur = await evaluer(fonction);
      if (valeur) return valeur;
      if (Date.now() > fin) throw new Error(`attente dépassée : ${fonction}`);
      await dormir(50);
    }
  }

  /** Touche le centre du premier élément visible qui répond au sélecteur. */
  async function cliquer(selecteur) {
    const point = await evaluer(async s => {
      await document.fonts.ready;
      const placer = () => {
        const e = document.querySelector(s);
        e?.scrollIntoView({ block: 'center' });
        return e?.getBoundingClientRect();
      };
      // attendre que l'élément soit posé : l'écran peut se redessiner entre-temps
      let r = placer();
      for (let i = 0; i < 25; i++) {
        await new Promise(f => setTimeout(f, 20));
        const suivant = placer(), stable = r?.width && suivant?.x === r.x && suivant.y === r.y;
        r = suivant;
        if (stable) break;
      }
      if (!r) return null;
      return r.width && r.height ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, selecteur);
    if (!point) throw new Error(`rien à toucher : ${selecteur}`);
    await cdp.envoyer('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await cdp.envoyer('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  async function saisir(selecteur, texte) {
    await evaluer(s => { const e = document.querySelector(s); e.focus(); e.select(); }, selecteur);
    await cdp.envoyer('Input.insertText', { text: String(texte) });
    await evaluer(s => document.querySelector(s).dispatchEvent(new Event('change', { bubbles: true })), selecteur);
  }

  /** `entier` : toute la page, pas seulement ce qui tient à l'écran. */
  async function capturer(fichier, { entier = false } = {}) {
    const clip = entier ? await evaluer(() => ({ x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight, scale: 1 })) : undefined;
    const { data } = await cdp.envoyer('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: entier });
    await writeFile(fichier, Buffer.from(data, 'base64'));
  }

  /** 'light' ou 'dark'. */
  const theme = valeur => cdp.envoyer('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: valeur }] });

  const horsLigne = actif => cdp.envoyer('Network.emulateNetworkConditions',
    { offline: actif, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  const recharger = () => naviguer('Page.reload', {});

  /** Arrêt brutal de Chrome et de ses processus, comme une app tuée par le téléphone. */
  async function abattre() {
    if (processus.exitCode !== null) return;
    const parti = new Promise(r => processus.once('exit', r));
    // taskkill échoue parfois, et laisse Chrome ouvert, si un sous-processus finit en même temps : insister jusqu'à l'arrêt
    const frapper = () => {
      if (process.platform !== 'win32') return processus.kill('SIGKILL');
      try { execFileSync('taskkill', ['/pid', String(processus.pid), '/t', '/f'], { stdio: 'ignore' }); } catch { /* au prochain essai */ }
    };
    frapper();
    const insister = setInterval(frapper, 500);
    let trop;
    const limite = new Promise((_, non) => { trop = setTimeout(() => non(new Error('Chrome ne s’arrête pas')), 5000); });
    await Promise.race([parti, limite]).finally(() => { clearInterval(insister); clearTimeout(trop); });
  }

  async function tuer() {
    cdp.fermer();
    await abattre();
    await dormir(300);
    await demarrer();
    if (adresseCourante) await ouvrir(adresseCourante);
  }

  async function fermer() {
    const parti = new Promise(r => processus.exitCode !== null ? r() : processus.once('exit', r));
    cdp.envoyer('Browser.close').catch(() => {});
    const trop = setTimeout(() => abattre().catch(() => {}), 3000);
    await parti;
    clearTimeout(trop);
    serveur.closeAllConnections();
    serveur.close();
    await rm(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }

  /** Coupe le serveur pour de bon : plus rien ne peut venir du réseau. */
  function couper() {
    serveur.closeAllConnections();
    serveur.close();
  }

  await demarrer();
  return { couper, ouvrir, evaluer, attendre, cliquer, saisir, capturer, theme, horsLigne, recharger, tuer, fermer };
}
