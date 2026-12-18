/** Gestes tactiles de la caméra — le DOM est simulé au niveau document
 *  (c'est là que vivent les écouteurs, phase de capture) : on vérifie la
 *  sémantique complète « un doigt = déplacer » sans navigateur. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OrbitCamera } from '../src/render/camera';

type Handler = (e: unknown) => void;

const docListeners = new Map<string, Handler>();

/** Élément factice : le constructeur pose des écouteurs dessus (souris). */
function fakeEl(): { style: Record<string, string>; addEventListener: () => void } {
  return { style: {}, addEventListener: () => {} };
}

function fire(type: string, target: unknown, touches: Array<{ clientX: number; clientY: number }>): boolean {
  let prevented = false;
  docListeners.get(type)?.({
    target,
    touches,
    preventDefault: () => {
      prevented = true;
    },
  });
  return prevented;
}

describe('gestes caméra — un doigt = déplacer', () => {
  let cam: OrbitCamera;
  let camera: THREE.PerspectiveCamera;
  const canvas = fakeEl();

  beforeEach(() => {
    docListeners.clear();
    (globalThis as { document?: unknown }).document = {
      addEventListener: (type: string, fn: Handler) => docListeners.set(type, fn),
      removeEventListener: (type: string) => docListeners.delete(type),
    };
    camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    cam = new OrbitCamera(camera, canvas as unknown as HTMLElement, {
      targetX: 0,
      targetZ: 0,
      distance: 25,
    });
    cam.followSim = false;
  });

  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('un glissement d’un doigt déplace la vue (et annule le scroll hôte)', () => {
    const avant = camera.position.clone();
    fire('touchstart', canvas, [{ clientX: 100, clientY: 200 }]);
    const empeche = fire('touchmove', canvas, [{ clientX: 240, clientY: 200 }]);
    // Le geste est capturé : la page hôte ne peut pas le voler.
    expect(empeche).toBe(true);
    // La caméra a bougé immédiatement (apply dans le geste)…
    expect(camera.position.distanceTo(avant)).toBeGreaterThan(0.5);
    // …et update() la réapplique aussi (filet de sécurité par frame).
    cam.target.x += 3;
    cam.update(0.016);
    expect(camera.position.x).not.toBe(avant.x);
  });

  it('le suivi du Sim se coupe dès qu’on déplace la vue', () => {
    cam.followSim = true;
    cam.setFocus(10, 10);
    fire('touchstart', canvas, [{ clientX: 100, clientY: 200 }]);
    fire('touchmove', canvas, [{ clientX: 160, clientY: 200 }]);
    expect(cam.followSim).toBe(false);
  });

  it('une zone d’interface n’est jamais captée par la caméra', () => {
    const ui = { closest: () => ({}) }; // .sim-header / bouton / feuille
    const avant = camera.position.clone();
    fire('touchstart', ui, [{ clientX: 100, clientY: 200 }]);
    const empeche = fire('touchmove', ui, [{ clientX: 240, clientY: 200 }]);
    // Ni preventDefault (le click de l’UI doit marcher)…
    expect(empeche).toBe(false);
    // …ni déplacement de la caméra.
    expect(camera.position.distanceTo(avant)).toBe(0);
  });

  it('deux doigts = rotation (velAzimuth enclenchée)', () => {
    fire('touchstart', canvas, [
      { clientX: 100, clientY: 200 },
      { clientX: 200, clientY: 200 },
    ]);
    fire('touchmove', canvas, [
      { clientX: 100, clientY: 210 },
      { clientX: 200, clientY: 210 },
    ]);
    const avant = camera.position.clone();
    cam.update(0.016);
    expect(camera.position.distanceTo(avant)).toBeGreaterThan(0.01);
  });
});
