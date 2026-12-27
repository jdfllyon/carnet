// Bips et vibrations. Les bips sont posés d'avance sur l'horloge audio, qui ne dépend pas des ralentissements de la page.
// Il n'y a qu'un programme à la fois : le poser à nouveau remplace le précédent.

const SONS = {   // [fréquence, départ en s, durée en s]
  tic: [[660, 0, 0.07]],
  bip: [[880, 0, 0.22]],
  double: [[988, 0, 0.16], [988, 0.24, 0.16]],
  vite: [[880, 0, 0.12], [1175, 0.15, 0.3]],
  lent: [[880, 0, 0.12], [587, 0.15, 0.3]],
  fin: [[784, 0, 0.18], [988, 0.22, 0.18], [1175, 0.44, 0.5]],
};
const VIBRATIONS = { tic: [40], bip: [250], double: [180, 100, 180], vite: [120, 60, 250], lent: [350], fin: [200, 100, 200, 100, 400] };

let audio = null, demandes = [], notes = [], minuteries = [];

/** À appeler pendant un toucher : le navigateur n'accepte le son qu'à cette condition. */
export function debloquer() {
  if (!audio) {
    audio = new AudioContext({ latencyHint: 'interactive' });
    audio.addEventListener('statechange', () => { if (audio.state === 'running') poser(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reveiller(); });
  }
  reveiller();
}

function reveiller() {
  if (!audio) return;
  if (audio.state === 'running') poser();
  else audio.resume().catch(() => {});
}

function retirer() {
  for (const n of notes) { n.onended = null; try { n.stop(); } catch { /* jamais partie */ } n.disconnect(); }
  minuteries.forEach(clearTimeout);
  notes = []; minuteries = [];
}

function jouer(son, quand) {
  for (const [frequence, decalage, duree] of SONS[son]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = quand + decalage;
    o.type = 'triangle';
    o.frequency.value = frequence;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9, t + 0.01);
    g.gain.setValueAtTime(0.9, t + duree - 0.03);
    g.gain.linearRampToValueAtTime(0, t + duree);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + duree);
    o.onended = () => { g.disconnect(); notes = notes.filter(n => n !== o); };
    notes.push(o);
  }
}

function poser() {
  retirer();
  const maintenant = Date.now();
  for (const { a, son } of demandes) {
    const dans = a - maintenant;
    if (dans < -100) continue;
    if (audio?.state === 'running') jouer(son, audio.currentTime + Math.max(0, dans) / 1000);
    minuteries.push(setTimeout(() => navigator.vibrate?.(VIBRATIONS[son]), Math.max(0, dans)));
  }
}

/** liste : [{a: instant en ms, son}]. */
export function programmer(liste) {
  if (JSON.stringify(liste) === JSON.stringify(demandes)) return;
  demandes = liste;
  poser();
}
export const taire = () => programmer([]);

export function dire(texte) {
  if (!globalThis.speechSynthesis) return;
  const m = new SpeechSynthesisUtterance(texte);
  m.lang = 'fr-FR';
  speechSynthesis.cancel();
  speechSynthesis.speak(m);
}
