// Garde l'écran allumé. Le téléphone rend la main dès que l'app est cachée : la demande est refaite au retour.

export function garderAllume() {
  let verrou = null, fini = false;
  const demander = async () => {
    if (fini || document.hidden) return;
    try {
      const v = await navigator.wakeLock?.request('screen');
      if (fini) v?.release(); else verrou = v;
    } catch { /* batterie faible ou économie d'énergie : la séance continue sans */ }
  };
  document.addEventListener('visibilitychange', demander);
  demander();
  return () => {
    fini = true;
    document.removeEventListener('visibilitychange', demander);
    verrou?.release().catch(() => {});
  };
}
