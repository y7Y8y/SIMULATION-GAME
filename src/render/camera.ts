/** Caméra orbitale tactile : un doigt = rotation, pincement = zoom,
 *  deux doigts = panoramique. Amortissement pour rester fluide à30 FPS.
 *  Émet « change » à chaque mutation (le rendu suit le dirty flag). */

import * as THREE from 'three';

export class OrbitCamera {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly dom: HTMLElement;
  readonly target = new THREE.Vector3(0, 0.8, 0);

  private azimuth = Math.PI / 4;
  private polar = Math.PI / 3.2;
  private distance = 22;

  // Amortissement
  private velAzimuth = 0;
  private velPolar = 0;
  private velZoom = 0;

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinchDist = 0;
  private lastPan = { x: 0, y: 0 };
  /** Dernier doigt vu par le chemin tactile (iOS) — redondance du pointermove. */
  private lastTouch: { x: number; y: number } | null = null;
  /** true = les événements touch vivent sur cet élément → le chemin pointeur
   *  laisse le tactile faire (sinon il prend le relais : double sécurité). */
  private touchOwned = false;

  /** Cible de suivi (le Sim) : pivot/zoom « autour de lui ». */
  private focusX = 0;
  private focusZ = 0;
  private hasFocus = false;
  /** Suivi actif — coupé dès que le joueur déplace la vue à la main. */
  followSim = false;
  /** Décalage vertical de la vue (px, spé étapes) : lissé dans update(),
   *  appliqué dans apply() via camera.setViewOffset — le raycast et les
   *  projections (carte sociale) suivent via la matrice inversée. */
  private viewLift = 0;
  private viewLiftTarget = 0;

  /** Clic simple (sans glisser) → coordonnées NDC [-1,1]. */
  private tapInfo: { x: number; y: number; t: number } | null = null;

  /** Demande de redessinement (dirty flag). */
  onChange: (() => void) | null = null;
  /** Clic simple sur la scène (le Sim se déplace vers ce point). */
  onTap: ((ndcX: number, ndcY: number) => void) | null = null;

  constructor(
    camera: THREE.PerspectiveCamera,
    dom: HTMLElement,
    init?: { targetX?: number; targetZ?: number; distance?: number; azimuth?: number; polar?: number },
  ) {
    this.camera = camera;
    this.dom = dom;
    if (init?.targetX !== undefined) this.target.x = init.targetX;
    if (init?.targetZ !== undefined) this.target.z = init.targetZ;
    if (init?.distance !== undefined) this.distance = init.distance;
    if (init?.azimuth !== undefined) this.azimuth = init.azimuth;
    if (init?.polar !== undefined) this.polar = init.polar;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointermove', this.onMove);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointercancel', this.onUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    // Gestes tactiles au niveau DOCUMENT (phase de capture) : un doigt qui
    // démarre sur le canvas ne peut plus être « volé » par la page hôte
    // (signature iOS intégrée : un doigt = scroll pour le navigateur →
    // annulation du geste ; deux doigts = pas un scroll → ça marchait).
    // preventDefault dès touchstart : le geste appartient au jeu.
    document.addEventListener('touchstart', this.onTouchStart, { capture: true, passive: false });
    document.addEventListener('touchmove', this.onTouchMove, { capture: true, passive: false });
    document.addEventListener('touchend', this.onTouchEnd, { capture: true });
    document.addEventListener('touchcancel', this.onTouchEnd, { capture: true });
    this.apply();
  }

  private emit(): void {
    this.onChange?.();
  }

  /** Position du Sim — appelée chaque frame par GameApp. */
  setFocus(x: number, z: number): void {
    this.focusX = x;
    this.focusZ = z;
    this.hasFocus = true;
  }

  /** Recentrer sur le Sim (bouton 🎯 ou tap sur le Sim) : la caméra revient
   *  à lui et tourne/zoome autour, jusqu'à ce que le joueur prenne la main. */
  /** Demande un décalage vertical (0 = neutre). Appelé par le HUD. */
  setViewLift(px: number): void {
    this.viewLiftTarget = px;
  }

  centerOnSim(): void {
    this.followSim = true;
  }

