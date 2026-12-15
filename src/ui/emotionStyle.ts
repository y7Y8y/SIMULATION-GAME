/** Style d'émotion partagé — UNE source de vérité (étape 4a) :
 *  couleurs HUD, couleurs du plumbob et visage paramétrique combinable
 *  (sourcils / yeux / bouche) pour chaque émotion du type Emotion. */

import type { Emotion } from '../sim/mood';
import { PALETTE } from '../render/palette';

/** Couleurs d'humeur — UNE teinte par émotion (retour : les visages
 *  se différencient d'un coup d'œil ; mot, bordure et plumbob = même table). */
export const EMOTION_COLORS: Record<Emotion, string> = {
  bien: '#5ad66a', // vert
  content: '#9be15d', // jaune-vert
  confiant: '#4fd6c0', // sarcelle
  concentre: '#35b8f0', // azur
  dynamique: '#f2d64f', // jaune
  inspire: '#b47af2', // violet
  joueux: '#ff9f43', // orange clair
  seducteur: '#f25fa8', // rose
  colere: '#f25f5f', // rouge
  triste: '#6f8af2', // indigo
  gene: '#f5a26f', // pêche
  tendu: '#e0653f', // terracotta
  malaise: '#a85ff2', // prune
  ennuyeux: '#93a3b8', // gris-bleu
};

/** Libellés français des émotions (HUD + galerie de test). */
export const EMOTION_LABELS: Record<Emotion, string> = {
  bien: 'Bien',
  content: 'Content',
  confiant: 'Confiant',
  concentre: 'Concentré',
  dynamique: 'Dynamique',
  inspire: 'Inspiré',
  joueux: 'Joueux',
  seducteur: 'Séducteur',
  colere: 'En colère',
  triste: 'Triste',
  gene: 'Gêné',
  tendu: 'Tendu',
  malaise: "Mal à l'aise",
  ennuyeux: 'Ennuyé',
};

/** Plumbob : DÉRIVÉ de la table ci-dessus — trois.js et HUD ne peuvent
 *  plus diverger (une seule source de vérité, D39). */
export const PLUMBOB_COLORS: Record<Emotion, number> = Object.fromEntries(
  (Object.entries(EMOTION_COLORS) as [Emotion, string][]).map(([k, v]) => [
    k,
    parseInt(v.slice(1), 16),
  ]),
) as Record<Emotion, number>;

/** Liste complète des émotions (galerie de test : chaque valeur du type). */
export const EMOTION_LIST: readonly Emotion[] = Object.keys(EMOTION_COLORS) as Emotion[];

/** Expression combinable : sourcils (angle/hauteur), yeux, bouche. */
export interface FaceParams {
  brow: 'neutral' | 'raised' | 'lowered' | 'sad';
  eye: 'open' | 'half' | 'squint' | 'closed';
  mouth: 'smile' | 'slight' | 'flat' | 'small' | 'open' | 'frown';
}

const NEUTRAL: FaceParams = { brow: 'neutral', eye: 'open', mouth: 'slight' };

/** Paramètres par émotion — toute émotion inconnue retombe sur NEUTRAL. */
export const FACE_PARAMS: Partial<Record<Emotion, FaceParams>> = {
  bien: { brow: 'neutral', eye: 'open', mouth: 'smile' },
  content: { brow: 'neutral', eye: 'open', mouth: 'slight' },
  confiant: { brow: 'raised', eye: 'open', mouth: 'slight' },
  concentre: { brow: 'lowered', eye: 'squint', mouth: 'flat' },
  dynamique: { brow: 'raised', eye: 'open', mouth: 'open' },
  inspire: { brow: 'raised', eye: 'open', mouth: 'slight' },
  joueux: { brow: 'raised', eye: 'squint', mouth: 'open' },
  seducteur: { brow: 'raised', eye: 'half', mouth: 'slight' },
  colere: { brow: 'lowered', eye: 'squint', mouth: 'frown' },
  triste: { brow: 'sad', eye: 'half', mouth: 'frown' },
  gene: { brow: 'sad', eye: 'half', mouth: 'small' },
  tendu: { brow: 'lowered', eye: 'open', mouth: 'flat' },
  malaise: { brow: 'sad', eye: 'squint', mouth: 'frown' },
  ennuyeux: { brow: 'neutral', eye: 'half', mouth: 'flat' },
};

/** Teint / cheveux / traits : valeurs PALETTE (un seul endroit à changer). */
const SKIN = `#${PALETTE.skin.toString(16).padStart(6, '0')}`;
const HAIR = `#${PALETTE.hair.toString(16).padStart(6, '0')}`;
const INK = `#${PALETTE.eye.toString(16).padStart(6, '0')}`;

function browPaths(brow: FaceParams['brow']): string {
  let left: string;
  if (brow === 'raised') left = '<path d="M17 16.5 Q23 13.5 29 16"/>';
  else if (brow === 'lowered') left = '<path d="M17 17 L29 21.5"/>';
  else if (brow === 'sad') left = '<path d="M17 21.5 L29 17"/>';
  else left = '<path d="M17 19.5 Q23 17.5 29 19"/>';
  return left + `<g transform="matrix(-1,0,0,1,64,0)">${left}</g>`;
}

function eyePaths(eye: FaceParams['eye']): string {
  let left: string;
  if (eye === 'half') left = '<path d="M19.6 30 A3.4 3.4 0 0 0 26.4 30 Z"/>';
  else if (eye === 'squint') left = '<path d="M19.8 30 Q23 27.8 26.2 30 Q23 32.2 19.8 30 Z"/>';
  else if (eye === 'closed')
    left = '<path d="M19.8 29.2 Q23 31.6 26.2 29.2" fill="none" stroke-width="1.6"/>';
  else left = '<circle cx="23" cy="30" r="3.4"/>';
  return left + `<g transform="matrix(-1,0,0,1,64,0)">${left}</g>`;
}

function mouthPath(mouth: FaceParams['mouth']): string {
  if (mouth === 'smile') return '<path d="M21 41.5 Q32 51 43 41.5" fill="none"/>';
  if (mouth === 'slight') return '<path d="M23.5 43 Q32 48 40.5 43" fill="none"/>';
  if (mouth === 'flat') return '<path d="M24 45 L40 45" fill="none"/>';
  if (mouth === 'small') return '<ellipse cx="32" cy="45" rx="3.4" ry="2.8"/>';
  if (mouth === 'open') return '<ellipse cx="32" cy="45.5" rx="5" ry="6"/>';
  return '<path d="M23 47.5 Q32 40.5 41 47.5" fill="none"/>';
}

/** Visage SVG paramétrique — bordure = couleur de l'émotion (transition
 *  CSS0,2 s via --face-color ; inconnue → neutre + --text-dim). */
export function faceSvg(emotion: string): string {
  const params = (FACE_PARAMS as Record<string, FaceParams | undefined>)[emotion] ?? NEUTRAL;
  const color = (EMOTION_COLORS as Record<string, string | undefined>)[emotion] ?? 'var(--text-dim)';
  const stroke =
    'stroke="' + INK + '" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  return (
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    `<circle class="face-ring" cx="32" cy="32" r="30" fill="${SKIN}" stroke="var(--face-color, ${color})" stroke-width="3.5"/>` +
    `<path d="M8 21 A30 30 0 0 1 56 21" fill="none" stroke="${HAIR}" stroke-width="7" stroke-linecap="round"/>` +
    `<g fill="${INK}" stroke="${INK}">${browPaths(params.brow)}${eyePaths(params.eye)}${mouthPath(params.mouth)}</g>` +
    '</svg>'
  );
}
