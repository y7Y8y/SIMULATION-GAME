/** Rendu de test (étape 4a) : le visage de CHAQUE émotion + libellé.
 *  Utiliser via l'URL : /?faces — validation visuelle de faceSvg. */

import { EMOTION_LIST, EMOTION_LABELS, EMOTION_COLORS, faceSvg } from './emotionStyle';

export function renderFaceGallery(root: HTMLElement): void {
  root.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'face-gallery';
  const titre = document.createElement('h1');
  titre.textContent = 'Visages — toutes les émotions';
  wrap.append(titre);
  for (const emotion of EMOTION_LIST) {
    const cell = document.createElement('div');
    cell.className = 'face-cell';
    const face = document.createElement('div');
    face.className = 'face-demo';
    face.innerHTML = faceSvg(emotion);
    const label = document.createElement('div');
    label.className = 'face-cell-label';
    label.textContent = `${EMOTION_LABELS[emotion]}\n${EMOTION_COLORS[emotion]}`;
    label.style.whiteSpace = 'pre-line';
    cell.append(face, label);
    wrap.append(cell);
  }
  root.append(wrap);
}