  /** Recentrer la vue entre DEUX Sims (carte sociale ouverte) : la caméra
   *  cadre la paire — matrice appliquée tout de suite pour que l'ancre de
   *  la carte soit projetée sur la bonne vue. */
  centerBetween(a: { x: number; z: number }, b: { x: number; z: number }): void {
    this.followSim = false;
    this.target.x = (a.x + b.x) / 2;
    this.target.z = (a.z + b.z) / 2;
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld(true);
  }

  private onDown = (e: PointerEvent): void => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.tapInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
    } else {
      this.tapInfo = null; // geste à deux doigts : ce n'est pas un tap
    }
    if (this.pointers.size === 2) {
      const values = [...this.pointers.values()];
      const a = values[0];
      const b = values[1];
      if (a && b) this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      this.lastPan = a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
    }
    // Capture réservée à la souris : sur iOS, setPointerCapture + touch a
    // déjà causé des pertes d'événements — le tactile n'en a pas besoin
    // (la cible du touch reste l'élément de départ).
    if (e.pointerType !== 'touch') this.dom.setPointerCapture?.(e.pointerId);
  };

  private onMove = (e: PointerEvent): void => {
    // Si le tactile est vivant (touchOwned), onTouchMove gère les doigts —
    // sinon (touchstart/touchmove absents) on traite le touch ici : le
    // déplacement ne peut jamais rester sans pilote.
    if (e.pointerType === 'touch' && this.touchOwned) return;
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    this.pointers.set(e.pointerId, cur);

    if (this.pointers.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const stillTap =
        this.tapInfo !== null && Math.hypot(cur.x - this.tapInfo.x, cur.y - this.tapInfo.y) <= 10;
      if (stillTap) {
        // Sous le seuil : on ne fait encore rien (un tap ne doit pas faire bouger la caméra).
      } else {
        this.tapInfo = null;
        // Un doigt = PANORAMIQUE : déplacer la vue (gauche/droite) sans
        // pivoter — c'est le geste principal attendu sur téléphone. Le joueur
        // prend la main : on lâche le suivi du Sim.
        this.followSim = false;
        const k = this.distance * 0.0016;
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
        const fwd = new THREE.Vector3();
        this.camera.getWorldDirection(fwd);
        fwd.y = 0;
        fwd.normalize();
        this.target.addScaledVector(right, -dx * k);
        this.target.addScaledVector(fwd, dy * k);
        this.target.x = THREE.MathUtils.clamp(this.target.x, -14, 14);
        this.target.z = THREE.MathUtils.clamp(this.target.z, -14, 14);
        // Réapplique IMMÉDIATEMENT la caméra : sans ça, la translation reste
        // interne et n'apparaît qu'au prochain pivot/zoom ( symptôme « il faut
        // pincer avant que ça bouge »).
        this.apply();
        this.emit();
      }
    } else if (this.pointers.size === 2) {
      const values = [...this.pointers.values()];
      const a = values[0];
      const b = values[1];
      if (!a || !b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDist > 0) {
        this.velZoom -= (dist - this.pinchDist) * 0.016;
        this.emit();
      }
      this.pinchDist = dist;
      // Deux doigts : pincement = zoom (ci-dessus), glisser = ROTATION
      // (horizontal → azimuth, vertical → inclinaison).
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const pdx = cx - this.lastPan.x;
      const pdy = cy - this.lastPan.y;
      this.lastPan = { x: cx, y: cy };
      if (pdx !== 0 || pdy !== 0) {
        this.velAzimuth -= pdx * 0.005;
        this.velPolar -= pdy * 0.004;
        this.emit();
      }
    }
  };

  private onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinchDist = 0;
    if (this.pointers.size === 0) this.touchOwned = false;
    if (this.pointers.size === 0 && this.tapInfo) {
      const tap = this.tapInfo;
      this.tapInfo = null;
      if (performance.now() - tap.t < 400 && this.onTap) {
        const nx = (tap.x / window.innerWidth) * 2 - 1;
        const ny = -((tap.y / window.innerHeight) * 2 - 1);
        this.onTap(nx, ny);
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.velZoom += e.deltaY * 0.02;
    this.emit();
  };

  // ------------------------------------------------- gestes tactiles (iOS)
  // Même sémantique que le chemin pointeur : un doigt = panoramique,
  // deux doigts = rotation + pincement. Écrit en touchmove (toujours fiable
  // sur iPhone) pour que le déplacement ne soit jamais « bloqué ».

  private onTouchStart = (e: TouchEvent): void => {
    // Zones d'interface (boutons, en-tête de fiche, feuille d'actions) :
    // leurs taps et leurs scrolls leur appartiennent — surtout pas de
    // preventDefault (le click doit continuer de marcher).
    if (isUiTarget(e.target)) return;
    // Le geste nous appartient dès la première milliseconde : la page hôte
    // ne peut plus le réclamer comme un scroll et l'annuler.
    e.preventDefault();
    this.touchOwned = true;
    if (e.touches.length === 1) {
      const t = e.touches[0]!;
      this.lastTouch = { x: t.clientX, y: t.clientY };
    } else {
      this.lastTouch = null;
      if (e.touches.length === 2) {
        const a = e.touches[0]!;
        const b = e.touches[1]!;
        this.pinchDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        this.lastPan = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
        this.tapInfo = null;
      }
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (isUiTarget(e.target)) return;
    e.preventDefault();
    if (e.touches.length === 1) {
      const t = e.touches[0]!;
      // Baseline manquante (touchstart raté) : on se cale sur la position
      // courante — le prochain move déplacera la vue, jamais de blocage.
      if (!this.lastTouch) {
        this.lastTouch = { x: t.clientX, y: t.clientY };
        return;
      }
      const dx = t.clientX - this.lastTouch.x;
      const dy = t.clientY - this.lastTouch.y;
      this.lastTouch = { x: t.clientX, y: t.clientY };
      if (this.tapInfo !== null) {
        // Sous le seuil de tap : on laisse le tap se faire.
        if (Math.hypot(t.clientX - this.tapInfo.x, t.clientY - this.tapInfo.y) <= 10) return;
        this.tapInfo = null;
      }
      this.followSim = false;
      const k = this.distance * 0.0016;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
      const fwd = new THREE.Vector3();
      this.camera.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      this.target.addScaledVector(right, -dx * k);
      this.target.addScaledVector(fwd, dy * k);
      this.target.x = THREE.MathUtils.clamp(this.target.x, -14, 14);
      this.target.z = THREE.MathUtils.clamp(this.target.z, -14, 14);
      // Réapplique aussitôt : la vue bouge à la même frame que le doigt
      // (le filet update() le referait frame suivante, mais sans latence).
      this.apply();
      this.emit();
    } else if (e.touches.length === 2) {
      const a = e.touches[0]!;
      const b = e.touches[1]!;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (this.pinchDist > 0) this.velZoom -= (dist - this.pinchDist) * 0.016;
      this.pinchDist = dist;
      const cx = (a.clientX + b.clientX) / 2;
      const cy = (a.clientY + b.clientY) / 2;
      const pdx = cx - this.lastPan.x;
      const pdy = cy - this.lastPan.y;
      this.lastPan = { x: cx, y: cy };
      if (pdx !== 0 || pdy !== 0) {
        this.velAzimuth -= pdx * 0.005;
        this.velPolar -= pdy * 0.004;
        this.tapInfo = null;
        this.emit();
      }
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length === 1) {
      const t = e.touches[0]!;
      this.lastTouch = { x: t.clientX, y: t.clientY };
      this.pinchDist = 0;
    } else if (e.touches.length === 0) {
      this.lastTouch = null;
      this.pinchDist = 0;
      this.touchOwned = false;
    }
  };

  /** Amortissement — appelé à chaque frame, retourne true si encore en mouvement. */
  update(dtSeconds: number): boolean {
    let moving = false;
    // Suivi du Sim : tant qu'il est actif, la cible glisse vers lui — on
    // pivote et on zoome donc « autour du Sim » (dès que le joueur déplace la
    // vue d'un doigt, le suivi se coupe et il garde la main).
    if (this.followSim && this.hasFocus) {
      const k = Math.min(1, dtSeconds * 2.5);
      const dx = this.focusX - this.target.x;
      const dz = this.focusZ - this.target.z;
      if (Math.abs(dx) > 1e-3 || Math.abs(dz) > 1e-3) {
        this.target.x += dx * k;
        this.target.z += dz * k;
        moving = true;
        this.apply();
        this.emit();
      }
    }
    if (Math.abs(this.velAzimuth) > 1e-5 || Math.abs(this.velPolar) > 1e-5) {
      this.azimuth += this.velAzimuth;
      this.polar = THREE.MathUtils.clamp(this.polar + this.velPolar, 0.3, 1.38);
      // Amortissement court : la caméra s'arrête quasi aussitôt le doigt levé
      // (0,4 s) — fluide pendant le geste, aucune rotation résiduelle.
      const damp = Math.pow(0.00008, dtSeconds);
      this.velAzimuth *= damp;
      this.velPolar *= damp;
      moving = true;
      this.apply();
      this.emit();
    }
    if (Math.abs(this.velZoom) > 1e-4) {
      this.distance = THREE.MathUtils.clamp(this.distance + this.velZoom, 8, 45);
      this.velZoom *= Math.pow(0.00008, dtSeconds);
      moving = true;
      this.apply();
      this.emit();
    }
    // Lissage du décalage vertical (~250 ms) AVANT l'application finale
    // (spéc étape7 : caméra remonte après le lissage de update()).
    if (Math.abs(this.viewLift - this.viewLiftTarget) > 0.5) {
      this.viewLift += (this.viewLiftTarget - this.viewLift) * Math.min(1, dtSeconds * 8);
      moving = true;
    } else if (this.viewLift !== this.viewLiftTarget) {
      this.viewLift = this.viewLiftTarget;
      moving = true;
    }
    // Réapplique CHAQUE frame : toute mutation de la cible (pan au doigt,
    // suivi…) doit être visible quelle que soit la voie qui l'a faite.
    this.apply();
    return moving;
  }

  private apply(): void {
    const sinP = Math.sin(this.polar);
    this.camera.position.set(
      this.target.x + this.distance * sinP * Math.cos(this.azimuth),
      this.target.y + this.distance * Math.cos(this.polar),
      this.target.z + this.distance * sinP * Math.sin(this.azimuth),
    );
    this.camera.lookAt(this.target);
    // Décalage vertical (bloc déroulé) : recadrage de la fenêtre de
    // rendu — la scène remonte, tout le reste (raycast, projections)
    // suit automatiquement via projectionMatrixInverse. Chemin neutre
    // sans lift = aucune mesure (les tests unitaires n'ont ni window).
    if (this.viewLift > 0.5) {
      const w = this.dom.clientWidth || 1;
      const h = this.dom.clientHeight || 1;
      this.camera.setViewOffset(w, h, 0, Math.round(this.viewLift), w, h);
    } else if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }
  }

  dispose(): void {
    this.dom.removeEventListener('pointerdown', this.onDown);
    this.dom.removeEventListener('pointermove', this.onMove);
    this.dom.removeEventListener('pointerup', this.onUp);
    this.dom.removeEventListener('pointercancel', this.onUp);
    this.dom.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('touchstart', this.onTouchStart, { capture: true });
    document.removeEventListener('touchmove', this.onTouchMove, { capture: true });
    document.removeEventListener('touchend', this.onTouchEnd, { capture: true });
    document.removeEventListener('touchcancel', this.onTouchEnd, { capture: true });
  }
}

