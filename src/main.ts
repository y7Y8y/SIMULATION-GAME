import './style/main.css';
import { GameApp } from './app/GameApp';
import { loadAutosave, clearAutosave } from './save/db';
import { deserializeState } from './sim/serialize';
import type { GameState } from './sim/state';

const bootStatus = document.getElementById('boot-status');
const bootScreen = document.getElementById('boot-screen');

function fail(message: string): void {
  if (bootStatus) bootStatus.textContent = message;
  if (bootScreen) bootScreen.classList.remove('hidden');
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud');
  if (!canvas || !hudRoot) {
    fail('Structure HTML manquante.');
    return;
  }

  // Galerie de visages (test étape4a) : /?faces — pas de jeu, juste la grille.
  if (location.search.includes('faces')) {
    const { renderFaceGallery } = await import('./ui/faceGallery');
    renderFaceGallery(hudRoot);
    return;
  }
  if (!canvas.getContext('webgl2') && !canvas.getContext('webgl')) {
    fail('WebGL indisponible sur cet appareil.');
    return;
  }

  // Réclamer le quota maximal de stockage (Safari iOS : nécessaire pour que
  // l'IndexedDB survive longtemps sur un PWA installé).
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* best-effort */
  }

  // Restaurer l'autosave si elle existe (et est exploitable)
  let restored: GameState | null = null;
  try {
    const json = await loadAutosave();
    if (json !== null) {
      restored = deserializeState(json);
      if (!restored) await clearAutosave(); // corrompu / version incompatible
    }
  } catch (err) {
    console.warn('restauration impossible', err);
  }

  let app: GameApp;
  try {
    app = new GameApp(canvas, hudRoot, restored);
  } catch (err) {
    console.error(err);
    fail('Erreur au démarrage du moteur 3D.');
    return;
  }
  app.start();

  // Redimensionnement (rotation d'écran, fuite de barre Safari…)
  window.addEventListener('resize', () => app.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => app.resize(), 250));

  // Mise en arrière-plan : sauvegarde immédiate + arrêt (batterie/chaleur).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      app.saveNow();
      app.stop();
    } else {
      app.start();
    }
  });
  window.addEventListener('pagehide', () => app.saveNow());

  // PWA : enregistrement du service worker (build de production uniquement).
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // Un onglet laissé ouvert garde l'ancien build (les corrections ne
      // arrivent pas — capture joueur du 16/12). Dès qu'un NOUVEAU SW prend
      // le contrôle, on recharge UNE fois pour servir les modules frais.
      // Première visite (aucun contrôleur) : pas de rechargement.
      const swDéjàContrôlé = !!navigator.serviceWorker.controller;
      let swEnRechargement = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!swDéjàContrôlé || swEnRechargement) return;
        swEnRechargement = true;
        window.location.reload();
      });
      // Mise à jour au retour au premier plan (iOS ne l'applique pas tout seul).
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => undefined);
      });
      // Le SW ne voit pas les ressources de la 1re page : on lui demande de les
      // pré-cacher pour garantir le 2e lancement 100 % offline.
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

  if (bootStatus) bootStatus.textContent = 'Prêt';
  if (bootScreen) {
    bootScreen.classList.add('hidden');
    setTimeout(() => bootScreen.remove(), 500);
  }

  // Version chargée (une fois par version) : preuve visible que le nouveau
  // build tourne — les stats affichent aussi « · v19 ».
  try {
    if (localStorage.getItem('sim.build') !== 'v19') {
      localStorage.setItem('sim.build', 'v19');
      setTimeout(() => app.showToast('Version sim-v60 chargée', 2400), 600);
    }
  } catch {
    // stockage indisponible : rien
  }

  // Aide caméra (une seule fois) : le mapping des gestes, dans l'ordre où
  // on les utilise — aligné sur les Sims Mobile / FreePlay.
  try {
    if (!localStorage.getItem('sim.hint.camera.v2')) {
      localStorage.setItem('sim.hint.camera.v2', '1');
      setTimeout(() => {
        // Une info à la fois, une ligne à la fois (retour6v QC/UX).
        app.showToast('Glisse pour déplacer la vue', 2600);
        setTimeout(() => app.showToast('Deux doigts pour pivoter · pince pour zoomer', 2600), 3000);
        setTimeout(() => app.showToast('La cible recentre la caméra sur le Sim', 2600), 6000);
      }, 4000);
    }
  } catch {
    // stockage indisponible : on n'affiche simplement pas l'aide
  }
}

boot().catch((err) => {
  console.error(err);
  fail('Erreur de démarrage inattendue.');
});
