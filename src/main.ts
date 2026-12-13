import './style/main.css';
import { GameApp } from './app/GameApp';

const bootStatus = document.getElementById('boot-status');
const bootScreen = document.getElementById('boot-screen');
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud');

function fail(message: string): void {
  if (bootStatus) bootStatus.textContent = message;
  if (bootScreen) bootScreen.classList.remove('hidden');
}

async function boot(): Promise<void> {
  if (!canvas || !hudRoot) {
    fail('Structure HTML manquante.');
    return;
  }
  if (!canvas.getContext('webgl2') && !canvas.getContext('webgl')) {
    fail("WebGL indisponible sur cet appareil.");
    return;
  }

  let app: GameApp;
  try {
    app = new GameApp(canvas, hudRoot);
  } catch (err) {
    console.error(err);
    fail('Erreur au démarrage du moteur 3D.');
    return;
  }
  app.start();

  // Redimensionnement (rotation d'écran, fuite de barre Safari…)
  window.addEventListener('resize', () => app.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => app.resize(), 250));

  // Mise en arrière-plan : on arrête tout (batterie/chaleur + règle docs/02 §5).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) app.stop();
    else app.start();
  });

  // PWA : enregistrement du service worker (build de production uniquement).
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // Mise à jour au retour au premier plan (iOS ne l'applique pas tout seul).
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => undefined);
      });
      // Le SW ne voit pas les ressources de la1re page : on lui demande de les
      // pré-cacher pour garantir le2e lancement 100 % offline.
      navigator.serviceWorker.ready.then(() => {
        const urls = new Set<string>();
        for (const s of document.scripts) if (s.src) urls.add(s.src);
        for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
          const href = (l as HTMLLinkElement).href;
          if (href) urls.add(href);
        }
        for (const entry of performance.getEntriesByType('resource')) {
          const name = (entry as PerformanceResourceTiming).name;
          if (name.startsWith(location.origin)) urls.add(name);
        }
        navigator.serviceWorker.controller?.postMessage({
          type: 'precache',
          urls: [...urls],
        });
      });
    } catch (err) {
      console.warn('Service worker non enregistré :', err);
    }
  }

  // Demande de stockage persistant (protection contre l'éviction iOS).
  navigator.storage?.persist?.().catch(() => undefined);

  if (bootStatus) bootStatus.textContent = 'Prêt';
  if (bootScreen) {
    bootScreen.classList.add('hidden');
    setTimeout(() => bootScreen.remove(), 500);
  }

  // Aide première visite (une seule fois) : les gestes du jeu.
  try {
    if (!localStorage.getItem('sim.hint.v1')) {
      localStorage.setItem('sim.hint.v1', '1');
      setTimeout(() => {
        app.showToast('Touchez le sol pour déplacer votre Sim · glissez pour la caméra', 6000);
      }, 1400);
    }
  } catch {
    // stockage indisponible : on n'affiche simplement pas l'aide
  }
}

boot().catch((err) => {
  console.error(err);
  fail('Erreur de démarrage inattendue.');
});