/** Éléments d'interface : leurs gestes leur appartiennent (tap, scroll sheet). */
// + .action-pill (fond de pastille, « +N » = span), .sim-grab (poignée de
// fiche), .need-row (anneaux de besoins), .social-backdrop (tap = fermer),
// .action-pop (popup d'info : tap au doigt = changer/fermer) :
// ces DIVs avaient leur click ANNULE par preventDefault au touchstart —
// le joueur ne pouvait ni déplier la barre ni ouvrir la fiche au doigt
// (retour 16/12 : « pourquoi +2 +3, on ne voit pas les tâches »).
// + .shop-card/.shop-backdrop (R2-2 : lignes de la boutique = DIVs, leur
// tap doit ouvrir l'achat et refermer la feuille au doigt).
const UI_SELECTOR =
  'button, a, input, textarea, select, .block-row, .object-sheet, .file-sheet, .sim-grab, .need-row, .wishes-strip, .wish-detail-backdrop, .wish-detail, .aspiration-backdrop, .aspiration-card, .social-backdrop, .simology-backdrop, .simology-card, .shop-backdrop, .shop-card';
function isUiTarget(target: EventTarget | null): boolean {
  const el = target as Element | null | undefined;
  if (!el || typeof el.closest !== 'function') return false;
  return el.closest(UI_SELECTOR) !== null;
}
